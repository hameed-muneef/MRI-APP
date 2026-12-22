import {lazy,Suspense,useEffect,useRef,useState} from 'react';
import {useEntitlement,useEntitlementRefresh,useVisibleGoals} from './subscription/useEntitlement';
import {useHijriOffsetSync} from './hijri-offset';
import {today,type View} from './app-state';
import {useAppStore} from './store/use-app-store';
import {useAppEffects} from './store/use-app-effects';
import {AppShell} from './features/app-shell/AppShell';
import type {AppShellContext} from './features/app-shell/app-shell-context';
import type {FeatureAccess} from './features/app-shell/feature-access-types';
import {FeatureDeniedPanel} from './features/app-shell/FeatureDeniedPanel';
import {ViewErrorFallback} from './features/app-shell/ViewErrorFallback';
import {AdminAccessDenied} from './features/app-shell/AdminAccessDenied';
import {useNativeNotificationSync} from './features/app-shell/use-native-notification-sync';
import {useStartupPermissions} from './features/app-shell/use-startup-permissions';
import {fetchProfile,saveProfile,type Profile} from './user-profile';
import ErrorBoundary from './ErrorBoundary';
import type {AudioCategory} from './audio/types';
import type {QuranSection} from './features/quran/QuranSunnahView.tsx';
import {authClient} from './auth';
import {LOCAL_ONLY} from './config';
import {useOnline} from './online';
import {requestPersistentStorage} from './local-backup';
import {checkAdminAccess,type AdminAccess} from './admin-access';
import {useAppBackButton} from './navigation/useAppBackButton';
import {inDailySuite,sectionLabel} from './navigation/sections';
import type {User} from '@supabase/supabase-js';
import {normalizeWirds} from './wird-periods';
import {getCentralLocationState, subscribeCentralLocation} from './lib/location-store';
import {installAudioUnlockListeners} from './notifications/audio';
import {installAlertActionListener} from './notifications/alert-actions';
import {createToastNotifier} from './lib/toast-queue';
import {useCentralLocation} from './hooks/useCentralLocation';
import usePrayerTimes from './usePrayerTimes';
import {sanitizePrayerLocation} from './prayer-location';
import {ViewRouter,type ScreenContext} from './features/app-shell/ViewRouter';
import {useLocale,type Locale} from './i18n/locale';
import {useLocaleDomBridge} from './i18n/dom-bridge';

const AuthScreen=lazy(()=>import('./AuthScreen'));
const AdminDashboard=lazy(()=>import('./AdminDashboard'));
const OpeningWisdomPopup=lazy(()=>import('./coach/OpeningWisdomPopup'));

const loadingViewFor=(locale:Locale)=><div className="auth-loading" role="status">{locale==='en'?'Loading page…':'جارٍ تحميل الصفحة…'}</div>;
const featureByView:Partial<Record<View,string>>={day:'daily_planning',tasks:'daily_planning',week:'weekly_planning',month:'monthly_planning',goals:'goal_tracking',reflect:'self_reflection',wird:'adhkar'};
// Sections removed from the product. Old links or saved navigation targets are
// redirected to the home screen instead of rendering an empty page.
const retiredViews=new Set<string>(['circles','courses','study','shares','teacher']);

function getCrumbs(locale:Locale):Record<View,string>{
  if(locale==='en'){
    return {
      achievement:sectionLabel('achievement','en')??'Progress',
      home:'Home',
      day:sectionLabel('day','en')??'Daily Life',
      tasks:'Agenda',
      week:'Weekly Planner',
      month:'Monthly Planner',
      goals:'Strong Believer',
      coach:'Smart Coach',
      quran:'Quran & Sunnah',
      haramain:'Haramain Live',
      reflect:sectionLabel('reflect','en')??'Self-Reflection',
      wird:'Daily Adhkar',
      profile:'Profile',
      settings:'Settings',
      licenses:'Licenses & Sources',
      payment:'Subscription',
      paymentHistory:'Billing History',
      qibla:'Qibla Direction',
      mosques:'Nearby Mosques',
    };
  }
  return {
    achievement:sectionLabel('achievement')??'الإنجاز',
    home:'الرئيسية',
    day:sectionLabel('day')??'حياتي مع الله',
    tasks:'الأجندة',
    week:'أسبوعي مع الله',
    month:'شهري مع الله',
    goals:'المؤمن القوي',
    coach:'المدرّب الذكي',
    quran:'القرآن والسنة',
    haramain:'من الحرمين الشريفين',
    reflect:sectionLabel('reflect')??'حاسب نفسك',
    wird:'زكِّ نفسك',
    profile:'حسابي',
    settings:'الإعدادات',
    licenses:'التراخيص والمصادر',
    payment:'دفع الاشتراك',
    paymentHistory:'سجل الدفع',
    qibla:'اتجاه القبلة',
    mosques:'المساجد القريبة',
  };
}
function getDailySuiteViews(locale:Locale):Array<{id:View;label:string}>{
  if(locale==='en'){
    return [
      {id:'tasks',label:'Agenda'},
      {id:'day',label:'Daily'},
      {id:'week',label:'Weekly'},
      {id:'month',label:'Monthly'},
      {id:'goals',label:'Goals'},
    ];
  }
  return [
    {id:'tasks',label:'الأجندة'},
    {id:'day',label:'يومي'},
    {id:'week',label:'أسبوعي'},
    {id:'month',label:'شهري'},
    {id:'goals',label:'المؤمن القوي'},
  ];
}

export default function App(){
  const locale=useLocale();
  useLocaleDomBridge(locale);
  const loadingView=loadingViewFor(locale);
  const [user,setUser]=useState<User|null>(null);
  const [authReady,setAuthReady]=useState(!authClient||LOCAL_ONLY);
  const [adminCheck,setAdminCheck]=useState<{userId:string;status:AdminAccess}>({userId:'',status:'checking'});
  const [adminRetry,setAdminRetry]=useState(0);
  const adminAccess=adminCheck.userId===user?.id?adminCheck.status:'checking';
  useEffect(()=>{
    const privatePath=Boolean(user)||/^\/(admin|invite|reset-password)(\/|$)/.test(window.location.pathname);
    const robots=document.querySelector<HTMLMetaElement>('meta[name="robots"]');
    if(robots) robots.content=privatePath?'noindex,nofollow,noarchive':'index,follow,max-image-preview:large';
    if(privatePath) document.title=window.location.pathname.startsWith('/admin')?(locale==='en'?'الربانيون — Admin Panel':'لوحة إدارة الربانيون'):'الربانيون';
  },[user,locale]);
  useEffect(()=>{
    if(LOCAL_ONLY||!authClient)return;
    const client=authClient;
    client.auth.getUser().then(({data})=>{setUser(data.user);setAuthReady(true)}).catch(()=>setAuthReady(true));
    const {data}=client.auth.onAuthStateChange((_event,session)=>{setUser(session?.user??null);setAuthReady(true)});
    return()=>data.subscription.unsubscribe();
  },[]);
  useEffect(()=>{
    if(!user||!authClient)return;
    let active=true;
    const client=authClient;
    setAdminCheck({userId:user.id,status:'checking'});
    checkAdminAccess(()=>client.rpc('is_admin')).then(status=>{if(active)setAdminCheck({userId:user.id,status})});
    return()=>{active=false};
  },[user?.id,adminRetry]);
  if(!authReady)return <div className="auth-loading">{locale==='en'?'Verifying your account…':'جارٍ التحقق من حسابك…'}</div>;
  if(/^\/reset-password\/?$/.test(window.location.pathname))return <Suspense fallback={loadingView}><AuthScreen reset/></Suspense>;
  const adminPath=/^\/admin\/?$/.test(window.location.pathname);
  if(!LOCAL_ONLY&&!user)return <Suspense fallback={loadingView}><AuthScreen admin={adminPath}/></Suspense>;
  if(adminPath&&adminAccess==='checking')return <div className="auth-loading" role="status">{locale==='en'?'Checking admin permissions…':'جارٍ التحقق من صلاحية الإدارة…'}</div>;
  if(adminPath&&adminAccess!=='allowed')return <AdminAccessDenied adminAccess={adminAccess} user={user} onRetry={()=>setAdminRetry(value=>value+1)} onSignOut={()=>authClient?.auth.signOut()}/>;
  if(adminPath&&user)return <Suspense fallback={loadingView}><AdminDashboard user={user}/></Suspense>;
  return <Workspace key={LOCAL_ONLY?'local':user!.id} user={user} admin={adminAccess==='allowed'}/>;
}

function Workspace({user,admin}:{user:User|null;admin:boolean}){
  const [toast,setToast]=useState('');
  // الحالة والحفظ والمزامنة انتقلت إلى store مستقل (PR-21 slice 2).
  const {storageKey,state,setState,update}=useAppStore({user,onStorageError:setToast});
  const [currentDate,setCurrentDate]=useState(today);
  useEntitlementRefresh();
  useHijriOffsetSync(state.coachSettings);
  const entitlement=useEntitlement();
  const visible=useVisibleGoals(state.goals);
  const goals=visible.goals;
  const [view,setView]=useState<View>('home');
  const [quranSection,setQuranSection]=useState<QuranSection|undefined>(undefined);
  const [quranHubToken,setQuranHubToken]=useState(0);
  const [featureAccess,setFeatureAccess]=useState<FeatureAccess>({view:'home',status:'allowed',price_amount:null,currency_code:null,billing_interval:null});
  const [paymentFeature,setPaymentFeature]=useState<string|null>(null);
  const [retryFeatureAccess,setRetryFeatureAccess]=useState(0);
  const [profile,setProfile]=useState<Profile|null>(null);
  const [viewRecovery,setViewRecovery]=useState(0);
  const isOnline=useOnline();

  useEffect(()=>{void requestPersistentStorage()},[]);
  useEffect(()=>installAudioUnlockListeners(),[]);
  // أزرار «إيقاف» و«تأجيل» على التنبيهات الفورية (أندرويد): تُركَّب مرة واحدة مع بدء التطبيق.
  useEffect(()=>installAlertActionListener(),[]);
  useEffect(()=>{
    const refreshPeriods=()=>{setCurrentDate(today());setState(current=>{
      const wirds=normalizeWirds(current.wirds);
      return wirds===current.wirds?current:{...current,wirds};
    })};
    refreshPeriods();
    const timer=window.setInterval(refreshPeriods,30000);
    window.addEventListener('focus',refreshPeriods);
    const onVisible=()=>{if(document.visibilityState==='visible')refreshPeriods()};
    document.addEventListener('visibilitychange',onVisible);
    return()=>{window.clearInterval(timer);window.removeEventListener('focus',refreshPeriods);document.removeEventListener('visibilitychange',onVisible)};
  },[]);

  // المدينة المركزية اليدوية هي المرجع: إذا تغيّرت (من المساجد/القبلة) أو أُلغيت (العودة إلى GPS)
  // لا يبقى prayerLocation قديمًا يعارضها. التغيير من منتقي المواقيت نفسه يطابق الإحداثيات فلا يُمسح.
  useEffect(()=>{
    let prev=getCentralLocationState().manual;
    return subscribeCentralLocation(next=>{
      const m=next.manual,old=prev;prev=m;
      if(JSON.stringify(m)===JSON.stringify(old))return;
      setState(cur=>{
        const pl=cur.prayerLocation;
        if(!pl)return cur;
        const same=m&&Math.abs(pl.latitude-m.latitude)<0.005&&Math.abs(pl.longitude-m.longitude)<0.005;
        return same?cur:{...cur,prayerLocation:undefined};
      });
    });
  },[]);
  // Preload custom alarm & library sounds (if any) so notifications can use them.
  useEffect(()=>{void (async()=>{try{const {listAllCustomSounds,customSoundUrl}=await import('./sounds/custom-store');const {setCustomAlarmUrl,setCustomSoundUrl}=await import('./notifications/sound-selection');const all=await listAllCustomSounds();for(const rec of all){const url=customSoundUrl(rec);if(rec.slot==='alarm')setCustomAlarmUrl(url);setCustomSoundUrl(rec.slot,url);}}catch{/* ignore */}})()},[]);
  // سجل الشاشات: زر الرجوع يعيد إلى الشاشة التي جاء منها المستخدم فعلًا، وليس إلى القرآن أو الرئيسية دائمًا.
  const viewHistory=useRef<View[]>([]);
  const viewNow=useRef<View>(view);
  viewNow.current=view;
  const goTo=(v:View,record:boolean)=>{const target=retiredViews.has(v)?'home':v;if(target==='home')viewHistory.current=[];else if(record&&target!==viewNow.current){viewHistory.current.push(viewNow.current);if(viewHistory.current.length>30)viewHistory.current.shift()}if(v!=='quran')setQuranSection(undefined);setView(target);window.scrollTo({top:0,behavior:'smooth'})};
  const navigate=(v:View)=>goTo(v,true);
  const navigateFromShell=(v:View)=>{if(v==='quran'){setQuranSection(undefined);setQuranHubToken(t=>t+1);}navigate(v)};
  const navigateBack=()=>{const prev=viewHistory.current.pop();goTo(prev&&prev!==viewNow.current?prev:'home',false)};
  const openAudioCategory=(category:AudioCategory)=>{if(category==='haramain'){navigate('haramain');return}setQuranSection(category==='azkar'?'azkar':'mushaf');navigate('quran')};
  const onLeave=()=>{void authClient?.auth.signOut()};
  const requiredFeature=featureByView[view];
  useEffect(()=>{
    if(!requiredFeature||!user||admin||!authClient){setFeatureAccess({view,status:'allowed',price_amount:null,currency_code:null,billing_interval:null});return}
    let active=true;
    const client=authClient;
    setFeatureAccess({view,status:'checking',price_amount:null,currency_code:null,billing_interval:null});
    Promise.all([
      client.rpc('has_feature_access',{p_feature_key:requiredFeature}),
      client.from('platform_features').select('title,enabled,price_amount,currency_code,billing_interval').eq('key',requiredFeature).maybeSingle(),
    ]).then(([accessResult,featureResult])=>{
      if(!active)return;
      if(accessResult.error||featureResult.error){setFeatureAccess({view,status:'error',price_amount:null,currency_code:null,billing_interval:null});return}
      const feature=featureResult.data as {title:string;enabled:boolean;price_amount:number|null;currency_code:string|null;billing_interval:string|null}|null;
      setFeatureAccess({view,status:accessResult.data===true?'allowed':'denied',title:feature?.title,enabled:feature?.enabled??true,price_amount:feature?.price_amount??null,currency_code:feature?.currency_code??null,billing_interval:feature?.billing_interval??null});
    }).catch(()=>{if(active)setFeatureAccess({view,status:'error',price_amount:null,currency_code:null,billing_interval:null})});
    return()=>{active=false};
  },[view,requiredFeature,user?.id,admin,retryFeatureAccess]);

  // مُشعِر واحد للرسائل القصيرة: الرسالة الجديدة تلغي مؤقّت السابقة كي لا تُمحى قبل وقتها.
  const toastNotifier=useRef<ReturnType<typeof createToastNotifier>|null>(null);
  if(!toastNotifier.current)toastNotifier.current=createToastNotifier(setToast);
  useEffect(()=>()=>toastNotifier.current?.dispose(),[]);
  const notify=(t:string)=>toastNotifier.current?.notify(t);
  const {completePlanDayTask,openPlanTask,completeQuranTask}=useAppEffects({state,setState,update,goals,currentDate,navigate,setQuranSection,notify});
  const locale=useLocale();
  // زر/إيماءة الرجوع: إغلاق الطبقات ثم العودة للرئيسية ثم تأكيد الخروج بضغطتين.
  useAppBackButton({
    view,
    onNavigateHome:()=>navigateBack(),
    onExitHint:()=>notify(locale==='en'?'Press back again to exit':'اضغط زر الرجوع مرة أخرى للخروج'),
  });
  useEffect(()=>{
    if(!user){setProfile(null);return}
    let active=true;
    fetchProfile(user.id).then(loaded=>{
      if(!active)return;
      setProfile(loaded);
      let draft='';
      try{draft=sessionStorage.getItem('rabbani-profile-draft')??''}catch{}
      // The confirmation link usually opens in a new tab, where the session draft is gone.
      const meta=user.user_metadata as {first_name?:string;last_name?:string;country?:string}|undefined;
      if(!draft&&!loaded?.first_name&&meta?.first_name&&meta.last_name&&meta.country)draft=JSON.stringify({firstName:meta.first_name,lastName:meta.last_name,country:meta.country});
      if(!draft)return;
      try{
        const parsed=JSON.parse(draft) as {firstName:string;lastName:string;country:string};
        if(!parsed.firstName||!parsed.lastName||!parsed.country)return;
        sessionStorage.removeItem('rabbani-profile-draft');
        saveProfile({firstName:parsed.firstName,lastName:parsed.lastName,country:parsed.country,gender:''})
          .then(()=>fetchProfile(user.id)).then(fresh=>{if(active)setProfile(fresh)})
          .catch(()=>{});
      }catch{}
    }).catch(()=>{});
    return()=>{active=false};
  },[user?.id]);

  const sharedLocation = useCentralLocation();
  const locatedPrayers = usePrayerTimes(
    Boolean(state.prayerLocation) || Boolean(sharedLocation.coords),
    sanitizePrayerLocation(state.prayerLocation),
  );
  const mergedTaskPrayers = {
    ...((profile?.prayer_settings?.times as Record<string, string> | undefined) ?? {}),
    ...locatedPrayers.prayers,
    ...state.prayers,
  };

  useNativeNotificationSync({user, state, goals, locatedPrayers, mergedTaskPrayers});

  useStartupPermissions({user});


  const accessMatchesView=featureAccess.view===view;
  const canRenderView=!requiredFeature||!user||admin||(accessMatchesView&&featureAccess.status==='allowed');
  const checkingFeature=Boolean(user&&requiredFeature&&!admin&&(!accessMatchesView||featureAccess.status==='checking'));
  const deniedFeature=Boolean(user&&requiredFeature&&!admin&&accessMatchesView&&featureAccess.status==='denied');
  const featureCheckFailed=Boolean(user&&requiredFeature&&!admin&&accessMatchesView&&featureAccess.status==='error');
  const screen:ScreenContext={
    view,
    state,
    setState,
    update,
    navigate,
    navigateBack,
    notify,
    admin,
    user,
    profile,
    mergedTaskPrayers,
    goals,
    hiddenGoals:visible.hidden,
    currentDate,
    entitlement,
    quranSection,
    setQuranSection,
    quranHubToken,
    completePlanDayTask,
    openPlanTask,
    completeQuranTask,
    paymentFeature,
  };
  const loadingView=loadingViewFor(locale);
  const crumbs=getCrumbs(locale);
  const dailySuiteViews=getDailySuiteViews(locale);
  const shell:AppShellContext={view,navigate:navigateFromShell,navigateBack,user,admin,profile,state,notify,isOnline,toast,openAudioCategory,crumbs,onLeave};
  return <AppShell shell={shell} canRenderView={canRenderView}>{view!=='home'&&<div className="page-top-nav">{inDailySuite(view)&&view!=='tasks'&&<nav className="section-subnav" aria-label={locale==='en'?'Daily Life sections':'أقسام حياتي مع الله'}>{dailySuiteViews.map(item=><button key={item.id} type="button" className={view===item.id?'active':''} aria-current={view===item.id?'page':undefined} onClick={()=>navigate(item.id)}>{item.label}</button>)}</nav>}</div>}
    {checkingFeature&&<div className="auth-loading" role="status">{locale==='en'?'Checking feature access…':'جارٍ التحقق من استحقاق الميزة…'}</div>}
    {deniedFeature&&<FeatureDeniedPanel featureAccess={featureAccess} requiredFeature={requiredFeature} navigate={navigate} setPaymentFeature={setPaymentFeature} user={user}/>}
    {featureCheckFailed&&<section className="panel feature-access-required" role="alert"><h2>{locale==='en'?'Unable to verify feature access':'تعذّر التحقق من صلاحية الميزة'}</h2><p>{locale==='en'?'Please check your internet connection and try again.':'لم نفتح القسم لأن خدمة الصلاحيات لم تُرجع نتيجة موثوقة. تحقق من الاتصال ثم أعد المحاولة.'}</p><button className="soft-btn" onClick={()=>setRetryFeatureAccess(value=>value+1)}>{locale==='en'?'Retry':'إعادة التحقق'}</button></section>}
    {canRenderView&&<ErrorBoundary storageKey={storageKey} key={`${view}:${viewRecovery}`} fallback={<ViewErrorFallback onRetry={()=>setViewRecovery(value=>value+1)}/>}><Suspense fallback={loadingView}>
    <ViewRouter ctx={screen}/>
    </Suspense></ErrorBoundary>}
    <Suspense fallback={null}>
      <OpeningWisdomPopup
        coachSettings={state.coachSettings}
        onCoachSettings={(coachSettings)=>setState((current)=>({...current,coachSettings}))}
        currentDate={currentDate}
        notify={notify}
      />
    </Suspense>
</AppShell>;
}
