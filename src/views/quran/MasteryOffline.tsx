import {useEffect,useRef,useState} from 'react';
import type {QuranAsset} from '../../quran/types';
import {SESSION_RECITERS} from '../../quran-mastery/services';
import {downloadSessionPack,deleteSessionPack,inspectSessionPack,sessionPacks,type SessionPack} from '../../quran-mastery/offline';
import {listPacks,deletePack,type PackMeta} from '../../quran/offline-store';
import {listOfflineAudioPacks,deleteReciterAudioPack,type OfflineAudioPack} from '../../quran/offline-audio';
import {useLocale} from '../../i18n/locale';
import {surahDisplayName} from './i18n-helpers';

export default function MasteryOffline({asset}: {asset:QuranAsset}){
  const isEn = useLocale() === 'en';
  const [surah,setSurah]=useState(1),[reciter,setReciter]=useState(7),[packs,setPacks]=useState<SessionPack[]>(()=>sessionPacks()),[resources,setResources]=useState<PackMeta[]>([]),[chapters,setChapters]=useState<OfflineAudioPack[]>([]),[status,setStatus]=useState(''),[busy,setBusy]=useState(false),[online,setOnline]=useState(navigator.onLine);
  const controller=useRef<AbortController|null>(null);
  const refresh=async()=>{setPacks(sessionPacks());setResources(await listPacks());setChapters(listOfflineAudioPacks());};
  useEffect(()=>{void refresh();const change=()=>setOnline(navigator.onLine);window.addEventListener('online',change);window.addEventListener('offline',change);return()=>{controller.current?.abort();window.removeEventListener('online',change);window.removeEventListener('offline',change);};},[]);
  const download=async()=>{
    const range={surah,ayahStart:1,ayahEnd:asset.surahs.find(s=>s.n===surah)?.ayahs??1};
    controller.current=new AbortController();setBusy(true);
    try{
      const pack=await downloadSessionPack(reciter,range,controller.current.signal,p=>{setStatus(`${p.completed}/${p.total} · ${p.error??p.status}`);setPacks(sessionPacks());});
      setStatus(pack.status==='ready'
        ? (isEn ? 'Surah ayah audio downloaded. Test offline playback; the OS may clear cached files later.' : 'اكتمل تنزيل آيات السورة. اختبر التشغيل دون اتصال؛ قد يحذف النظام المخزن لاحقًا.')
        : pack.error ?? (isEn ? 'Partial download' : 'تنزيل جزئي'));
    }catch{
      setStatus(isEn ? 'Unable to download or save. Your learning data was not lost.' : 'تعذر التنزيل أو التخزين. لم نفقد بيانات التعلم.');
    }finally{setBusy(false);void refresh();}
  };
  const remove=async(fn:()=>Promise<void>)=>{
    try{await fn();await refresh();setStatus(isEn ? 'Pack deleted; your plans, evidence, notes, and recordings were not touched.' : 'حذفت الحزمة فقط؛ الخطط والأدلة والملاحظات والتسجيلات لم تُمسّ.');}
    catch{setStatus(isEn ? 'Unable to delete pack. Try again.' : 'تعذر حذف الحزمة. أعد المحاولة.');}
  };
  return <details className="qm-card qm-offline">
    <summary>{isEn ? 'Downloads & Offline Readiness' : 'التنزيلات والاستعداد دون اتصال'}</summary>
    <p role="status">{online ? (isEn ? 'Online' : 'متصل بالشبكة') : (isEn ? 'Offline' : 'دون اتصال')} · {isEn ? 'Downloads are saved on your device and work offline.' : 'التنزيلات محفوظة على جهازك وتعمل دون اتصال.'}</p>
    <div className="qm-fields">
      <label>{isEn ? 'Ayah Audio Surah' : 'سورة صوت الآيات'}<select value={surah} disabled={busy} onChange={e=>setSurah(Number(e.target.value))}>{asset.surahs.map(s=><option key={s.n} value={s.n}>{isEn ? (s.ename || s.name) : s.name}</option>)}</select></label>
      <label>{isEn ? 'Reciter' : 'قارئ التنزيل'}<select value={reciter} disabled={busy} onChange={e=>setReciter(Number(e.target.value))}>{SESSION_RECITERS.map(r=><option key={r.id} value={r.id}>{r.name}</option>)}</select></label>
    </div>
    <button disabled={busy} onClick={()=>void download()}>{isEn ? 'Download or Resume Ayah Audio' : 'تنزيل أو استئناف صوت الآيات'}</button>
    {busy&&<button onClick={()=>controller.current?.abort()}>{isEn ? 'Pause Download (Keep Partial)' : 'إيقاف التنزيل مع حفظ الجزئي'}</button>}
    <p role="status">{status}</p>
    {packs.map(p=><div className="qm-passage" key={p.key}>
      <div>
        <strong>{surahDisplayName(asset, p.range.surah, isEn)} · {SESSION_RECITERS.find(r=>r.id===p.reciterId)?.name}</strong>
        <p>{p.status==='ready' ? (isEn ? 'Ready' : 'جاهزة بحسب آخر تنزيل') : p.status==='error' ? (isEn ? 'Error/Partial' : 'فشل/جزئي') : (isEn ? 'Partial' : 'جزئي')} · {p.completed}/{p.total} · {p.bytes<1048576?`${Math.ceil(p.bytes/1024)} KB`:`${(p.bytes/1048576).toFixed(1)} MB`}</p>
      </div>
      <button onClick={()=>void inspectSessionPack(p).then(ok=>setStatus(ok ? (isEn ? 'Pack files are present on this device.' : 'ملفات الحزمة موجودة الآن.') : (isEn ? 'Pack is incomplete or cleared by the system; download again.' : 'الحزمة ناقصة أو حُذفت من النظام؛ أعد تنزيلها.')))}>{isEn ? 'Verify Files' : 'فحص وجود الملفات'}</button>
      <button disabled={busy} onClick={()=>void remove(()=>deleteSessionPack(p.key))}>{isEn ? 'Delete Ayah Audio' : 'حذف صوت الآيات'}</button>
    </div>)}
    <h4>{isEn ? 'Downloaded Tafsir & Translation Packs' : 'حزم التفسير والترجمة الحالية'}</h4>
    {resources.length
      ? resources.map(p=><div key={p.key} className="qm-passage">
          <span>{p.name} · {p.status==='done' ? (isEn ? 'Ready' : 'جاهزة') : p.status==='error' ? (isEn ? 'Error/Partial' : 'خطأ/جزئي') : (isEn ? 'Partial' : 'جزئي')} · {isEn ? `${p.chapters.length} surahs` : `${p.chapters.length} سور`}</span>
          <button disabled={busy} onClick={()=>void remove(()=>deletePack(p.kind,p.id))}>{isEn ? `Delete ${p.name}` : `حذف ${p.name}`}</button>
        </div>)
      : <p>{isEn ? 'No text packs downloaded. Open the Tafsir or Translation library to download.' : 'لا حزم نصية منزلة. افتح مكتبة التفسير أو الترجمة للتنزيل.'}</p>}
    <h4>{isEn ? 'Full-Surah Listening Audio' : 'صوت السور للاستماع الكامل'}</h4>
    {chapters.map(p=><div key={p.moshafId} className="qm-passage">
      <span>{p.reciterName} · {isEn ? `${p.chapters.length} surahs (listening only, not ayah-by-ayah Hifz)` : `${p.chapters.length} سور، ليس صوت آيات للحفظ`}</span>
      <button disabled={busy} onClick={()=>void remove(()=>deleteReciterAudioPack(p.moshafId))}>{isEn ? 'Delete Surah Pack' : 'حذف حزمة السور'}</button>
    </div>)}
    <button onClick={()=>{
      if(!navigator.storage?.persist){setStatus(isEn ? 'Persistent storage is not supported in this browser.' : 'الاحتفاظ الدائم غير متاح في هذا المتصفح.');return;}
      void navigator.storage.persist()
        .then(ok=>setStatus(ok ? (isEn ? 'Persistent storage granted (not a cloud backup).' : 'طلب الاحتفاظ بالتخزين مقبول، ليس نسخة احتياطية.') : (isEn ? 'Browser did not grant persistent storage; space may be cleared automatically.' : 'لم يمنح المتصفح احتفاظًا دائمًا؛ قد يخلي المساحة تلقائيًا.')))
        .catch(()=>setStatus(isEn ? 'Persistent storage is unavailable.' : 'الاحتفاظ الدائم غير متاح.'));
    }}>{isEn ? 'Request Persistent Storage' : 'طلب الاحتفاظ بالتخزين من المتصفح'}</button>
  </details>;
}
