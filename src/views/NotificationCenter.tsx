import {useCallback,useEffect,useMemo,useRef,useState} from 'react';
import {Bell,CheckCheck,Inbox,LoaderCircle,RefreshCw,ShieldCheck,Trash2} from 'lucide-react';
import {authClient} from '../auth';
import {LOCAL_ONLY} from '../config';
import type {View} from '../app-state';
import {
  clearAllLocalNotifications,
  listLocalNotifications,
  LOCAL_NOTIFICATIONS_EVENT,
  markAllLocalNotificationsRead,
  markLocalNotificationRead,
  unreadLocalNotificationCount,
} from '../notifications/local-inbox';
import {syncDeliveredNativeNotifications} from '../notifications/native-history';
import {notificationCenterVisibility} from '../notifications/center-visibility';
import {filterUnread} from '../notifications/notification-view';
import '../notifications.css';
import {useBackHandler} from '../navigation/useBackHandler';
import {useScrollLock} from '../navigation/useScrollLock';
import {useLocale,type Locale} from '../i18n/locale';

type NotificationCategory='reminder'|'system';
type NotificationRow={
  notification_id:string;
  notification_kind:string;
  notification_title:string;
  notification_body:string;
  notification_link:string;
  notification_category?:string;
  read_at:string|null;
  created_at:string;
};

const PAGE_SIZE=20;
const NOTIFICATION_TTL_MS=30*60*1000;
const isExpired=(row:NotificationRow,nowMs:number)=>!row.read_at&&(nowMs-Date.parse(row.created_at)>NOTIFICATION_TTL_MS);
const getCategories=(locale:Locale):[NotificationCategory|'all',string][] => locale==='en'
  ? [['all','All'],['reminder','Prayers & Reminders'],['system','System']]
  : [['all','الكل'],['reminder','الصلاة والتذكيرات'],['system','النظام']];

const viewLabelsAr:Record<string,string>={
  home:'الرئيسية',day:'حياتي مع الله',tasks:'الأجندة',week:'أسبوعي مع الله',month:'شهري مع الله',
  goals:'المؤمن القوي',reflect:'محاسبة النفس',wird:'زكِّ نفسك',profile:'حسابي',settings:'الإعدادات',
  coach:'المدرّب الذكي',
  quran:'القرآن والسنة',haramain:'من الحرمين الشريفين',qibla:'اتجاه القبلة',mosques:'المساجد القريبة',
};
const viewLabelsEn:Record<string,string>={
  home:'Home',day:'Daily Life',tasks:'Agenda',week:'Weekly Planner',month:'Monthly Planner',
  goals:'Strong Believer',reflect:'Self-Reflection',wird:'Daily Adhkar',profile:'Profile',settings:'Settings',
  coach:'Smart Coach',
  quran:'Quran & Sunnah',haramain:'Haramain Live',qibla:'Qibla Direction',mosques:'Nearby Mosques',
};
const targetLabel=(link:string,locale:Locale)=>(locale==='en'?viewLabelsEn:viewLabelsAr)[link];

function categoryOf(kind:string):NotificationCategory{
  if(['prayer','reminder','worship','goal','task'].includes(kind))return 'reminder';
  return 'system';
}

function CategoryIcon({category}:{category:string}){
  if(category==='reminder')return <Bell size={16} aria-hidden="true"/>;
  return <ShieldCheck size={16} aria-hidden="true"/>;
}

function formatTime(value:string,locale:Locale){
  try{return new Intl.DateTimeFormat(locale==='en'?'en-US':'ar-EG-u-nu-latn',{dateStyle:'medium',timeStyle:'short'}).format(new Date(value))}
  catch{return value}
}

type Props={
  user:{id:string;email?:string}|null;
  profile:{notification_preferences?:Record<string,unknown>}|null;
  onNavigate:(view:View)=>void;
};

export default function NotificationCenter({user,profile,onNavigate}:Props){
  const locale=useLocale();
  const isEn=locale==='en';
  const categories=getCategories(locale);
  const localMode=LOCAL_ONLY||!authClient||!user;
  const [open,setOpen]=useState(false);
  const [items,setItems]=useState<NotificationRow[]>([]);
  const [unread,setUnread]=useState(0);
  const [category,setCategory]=useState<NotificationCategory|'all'>('all');
  const [unreadOnly,setUnreadOnly]=useState(false);
  const [loading,setLoading]=useState(false);
  const [busy,setBusy]=useState(false);
  const [error,setError]=useState('');
  const [hasMore,setHasMore]=useState(false);
  const [legacy,setLegacy]=useState(false);
  const [confirmClear,setConfirmClear]=useState(false);
  const rootRef=useRef<HTMLDivElement>(null);
  const bellRef=useRef<HTMLButtonElement>(null);
  const [nowMs,setNowMs]=useState(()=>Date.now());
  const visibility=notificationCenterVisibility(profile?.notification_preferences);
  const preferencesOff=visibility.panel==='preferences-off';
  const closePanel=useCallback(()=>{
    setOpen(false);
    setConfirmClear(false);
    window.requestAnimationFrame(()=>bellRef.current?.focus());
  },[]);
  // الرجوع يغلق تأكيد الحذف أولًا، ثم لوحة الإشعارات.
  useBackHandler(()=>setConfirmClear(false),confirmClear);
  useBackHandler(closePanel,open);
  useScrollLock(open);
  useEffect(()=>{
    if(!open)return;
    const onKeyDown=(event:KeyboardEvent)=>{
      if(event.key==='Escape'){
        event.preventDefault();
        if(confirmClear)setConfirmClear(false);
        else closePanel();
      }
    };
    window.addEventListener('keydown',onKeyDown);
    return()=>window.removeEventListener('keydown',onKeyDown);
  },[open,confirmClear,closePanel]);

  const loadLocal=useCallback(()=>{
    const rows=listLocalNotifications();
    setItems(rows);
    setUnread(unreadLocalNotificationCount());
    setHasMore(false);
    setLegacy(true);
  },[]);

  // سجل ما أظهره الهاتف فعلًا: يُحدَّث عند فتح التطبيق وعند فتح لوحة الإشعارات.
  useEffect(()=>{
    const sync=()=>{void syncDeliveredNativeNotifications().then(added=>{if(added>0)loadLocal()})};
    sync();
    const onVisible=()=>{if(document.visibilityState==='visible')sync()};
    document.addEventListener('visibilitychange',onVisible);
    return()=>document.removeEventListener('visibilitychange',onVisible);
  },[loadLocal]);
  useEffect(()=>{if(open)void syncDeliveredNativeNotifications().then(added=>{if(added>0)loadLocal()})},[open,loadLocal]);

  const legacyFallback=useCallback(async()=>{
    if(!authClient)return;
    const {data,error:legacyError}=await authClient.rpc('list_notifications',{p_limit:60});
    if(legacyError)throw legacyError;
    const rows=((data??[]) as NotificationRow[]).map(row=>({
      ...row,
      notification_category:row.notification_category??categoryOf(row.notification_kind),
    }));
    setLegacy(true);
    setItems(rows);
    setHasMore(false);
  },[]);

  const loadFirst=useCallback(async()=>{
    if(preferencesOff){setItems([]);setUnread(0);return}
    if(localMode){loadLocal();return}
    if(!authClient||!user){setItems([]);setUnread(0);return}
    if(legacy){await legacyFallback();return}
    setLoading(true);setError('');
    try{
      const {data,error:listError}=await authClient.rpc('list_notifications',{
        p_limit:PAGE_SIZE,p_offset:0,p_category:category==='all'?null:category,p_unread_only:unreadOnly,
      });
      if(listError){
        if(category==='all'&&!unreadOnly){
          await legacyFallback();
          const {data:count}=await authClient.rpc('unread_notification_count');
          setUnread(Number(count??0));
          return;
        }
        throw listError;
      }
      setLegacy(false);
      setItems((data??[]) as NotificationRow[]);
      setHasMore(((data??[]) as NotificationRow[]).length===PAGE_SIZE);
      const {data:count}=await authClient.rpc('unread_notification_count');
      setUnread(Number(count??0));
    }catch(caught){
      setError(caught instanceof Error?caught.message:'تعذر تحميل الإشعارات.');
    }finally{setLoading(false)}
  },[localMode,loadLocal,user,preferencesOff,category,unreadOnly,legacy,legacyFallback]);

  const loadMore=useCallback(async()=>{
    if(localMode||!authClient||loading||legacy)return;
    setLoading(true);setError('');
    try{
      const {data,error:listError}=await authClient.rpc('list_notifications',{
        p_limit:PAGE_SIZE,p_offset:items.length,p_category:category==='all'?null:category,p_unread_only:unreadOnly,
      });
      if(listError)throw listError;
      const next=(data??[]) as NotificationRow[];
      setItems(current=>[...current,...next]);
      setHasMore(next.length===PAGE_SIZE);
    }catch(caught){setError(caught instanceof Error?caught.message:'تعذر تحميل المزيد.')}
    finally{setLoading(false)}
  },[localMode,category,unreadOnly,items.length,loading,legacy]);

  useEffect(()=>{void loadFirst()},[loadFirst]);

  useEffect(()=>{
    if(!localMode)return;
    const onLocalUpdate=()=>loadLocal();
    window.addEventListener(LOCAL_NOTIFICATIONS_EVENT,onLocalUpdate);
    return()=>window.removeEventListener(LOCAL_NOTIFICATIONS_EVENT,onLocalUpdate);
  },[localMode,loadLocal]);

  useEffect(()=>{
    if(localMode||!authClient||!user)return;
    void authClient.rpc('purge_my_old_notifications',{p_days:90}).then(()=>undefined,()=>undefined);
    void authClient.rpc('expire_my_notifications',{p_minutes:30}).then(()=>undefined,()=>undefined);
  },[localMode,user?.id]);

  useEffect(()=>{
    const timer=window.setInterval(()=>setNowMs(Date.now()),30000);
    return()=>window.clearInterval(timer);
  },[]);

  useEffect(()=>{
    if(preferencesOff)return;
    if(localMode){
      const stale=items.some(row=>isExpired(row,nowMs));
      if(stale)loadLocal();
      return;
    }
    if(!authClient||!user)return;
    const stale=items.filter(row=>isExpired(row,nowMs));
    if(!stale.length)return;
    setItems(current=>current.map(row=>isExpired(row,nowMs)?{...row,read_at:new Date(nowMs).toISOString()}:row));
    setUnread(value=>Math.max(0,value-stale.length));
    void authClient.rpc('expire_my_notifications',{p_minutes:30}).then(()=>undefined,()=>undefined);
  },[localMode,loadLocal,items,nowMs,user?.id,preferencesOff]);

  useEffect(()=>{
    if(localMode||!authClient||!user||preferencesOff)return;
    const client=authClient;
    const poll=async()=>{
      if(document.visibilityState!=='visible')return;
      try{
        await client.rpc('expire_my_notifications',{p_minutes:30});
        const {data}=await client.rpc('unread_notification_count');
        const next=Number(data??0);
        if(next!==unread){setUnread(next);if(open)void loadFirst()}
      }catch{/* retry on the next tick */}
    };
    const timer=window.setInterval(()=>void poll(),30000);
    document.addEventListener('visibilitychange',poll);
    window.addEventListener('focus',poll);
    return()=>{window.clearInterval(timer);document.removeEventListener('visibilitychange',poll);window.removeEventListener('focus',poll)};
  },[localMode,user?.id,preferencesOff,unread,open,loadFirst]);

  useEffect(()=>{
    if(!open)return;
    const onPointer=(event:MouseEvent)=>{
      if(rootRef.current&&!rootRef.current.contains(event.target as Node)){setOpen(false);setConfirmClear(false)}
    };
    const onKey=(event:KeyboardEvent)=>{if(event.key==='Escape'){setOpen(false);setConfirmClear(false)}};
    document.addEventListener('mousedown',onPointer);
    document.addEventListener('keydown',onKey);
    return()=>{document.removeEventListener('mousedown',onPointer);document.removeEventListener('keydown',onKey)};
  },[open]);

  const visibleItems=useMemo(()=>{
    const rows=items.map(row=>legacy?row:(isExpired(row,nowMs)?{...row,read_at:row.read_at??new Date(nowMs).toISOString()}:row));
    const byCategory=legacy
      ?rows.filter(row=>(category==='all'||(row.notification_category??categoryOf(row.notification_kind))===category))
      :rows;
    // «غير المقروء فقط» يصفّي ما على الشاشة أيضًا، لا الخادم وحده عند التحميل.
    return filterUnread(byCategory,unreadOnly);
  },[items,legacy,category,unreadOnly,nowMs]);

  const pickCategory=(next:NotificationCategory|'all')=>{
    if(next===category)return;
    setError('');
    if(!legacy){setItems([]);setHasMore(false)}
    setCategory(next);
  };
  const toggleUnreadOnly=(next:boolean)=>{
    setError('');
    if(!legacy){setItems([]);setHasMore(false)}
    setUnreadOnly(next);
  };

  const markRead=async(id:string)=>{
    if(busy)return;
    const target=items.find(row=>row.notification_id===id);
    if(!target||target.read_at)return;
    if(localMode){markLocalNotificationRead(id);loadLocal();return}
    if(!authClient)return;
    setBusy(true);
    try{
      const {error:rpcError}=await authClient.rpc('mark_notification_read',{p_notification_id:id});
      if(rpcError)throw rpcError;
      setItems(current=>current.map(row=>row.notification_id===id?{...row,read_at:new Date().toISOString()}:row));
      setUnread(value=>Math.max(0,value-1));
    }catch{setError('تعذر تحديث حالة الإشعار.')}
    finally{setBusy(false)}
  };

  const markAll=async()=>{
    if(busy)return;
    if(localMode){markAllLocalNotificationsRead();loadLocal();return}
    if(!authClient)return;
    setBusy(true);setError('');
    try{
      const {error:rpcError}=await authClient.rpc('mark_all_notifications_read');
      if(rpcError)throw rpcError;
      setItems(current=>current.map(row=>({...row,read_at:row.read_at??new Date().toISOString()})));
      setUnread(0);
    }catch{setError('تعذر تعليم الإشعارات كمقروءة.')}
    finally{setBusy(false)}
  };

  const clearAll=async()=>{
    if(busy)return;
    if(localMode){clearAllLocalNotifications();loadLocal();setConfirmClear(false);return}
    if(!authClient)return;
    setBusy(true);setError('');
    try{
      const {error:rpcError}=await authClient.rpc('clear_all_my_notifications');
      if(rpcError)throw rpcError;
      setItems([]);
      setUnread(0);
      setHasMore(false);
      setConfirmClear(false);
    }catch{setError('تعذر حذف الإشعارات.')}
    finally{setBusy(false)}
  };

  const openNotification=async(row:NotificationRow)=>{
    if(!row.read_at)await markRead(row.notification_id);
    if(row.notification_link&&targetLabel(row.notification_link,locale)){
      setOpen(false);
      onNavigate(row.notification_link as View);
    }
  };

  return <div className="notif-center" ref={rootRef}>
    <button ref={bellRef} type="button" className="notif-bell" onClick={()=>setOpen(value=>{const next=!value;if(!next)setConfirmClear(false);return next})} aria-label={isEn?`Notifications${unread?` (${unread} unread)`:''}`:`الإشعارات${unread?` (${unread} غير مقروءة)`:''}`} aria-expanded={open} aria-haspopup="dialog">
      <Bell size={18}/>
      {unread>0&&<span className="notif-badge" aria-hidden="true">{unread>99?'99+':unread}</span>}
    </button>
    {open&&<div className="notif-panel" role="dialog" aria-modal="true" aria-label={isEn?'Notifications Center':'مركز الإشعارات'}>
      <header className="notif-head">
        <div><h3>{isEn?'Notifications':'الإشعارات'}</h3><p className="muted small" aria-live="polite">{unread>0?(isEn?`${unread} unread`:`${unread} غير مقروءة`):(isEn?'All notifications read':'كل الإشعارات مقروءة')}</p></div>
        <button type="button" className="soft-btn notif-mark-all" disabled={busy||unread===0} onClick={()=>void markAll()}><CheckCheck size={15}/> {isEn?'Mark all read':'تعليم الكل كمقروء'}</button>
        <button type="button" className="soft-btn notif-clear-all" disabled={busy||items.length===0} onClick={()=>setConfirmClear(true)}><Trash2 size={15}/> {isEn?'Clear alerts':'مسح التنبيهات'}</button>
      </header>
      {preferencesOff?<div className="notif-state" role="status">
        <Bell size={18}/>
        <span>{isEn?'In-app notifications are off in your account settings, so nothing new appears here. Notifications from your phone or browser are not affected.':'الإشعارات داخل المنصة متوقفة من إعدادات حسابك، فلا يظهر هنا تنبيه جديد. إشعارات الهاتف أو المتصفح لا تتأثر بذلك.'}</span>
        <button type="button" className="soft-btn" onClick={()=>{setOpen(false);onNavigate('profile')}}>{isEn?'Open Account Settings':'فتح إعدادات الحساب'}</button>
      </div>:<>
      {confirmClear&&(
        <div className="notif-confirm" role="alertdialog" aria-label={isEn?'Confirm clearing all notifications':'تأكيد حذف جميع الإشعارات'}>
          <p className="small">{isEn?'All notifications on this device will be cleared. Continue?':'سيتم حذف جميع الإشعارات من هذا الجهاز. متابعة؟'}</p>
          <div className="notif-confirm-actions">
            <button type="button" className="soft-btn danger" disabled={busy} onClick={()=>void clearAll()}>{isEn?'Confirm Delete':'تأكيد الحذف'}</button>
            <button type="button" className="soft-btn" onClick={()=>setConfirmClear(false)}>{isEn?'Cancel':'إلغاء'}</button>
          </div>
        </div>
      )}
      <div className="notif-filters" role="tablist" aria-label={isEn?'Notification categories':'تصنيفات الإشعارات'}>
        {categories.map(([id,label])=><button key={id} type="button" role="tab" aria-selected={category===id} className={category===id?'active':''} onClick={()=>pickCategory(id)}>{label}</button>)}
      </div>
      <label className="notif-unread-toggle"><input type="checkbox" checked={unreadOnly} onChange={event=>toggleUnreadOnly(event.target.checked)}/> {isEn?'Show unread only':'عرض غير المقروء فقط'}</label>
      {error&&<p className="notif-error" role="alert">{error} <button type="button" className="soft-btn" onClick={()=>void loadFirst()}><RefreshCw size={14}/> {isEn?'Retry':'إعادة المحاولة'}</button></p>}
      {loading&&items.length===0?<p className="notif-state" role="status"><LoaderCircle size={17} className="spin"/> {isEn?'Loading notifications…':'جارٍ تحميل الإشعارات…'}</p>
        :visibleItems.length===0?<p className="notif-state"><Inbox size={18}/> {unreadOnly?(isEn?'No unread notifications in this category.':'لا إشعارات غير مقروءة في هذا التصنيف.'):(isEn?'No notifications in this category yet.':'لا إشعارات في هذا التصنيف بعد.')}</p>
        :<ul className="notif-list">
          {visibleItems.map(row=>{
            const categoryValue=row.notification_category??categoryOf(row.notification_kind);
            const target=targetLabel(row.notification_link,locale);
            return <li key={row.notification_id} className={row.read_at?'notif-item read':'notif-item unread'}>
              <span className={`notif-icon notif-icon-${categoryValue}`}><CategoryIcon category={categoryValue}/></span>
              <div className="notif-body">
                <div className="notif-title-row"><strong>{row.notification_title}</strong>{!row.read_at&&<span className="notif-dot" aria-label={isEn?'Unread':'غير مقروء'}/>}</div>
                {row.notification_body&&<p>{row.notification_body}</p>}
                <small className="muted">{formatTime(row.created_at,locale)}</small>
                <div className="notif-actions">
                  {target&&<button type="button" className="soft-btn" onClick={()=>void openNotification(row)}>{isEn?`Open ${target}`:`فتح ${target}`}</button>}
                  {!row.read_at&&<button type="button" className="notif-read-btn" disabled={busy} onClick={()=>void markRead(row.notification_id)}>{isEn?'Mark as read':'تعليم كمقروء'}</button>}
                </div>
              </div>
            </li>;
          })}
        </ul>}
      {!legacy&&hasMore&&<button type="button" className="soft-btn notif-more" disabled={loading} onClick={()=>void loadMore()}>{loading?(isEn?'Loading…':'جارٍ التحميل…'):(isEn?'Load more':'تحميل المزيد')}</button>}
      </>}
    </div>}
  </div>;
}
