import {useEffect,useLayoutEffect,useMemo,useRef,useState} from 'react';
import type {QuranAsset} from '../../quran/types';
import {basmalaText,referenceLabel,showsBasmala,surahInfo,toArabicNumber,verseBody,verseMarker} from '../../quran/content';
import {uid} from '../../id';
import {deleteRecording,readRecording,saveRecording} from '../../quran-mastery/recording-store';
import type {AssessmentLabel,HideMode,MasterySession,MasteryStateRoot,RepetitionEvent,RepetitionScope,SessionPurpose,VerseRange} from '../../quran-mastery/types';
import {ASSESSMENT_LABELS,HIDE_MODES,MASTERY_SCHEMA_VERSION,MASTERY_STATES,REPETITION_PRESETS} from '../../quran-mastery/types';
import {advanceStage,applyAssessment,completePlayback,connectionChains,connectionWithPrevious,createRecallAttempt,createRepetitionEvent,createSession,dateKey,formatCumulativePreview,groupCumulativeLinkSteps,interruptPlayback,interruptSession,resumeSession,STAGE_LABELS,type CumulativePlayStep} from '../../quran-mastery/engine';
import {loadMasteryState,saveMasteryState,masteryStorageIssue} from '../../quran-mastery/storage';
import {hiddenAriaLabel,hideVerse,initialHide,isHidden,revealAll,revealVerse} from '../../quran-mastery/hide';
import {createBrowserRecorder,type SessionRecorder} from '../../quran-mastery/recorder';
import {selectRange,SESSION_RECITERS} from '../../quran-mastery/services';
import {sessionAudio,SESSION_AUDIO_OWNER} from '../../quran/audio-adapter';
import {useBackgroundAudio} from '../../audio/useBackgroundAudio';
import UnderstandingSheet from './UnderstandingSheet';
import MasteryPlanning from './MasteryPlanning';
import MasteryOffline from './MasteryOffline';
import '../../quran-mastery/mastery.css';
import {useScrollLock} from '../../navigation/useScrollLock';
import {toLatinDigits} from '../../lib/ui-numbers';
import {useLocale} from '../../i18n/locale';
import {assessmentLabel,hideModeHint,hideModeLabel,localizedRefLabel,masteryStateLabel,stageLabel,surahDisplayName} from './i18n-helpers';

type Props={asset:QuranAsset;purpose:SessionPurpose;notify:(text:string)=>void};
const upsert=<T extends {id:string}>(list:T[],item:T)=>[...list.filter(v=>v.id!==item.id),item];
export type LineStart=[number,number,number,number?];
export type PageWord={s:number;a:number;w:number;text:string;last:boolean;marker:string};
let pageLinesPromise:Promise<Record<string,LineStart[]>|null>|null=null;
// Madinah mushaf line breaks: Quran.com API v4 verses/by_page word line_number, compacted into /quran/mushaf-lines.json.
export const loadPageLines=()=>{pageLinesPromise??=fetch('/quran/mushaf-lines.json').then(r=>r.ok?r.json():null).then(j=>(j&&j.pages)||null).catch(()=>null);return pageLinesPromise;};
const verseTokens=(t:string)=>{const parts=t.replace(/\s*۝.*$/u,'').trim().split(/\s+/).filter(Boolean);const out:string[]=[];let pend='';for(const w of parts){if(!/\p{L}/u.test(w)){pend+=w+' ';continue;}out.push(pend+w);pend='';}if(pend&&out.length)out[out.length-1]+=' '+pend.trim();return out;};
export const buildPageLines=(asset:QuranAsset,starts:LineStart[]|undefined):PageWord[][]|null=>{
  if(!starts||starts.length<2)return null;
  const first=starts[0],end=starts[starts.length-1];
  const verses=asset.verses;const i0=verses.findIndex(v=>v.s===first[0]&&v.a===first[1]);if(i0<0)return null;
  const flat:PageWord[]=[];
  for(let i=i0;i<verses.length;i++){const v=verses[i];const toks=verseTokens(v.t);const isEnd=v.s===end[0]&&v.a===end[1];const from=i===i0?first[2]:0;const to=isEnd?end[2]:toks.length;
    if(to>toks.length||from>to)return null;
    for(let w=from;w<to;w++)flat.push({s:v.s,a:v.a,w,text:toks[w],last:w===toks.length-1,marker:verseMarker(v.t)||`۝${toArabicNumber(v.a)}`});
    if(isEnd)break;}
  const startKeys=new Set(starts.slice(0,-1).map(x=>`${x[0]}:${x[1]}:${x[2]}`));
  const lines:PageWord[][]=[];
  for(const word of flat){if(startKeys.has(`${word.s}:${word.a}:${word.w}`)||!lines.length)lines.push([]);lines[lines.length-1].push(word);}
  return lines.length===starts.length-1?lines:null;
};
export default function MasteryWorkspace({asset,purpose:initialPurpose,notify}:Props){
  const isEn=useLocale()==='en';
  const [purpose,setPurpose]=useState<SessionPurpose>(initialPurpose);
  useEffect(()=>setPurpose(initialPurpose),[initialPurpose]);
  const entryRef=useRef<HTMLElement>(null);
  const [root,setRoot]=useState(()=>loadMasteryState());
  const rootRef=useRef(root);
  const [storageError,setStorageError]=useState(()=>masteryStorageIssue());
  const [savedUrl,setSavedUrl]=useState('');
  useEffect(()=>()=>{if(savedUrl)URL.revokeObjectURL(savedUrl);},[savedUrl]);
  const commit=(fn:(r:MasteryStateRoot)=>MasteryStateRoot)=>{
    const next=fn(rootRef.current);
    try {saveMasteryState(next,rootRef.current);rootRef.current=next;setRoot(next);setStorageError('');return true;}
    catch (error) {setStorageError(`${error instanceof Error?error.message:(isEn?'Could not save on device.':'تعذر الحفظ على الجهاز.')} ${isEn?'Changes were not saved.':'لم يُسجّل التغيير.'}`);return false;}
  };
  const [surah,setSurah]=useState(1),[from,setFrom]=useState(1),[to,setTo]=useState(3);
  const [activeId,setActiveId]=useState<string|null>(null);
  const [summary,setSummary]=useState('');
  const [celebrate,setCelebrate]=useState(false);
  useScrollLock(celebrate);
  const [validation,setValidation]=useState('');
  const active=root.sessions.find(s=>s.id===activeId);
  useEffect(()=>{const frame=requestAnimationFrame(()=>{const heading=entryRef.current?.querySelector<HTMLElement>('h2');heading?.focus({preventScroll:true});entryRef.current?.scrollIntoView({block:'start',behavior:'auto'});});return()=>cancelAnimationFrame(frame);},[activeId]);
  const max=asset.surahs.find(s=>s.n===surah)?.ayahs??1;
  const open=(range:VerseRange,passageId?:string,resume?:MasterySession,sessionPurpose:SessionPurpose=purpose)=>{
    const now=new Date().toISOString();
    const id=passageId??uid();
    const session=resume?{...resumeSession(resume,uid),...(resume.stage==='assess'?{stage:'recite' as const}:{})}:createSession({purpose:sessionPurpose,passageId:id,range,newId:uid});
    const oldAttempt=resume?rootRef.current.recallAttempts.filter(a=>a.sessionId===resume.id).slice(-1)[0]:undefined;
    const continuedAttempt=oldAttempt?{...oldAttempt,id:uid(),sessionId:session.id,completedAt:undefined,createdAt:now}:undefined;
    const ok=commit(r=>({...r,recallAttempts:continuedAttempt?[...r.recallAttempts,continuedAttempt]:r.recallAttempts,passages:passageId?r.passages:[...r.passages,{id,range,order:0,schemaVersion:MASTERY_SCHEMA_VERSION,createdAt:now,updatedAt:now}],sessions:[...r.sessions,session],updatedAt:now}));
    if(ok){setActiveId(session.id);setSummary('');}
  };
  const create=()=>{
    const range={surah,ayahStart:from,ayahEnd:to};
    if(!selectRange(asset,range).length||from<1||to>max||to<from){setValidation(isEn?`Choose a valid ayah range from 1 to ${toLatinDigits(max)}, with the end after the start.`:`اختر نطاقًا صحيحًا من ١ إلى ${toLatinDigits(max)}، والنهاية بعد البداية.`);return;}
    setValidation('');open(range);
  };
  // Interrupted records remain immutable; only the newest session per passage can be resumed.
  const latest=new Map<string,MasterySession>();
  root.sessions.forEach(s=>latest.set(s.passageId,s));
  const resumable=[...latest.values()].filter(s=>s.purpose===purpose&&(!s.endedAt||s.completionReason==='interrupted'));
  const finish=(message:string)=>{setActiveId(null);setSummary(message);setCelebrate(message.startsWith('أتممت الجلسة')||message.startsWith('Session completed'));};
  if(active&&!active.endedAt)return <SessionPanel key={active.id} asset={asset} session={active} root={root} commit={commit} notify={notify} storageError={storageError} onClose={finish}/>;
  return <section ref={entryRef} className="qm-workspace" dir={isEn?'ltr':'rtl'} aria-label={isEn?'Hifz & Mastery Mushaf':'مصحف الحفظ والإتقان'}>
    <header className="qm-heading"><span className="qm-kicker">{isEn?'Hifz & Mastery Mushaf · Stored locally on your device':'مصحف الحفظ والإتقان · محلي على جهازك'}</span><h2 tabIndex={-1}>{purpose==='new'?(isEn?'Start Memorizing Step by Step':'ابدأ حفظك خطوة بخطوة'):(isEn?'Revise What You Memorized':'راجع ما حفظته')}</h2><p>{purpose==='new'?(isEn?'Choose a few ayahs and tap Start Hifz.':'اختر آيات قليلة واضغط ابدأ الحفظ.'):(isEn?'Choose a passage to recite from memory, or open your due revisions below.':'اختر مقطعًا لتسميعه من الذاكرة، أو افتح مراجعاتك المستحقة أدناه.')}</p></header>
    <nav className="qm-chips qm-purpose" aria-label={isEn?'Hifz and Revision Path':'مسار الحفظ والمراجعة'}>
      <button aria-pressed={purpose==='new'} onClick={()=>setPurpose('new')}>{isEn?'New Hifz':'حفظ جديد'}</button>
      <button aria-pressed={purpose==='revision'} onClick={()=>setPurpose('revision')}>{isEn?'Revision & Recall':'مراجعة واسترجاع'}</button>
    </nav>
    {storageError&&<p role="alert" className="qm-error">{storageError}</p>}
    {summary&&<div className="qm-notice" role="status">{summary}</div>}
    {celebrate&&summary&&<div className="qm-done-backdrop" role="dialog" aria-modal="true" aria-label={isEn?'Session Completed':'تمت الجلسة'}><div className="qm-done"><span className="qm-done-mark" aria-hidden="true">✓</span><h3>{isEn?'Session Completed — Alhamdulillah':'تمت الجلسة بحمد الله'}</h3><p>{summary}</p><button className="qm-primary" autoFocus onClick={()=>setCelebrate(false)}>{isEn?'Alhamdulillah, Done':'تم بحمد الله'}</button></div></div>}
    {resumable.length>0&&<div className="qm-card"><h3>{isEn?'Resume Where You Left Off':'أكمل من حيث توقفت'}</h3>{resumable.map(s=><button className="qm-row" key={s.id} onClick={()=>{
      // Close a stale live record (e.g. after browser crash) before resuming.
      if(!s.endedAt&&!commit(r=>({...r,sessions:upsert(r.sessions,interruptSession(s))})))return;
      open(s.range,s.passageId,s);
    }}>{localizedRefLabel(asset,s.range.surah,s.range.ayahStart,s.range.ayahEnd,isEn)} · {stageLabel(s.stage,isEn)} <span>{isEn?'Resume →':'استئناف ←'}</span></button>)}</div>}
    <div className="qm-card"><h3>{summary?(isEn?'Another Session (Optional)':'جلسة أخرى (اختياري)'):(isEn?'1. Choose Ayahs':'1. اختر الآيات')}</h3><p className="qm-muted">{isEn?'Start with a small passage. We preselected the first three ayahs of Al-Fatihah, and you can change them anytime.':'ابدأ بمقطع صغير. اخترنا لك أول ثلاث آيات من الفاتحة، ويمكنك تغييرها.'}</p><div className="qm-fields">
      <label>{isEn?'Surah':'السورة'}<select value={surah} onChange={e=>{setSurah(Number(e.target.value));setFrom(1);setTo(Math.min(3,asset.surahs.find(s=>s.n===Number(e.target.value))?.ayahs??1));}}>{asset.surahs.map(s=><option key={s.n} value={s.n}>{surahDisplayName(asset,s.n,isEn)}</option>)}</select></label>
      <label>{isEn?'From Ayah':'من الآية'}<input type="number" min="1" max={max} value={from} onChange={e=>setFrom(Number(e.target.value))}/></label>
      <label>{isEn?'To Ayah':'إلى الآية'}<input type="number" min={from} max={max} value={to} onChange={e=>setTo(Number(e.target.value))}/></label>
    </div>{validation&&<p role="alert" className="qm-error">{validation}</p>}<p>2. {purpose==='new'?(isEn?'Begin by listening, then move step by step.':'ابدأ بالاستماع، ثم انتقل خطوة بخطوة.'):(isEn?'Recite the passage from memory, then self-assess your recall.':'سمّع المقطع، ثم قيّم استرجاعك بنفسك.')}</p><button className="qm-primary" onClick={create}>{purpose==='new'?(isEn?'Start Hifz':'ابدأ الحفظ'):(isEn?'Start Recall':'ابدأ الاسترجاع')}</button></div>
    <details className="qm-card qm-tools" open={purpose==='revision'?true:undefined}><summary>{isEn?'My Plans, Today’s Revisions & Progress':'خططي ومراجعات اليوم والتقدم'}</summary><MasteryPlanning asset={asset} root={root} commit={commit} open={open}/></details>
    <MasteryOffline asset={asset}/>
    {root.recordings.length>0&&<div className="qm-card"><h3>{isEn?'My Local Device Recordings':'تسجيلاتي الخاصة على الجهاز'}</h3><p>{isEn?'Recordings are never uploaded. Clearing browser data will also delete them.':'لا تُرفع التسجيلات. حذف بيانات المتصفح يحذفها أيضًا.'}</p>{root.recordings.map(meta=><div className="qm-passage" key={meta.id}><span>{new Date(meta.createdAt).toLocaleString(isEn?'en-US':'ar-EG-u-nu-latn')} · {Math.round(meta.durationMs/1000)} {isEn?'sec':'ثانية'}</span><button onClick={()=>void readRecording(meta.id).then(value=>{if(value)setSavedUrl(URL.createObjectURL(value.blob));else notify(isEn?'Recording file not found on this device.':'ملف التسجيل غير موجود على هذا الجهاز.');}).catch(()=>notify(isEn?'Could not open local recording.':'تعذر فتح التسجيل المحلي.'))}>{isEn?'Listen':'استماع'}</button><button onClick={()=>void deleteRecording(meta.id).then(()=>{setSavedUrl('');commit(r=>({...r,recordings:r.recordings.filter(x=>x.id!==meta.id)}));}).catch(()=>notify(isEn?'Could not delete recording. Please try again.':'تعذر حذف التسجيل. أعد المحاولة.'))}>{isEn?'Delete Saved Recording':'حذف التسجيل المحفوظ'}</button></div>)}{savedUrl&&<audio controls src={savedUrl} aria-label={isEn?'Locally saved recording':'تسجيل محفوظ محليًا'}/>}</div>}
    {root.passages.length>0&&<div className="qm-card"><h3>{isEn?'Your Passages & Mastery Evidence':'مقاطعك وأدلة الإتقان'}</h3>{root.passages.map(p=>{
      const projection=root.projections.find(x=>x.passageId===p.id),schedule=root.schedules.find(x=>x.passageId===p.id);
      return <div className="qm-passage" key={p.id}><div><strong>{localizedRefLabel(asset,p.range.surah,p.range.ayahStart,p.range.ayahEnd,isEn)}</strong><p>{masteryStateLabel(projection?.state,isEn)}{schedule?(isEn?` · Revision: ${schedule.dueDate}${schedule.dueDate<=dateKey()?' · Due':''}`:` · المراجعة: ${schedule.dueDate}${schedule.dueDate<=dateKey()?' · مستحقة':''}`):''}</p><small>{isEn?`${projection?.evidence.length??0} assessed attempts · ${projection?.policyVersion??'mastery-v1'}`:`${projection?.evidence.length??0} دليل مُقيّم · ${projection?.policyVersion??'mastery-v1'}`}</small></div><button onClick={()=>open(p.range,p.id,undefined,'revision')}>{isEn?'Revise Passage':'مراجعة المقطع'}</button></div>;
    })}</div>}
  </section>;
}

type SessionProps={asset:QuranAsset;session:MasterySession;root:MasteryStateRoot;commit:(fn:(r:MasteryStateRoot)=>MasteryStateRoot)=>boolean;notify:(s:string)=>void;storageError:string;onClose:(s:string)=>void};
export function SessionPanel({asset,session,root,commit,notify,storageError,onClose}:SessionProps){
  const isEn=useLocale()==='en';
  const isEnRef=useRef(isEn);isEnRef.current=isEn;
  const panelRef=useRef<HTMLElement>(null);
  useEffect(()=>{const frame=requestAnimationFrame(()=>{const heading=panelRef.current?.querySelector<HTMLElement>('h2');heading?.focus({preventScroll:true});panelRef.current?.scrollIntoView({block:'start',behavior:'auto'});});return()=>cancelAnimationFrame(frame);},[session.stage]);
  const sessionRef=useRef(session);sessionRef.current=session;
  const commitRef=useRef(commit);commitRef.current=commit;
  const verses=useMemo(()=>selectRange(asset,session.range),[asset,session.range]);
  const ayahs=verses.map(v=>v.a);
  const [hide,setHide]=useState(()=>initialHide(root.recallAttempts.filter(a=>a.sessionId===session.id).slice(-1)[0]?.hideMode??'B',ayahs));
  const [attemptId,setAttemptId]=useState<string|null>(()=>root.recallAttempts.filter(a=>a.sessionId===session.id) .slice(-1)[0]?.id??null);
  const plan=root.plans.find(p=>p.id===root.passages.find(p=>p.id===session.passageId)?.planId);
  const [repeat,setRepeat]=useState(plan?.repeatPreset??3),[scope,setScope]=useState<RepetitionScope>(session.stage==='connect'?'cumulative':'verse'),[pause,setPause]=useState(0),[auto,setAuto]=useState(true),[reciter,setReciter]=useState(plan?.reciterId??7);
  const [chain,setChain]=useState(()=>Math.max(0,session.range.ayahEnd-session.range.ayahStart)),[connectPrevious,setConnectPrevious]=useState(false);
  // الربط التراكمي حصريًا لمرحلة الربط؛ باقي المراحل تستخدم النطاق المختار فقط.
  const effectiveScope:RepetitionScope=session.stage==='connect'?'cumulative':scope==='cumulative'?'verse':scope;
  const playerState=useBackgroundAudio();
  const [selectedAyah,setSelectedAyah]=useState(session.range.ayahStart);
  const [paused,setPaused]=useState(false),[speed,setSpeed]=useState(1);
  const pausedRef=useRef(false),pendingNext=useRef<(()=>void)|null>(null);
  const speedRef=useRef(speed);speedRef.current=speed;
  const [audioStatus,setAudioStatus]=useState(()=>isEn?'Ready to listen':'جاهز للاستماع'),[playing,setPlaying]=useState(false);
  const [recorderSnapshot,setRecorderSnapshot]=useState({status:'idle',url:'',mimeType:'',durationMs:0});
  const recorder=useRef<SessionRecorder|null>(null);
  const mounted=useRef(false);
  const generation=useRef(0),timer=useRef<ReturnType<typeof setTimeout>|null>(null),eventRef=useRef<RepetitionEvent|null>(null),inFlight=useRef(false);
  const [completed,setCompleted]=useState(0);
  const [tally,setTally]=useState(0);
  const [pageIdx,setPageIdx]=useState(0);
  const [lineData,setLineData]=useState<Record<string,LineStart[]>|null>(null);
  const linesRef=useRef<HTMLDivElement>(null);
  const [playingAyah,setPlayingAyah]=useState<number|null>(null);
  const [recallDone,setRecallDone]=useState(false);
  const chains=connectionChains(session.range);
  const previous=root.sessions.filter(s=>s.completionReason==='completed'&&s.range.surah===session.range.surah&&s.range.ayahEnd+1===session.range.ayahStart) .slice(-1)[0];
  const connected=connectPrevious?connectionWithPrevious(session.range,previous?.range):chains[chain];
  const [showUnderstanding,setShowUnderstanding]=useState(false);
  const [understandingAyah,setUnderstandingAyah]=useState(session.range.ayahStart);
  const openUnderstanding=(ayah=session.range.ayahStart)=>{if(session.stage==='recite')reveal();setUnderstandingAyah(ayah);setShowUnderstanding(true);};
  const attempt=root.recallAttempts.find(a=>a.id===attemptId);
  
  const stopAudio=(interrupted=true)=>{
    pausedRef.current=false;setPaused(false);pendingNext.current=null;generation.current++; if(timer.current)clearTimeout(timer.current);timer.current=null;
    sessionAudio.cancel();
    if(interrupted&&eventRef.current&&(inFlight.current||playing)){const e=interruptPlayback(eventRef.current);eventRef.current=e;commitRef.current(r=>({...r,repetitionEvents:upsert(r.repetitionEvents,e)}));}
    inFlight.current=false;setPlaying(false);setPlayingAyah(null);
  };
  useEffect(()=>{
    mounted.current=true;
    recorder.current=createBrowserRecorder(()=>{const snap=recorder.current?.snapshot();if(snap)setRecorderSnapshot(snap);});
    const interrupt=()=>{stopAudio();recorder.current?.discard('background');const current=sessionRef.current;if(!current.endedAt)commitRef.current(r=>({...r,sessions:upsert(r.sessions,interruptSession(current))}));onClose(isEnRef.current?'Session position saved for resuming. Temporary recording was cleared upon exit.':'حُفظ موضع الجلسة للاستئناف. التسجيل المؤقت حُذف عند الخروج.');};
    const visibility=()=>{if(document.visibilityState==='hidden')interrupt();};
    document.addEventListener('visibilitychange',visibility);window.addEventListener('pagehide',interrupt);
    return()=>{mounted.current=false;document.removeEventListener('visibilitychange',visibility);window.removeEventListener('pagehide',interrupt);stopAudio();recorder.current?.dispose();queueMicrotask(()=>{const current=sessionRef.current;if(!mounted.current&&!current.endedAt)commitRef.current(r=>({...r,sessions:upsert(r.sessions,interruptSession(current))}));});};
  // Instance owns resources for this one session only.
  // eslint-disable-next-line react-hooks/exhaustive-deps
  },[]);
  const ensureAttempt=(mode:HideMode=hide.mode)=>{
    if(attemptId)return attemptId;
    const a=createRecallAttempt({sessionId:session.id,range:session.range,hideMode:mode,newId:uid});
    if(commit(r=>({...r,recallAttempts:[...r.recallAttempts,a]}))) {setAttemptId(a.id);return a.id;}return null;
  };
  const changeMode=(mode:HideMode)=>{
    stopAudio();
    const a=createRecallAttempt({sessionId:session.id,range:session.range,hideMode:mode,newId:uid});
    if(commit(r=>({...r,recallAttempts:[...r.recallAttempts,a]}))){setAttemptId(a.id);setHide(initialHide(mode,ayahs));setRecallDone(false);}
  };
  const reveal=(ayah?:number)=>{
    const id=ensureAttempt();if(!id)return;
    const next=ayah==null?revealAll(hide,ayahs):revealVerse(hide,ayahs,ayah);
    if(commit(r=>({...r,recallAttempts:r.recallAttempts.map(a=>a.id===id?{...a,helpEvents:[...a.helpEvents,{kind:ayah==null?'reveal_all':'reveal_verse',surah:session.range.surah,ayah,at:new Date().toISOString()}]}:a)})))setHide(next);
  };
  const cursor=useRef({group:0,verse:0,cycle:0});
  const playbackStart=useRef(selectedAyah);
  const selectedReciter=useRef(reciter);selectedReciter.current=reciter;
  const play=async(resume=false)=>{
    if(!resume)stopAudio();if(!resume){cursor.current={group:0,verse:0,cycle:0};playbackStart.current=effectiveScope==='passage'||effectiveScope==='cumulative'?session.range.ayahStart:selectedAyah;}const token=generation.current;setPlaying(true);if(!resume)setCompleted(0);setAudioStatus(isEnRef.current?'Preparing recitation…':'جارٍ تجهيز التلاوة…');
    const range=session.stage==='connect'?connected:{...session.range,ayahStart:playbackStart.current};
    const selected=selectRange(asset,range);
    const cumGroups:CumulativePlayStep<(typeof selected)[number]>[][]|null=effectiveScope==='cumulative'?groupCumulativeLinkSteps(selected,repeat):null;
    const groups=cumGroups?cumGroups.map(g=>g.map(step=>step.verse)):effectiveScope==='verse'?selected.map(v=>[v]):effectiveScope==='group'?Array.from({length:Math.ceil(selected.length/2)},(_,i)=>selected.slice(i*2,i*2+2)):[selected];
    const targetCycles=cumGroups?1:repeat;
    let groupIndex=cursor.current.group,verseIndex=cursor.current.verse,cycle=cursor.current.cycle;
    const createEvent=()=>{const group=groups[groupIndex];const e=createRepetitionEvent({sessionId:session.id,scope:effectiveScope,configured:repeat,newId:uid,surah:range.surah,ayah:effectiveScope==='verse'?group[0].a:cumGroups?selected[groupIndex]?.a:undefined,groupRefs:group.map(v=>`${v.s}:${v.a}`),reciterId:selectedReciter.current});eventRef.current=e;return commit(r=>({...r,repetitionEvents:[...r.repetitionEvents,e]}));};
    if(!groups.length||groupIndex>=groups.length){stopAudio();return;}
    if(!resume||!eventRef.current){if(!createEvent()){stopAudio();return;}}else{const updated={...eventRef.current,reciterId:selectedReciter.current,reciterHistory:[...(eventRef.current.reciterHistory??[{reciterId:eventRef.current.reciterId??7,at:eventRef.current.createdAt,completedBefore:0}]),{reciterId:selectedReciter.current,at:new Date().toISOString(),completedBefore:eventRef.current.completed}]};eventRef.current=updated;commit(r=>({...r,repetitionEvents:upsert(r.repetitionEvents,updated)}));}
    const next=async():Promise<void>=>{
      if(token!==generation.current)return;
      const verse=groups[groupIndex][verseIndex];const cumStep=cumGroups?.[groupIndex]?.[verseIndex];
      setPlayingAyah(verse.a);setSelectedAyah(verse.a);
      setAudioStatus(isEnRef.current
        ?(cumStep?(cumStep.phase==='solo'?`Ayah ${toLatinDigits(verse.a)} (solo) · Repeat ${toLatinDigits(cumStep.repeatIndex)} of ${toLatinDigits(cumStep.repeatTotal)}`:`Link ${toLatinDigits(cumStep.linkFromAyah)}–${toLatinDigits(cumStep.linkToAyah)} · Ayah ${toLatinDigits(verse.a)}`):`Ayah ${toLatinDigits(verse.a)} · Repeat ${toLatinDigits(cycle+1)} of ${toLatinDigits(repeat)}`)
        :(cumStep?(cumStep.phase==='solo'?`الآية ${toArabicNumber(verse.a)} (وحدها) · تكرار ${toLatinDigits(cumStep.repeatIndex)} من ${toLatinDigits(cumStep.repeatTotal)}`:`ربط ${toArabicNumber(cumStep.linkFromAyah)}–${toArabicNumber(cumStep.linkToAyah)} · الآية ${toArabicNumber(verse.a)}`):`الآية ${toArabicNumber(verse.a)} · تكرار ${toLatinDigits(cycle+1)} من ${toLatinDigits(repeat)}`));
      inFlight.current=true;
      const result=await sessionAudio.playVerse({reciterId:selectedReciter.current,surah:verse.s,ayah:verse.a,title:`${localizedRefLabel(asset,verse.s,verse.a,verse.a,isEnRef.current)}`,playbackRate:speedRef.current});
      if(token!==generation.current||result==='cancelled')return;
      inFlight.current=false;
      if(result==='missing'){setAudioStatus(isEnRef.current?'Audio unavailable. Try again or continue without audio; no playback was counted.':'الصوت غير متاح. أعد المحاولة أو تابع دون صوت؛ لم يُحسب تشغيل.');stopAudio();return;}
      if(result==='rejected-narration'){setAudioStatus(isEnRef.current?'This reciter does not match the displayed Hafs Mushaf text; no substitute was used and no playback was counted.':'هذا القارئ غير متوافق مع نص حفص المعروض؛ لم يُستبدل بآخر ولم يُحسب تشغيل.');stopAudio();return;}
      if(result==='error'){setAudioStatus(isEnRef.current?'Could not play recitation. The ayah was not skipped and no playback was counted.':'تعذر تشغيل التلاوة. لم نتجاوز الآية ولم يُحسب تشغيل.');stopAudio();return;}
      if(result==='preempted'){setAudioStatus(isEnRef.current?'Session audio paused because another playback started or the player stopped. Not counted.':'توقف صوت الجلسة لأن تشغيلًا آخر بدأ أو أُوقف المشغّل. لم يُحسب تشغيل.');stopAudio();return;}
      // ended: تشغيل مكتمل واحد يُحسب فقط
      verseIndex++;
      if(verseIndex>=groups[groupIndex].length){verseIndex=0;cycle++;const e=completePlayback(eventRef.current!);eventRef.current=e;
        if(!commit(r=>({...r,repetitionEvents:upsert(r.repetitionEvents,e)}))){stopAudio(false);return;}setCompleted(cumGroups?groupIndex+1:cycle);
        if(cycle>=targetCycles){groupIndex++;cycle=0;if(groupIndex>=groups.length||!auto){setAudioStatus(isEnRef.current?'Selected repetitions completed.':'اكتمل التكرار المحدد.');stopAudio(false);return;}if(!createEvent()){stopAudio(false);return;}}
      }
      cursor.current={group:groupIndex,verse:verseIndex,cycle};
      pendingNext.current=()=>{pendingNext.current=null;void next();};
      if(!pausedRef.current)timer.current=setTimeout(()=>pendingNext.current?.(),pause*1000);
    };
    void next();
  };
  useEffect(()=>{
    if(playerState.currentTrack?.meta?.owner!==SESSION_AUDIO_OWNER)return;
    if(playerState.status==='paused'){pausedRef.current=true;setPaused(true);}
    if(playerState.status==='playing'){pausedRef.current=false;setPaused(false);}
  },[playerState.status,playerState.currentTrack]);
  const togglePause=async()=>{
    try {if(pausedRef.current){pausedRef.current=false;setPaused(false);await sessionAudio.resume();pendingNext.current?.();}
    else {pausedRef.current=true;setPaused(true);if(timer.current){clearTimeout(timer.current);timer.current=null;}await sessionAudio.pause();}}catch{stopAudio();setAudioStatus(isEnRef.current?'Could not pause or resume audio. Restart playback; incomplete repeats are not counted.':'تعذر إيقاف أو استكمال الصوت. أعد التشغيل؛ لم يُحسب تكرار غير مكتمل.');}
  };
  const navigateAyah=(delta:number)=>{const next=Math.max(session.range.ayahStart,Math.min(session.range.ayahEnd,selectedAyah+delta));stopAudio();setSelectedAyah(next);setScope('verse');setCompleted(0);cursor.current={group:0,verse:0,cycle:0};eventRef.current=null;setAudioStatus(isEn?`Selected ayah ${toLatinDigits(next)}. Tap Play; navigating does not count as a repetition.`:`الآية المحددة ${toLatinDigits(next)}. اضغط تشغيل؛ الانتقال لا يحسب تكرارًا.`);};
  const nextStage=()=>{
    stopAudio();setSelectedAyah(session.range.ayahStart);recorder.current?.discard('stage_change');
    const next=advanceStage(session);if(commit(r=>({...r,sessions:upsert(r.sessions,next)}))){sessionRef.current=next;if(next.stage==='connect'){setScope('cumulative');setChain(Math.max(0,chains.length-1));}if(next.stage==='recite'){const recallMode=hide.mode==='B'||hide.mode==='D'?'E':hide.mode;const a=createRecallAttempt({sessionId:session.id,range:session.range,hideMode:recallMode,newId:uid});if(commit(r=>({...r,recallAttempts:[...r.recallAttempts,a]})))setAttemptId(a.id);setHide(initialHide(recallMode,ayahs));}}
  };
  const finishRecall=()=>{
    stopAudio();const id=ensureAttempt();if(!id)return;
    if(commit(r=>({...r,recallAttempts:r.recallAttempts.map(a=>a.id===id?{...a,completedAt:new Date().toISOString()}:a),sessions:upsert(r.sessions,advanceStage(session))}))){sessionRef.current=advanceStage(session);setRecallDone(true);recorder.current?.stop();}
  };
  const assess=(label:AssessmentLabel)=>{
    if(!attemptId)return;
    let resultMessage='';
    const ok=commit(r=>{const result=applyAssessment(r,{passageId:session.passageId,attemptId,label,newId:uid});const closed=advanceStage(session);
      resultMessage=isEn
        ?`Session completed · Rating: ${assessmentLabel(label,true)}. Status: ${masteryStateLabel(result.outcome.projection.state,true)}. Next revision: ${result.outcome.schedule.dueDate}.${result.outcome.sameDayRetry?' Same-day retries do not add retention evidence.':''}`
        :`أتممت الجلسة · تقييمك: ${ASSESSMENT_LABELS.find(x=>x.value===label)?.label}. الحالة: ${MASTERY_STATES.find(x=>x.value===result.outcome.projection.state)?.label}. المراجعة: ${result.outcome.schedule.dueDate}. ${result.outcome.sameDayRetry?'محاولة اليوم نفسها لا تزيد دليل الاحتفاظ.':''}`;
      return {...result.root,sessions:upsert(result.root.sessions,closed)};});
    if(ok){stopAudio();recorder.current?.dispose();onClose(resultMessage);}
  };
  const saveLocalRecording=async()=>{
    const saved=recorder.current?.recordingForSave(uid,session.passageId,session.id);if(!saved)return;
    try {
      await saveRecording(saved.blob,saved.meta);
      if(commit(r=>({...r,recordings:[...r.recordings,saved.meta],recallAttempts:r.recallAttempts.map(a=>a.id===attemptId?{...a,recordingId:saved.meta.id}:a)}))){recorder.current?.discard('saved');notify(isEn?'Recording saved privately on this device under My Local Recordings.':'حُفظ التسجيل على هذا الجهاز فقط في تسجيلاتي الخاصة.');}
      else await deleteRecording(saved.meta.id);
    } catch {notify(isEn?'Could not save recording on device. No audio was uploaded.':'تعذر حفظ التسجيل على الجهاز. لم يُرفع أي صوت.');}
  };
  const masking=session.stage==='memorize'||session.stage==='recite';
  const playButtons=<span className="qm-chips">{playing&&<button onClick={()=>void togglePause()}>{paused?(isEn?'Resume Here':'استكمال من نفس الموضع'):(isEn?'Pause':'إيقاف مؤقت')}</button>}{playing?<button onClick={()=>{stopAudio();setAudioStatus(isEn?'Playback stopped. Incomplete playback is logged as interrupted.':'توقف التشغيل. التشغيل غير المكتمل مسجل كمقطوع.');}}>{isEn?'Stop':'إيقاف'}</button>:<button className="qm-primary" disabled={recorderSnapshot.status==='requesting'} onClick={()=>{if(session.stage==='recite'){reveal();recorder.current?.stop();}document.querySelectorAll<HTMLAudioElement>('audio').forEach(a=>a.pause());void play();}}>{isEn?'Play Repetition':'تشغيل التكرار'}</button>}</span>;
  const audioControls=['listen','memorize','connect','recite'].includes(session.stage)&&<div className="qm-card"><h3>{isEn?'Audio Repetition':'التكرار الصوتي'}</h3>{session.stage==='recite'&&<p className="qm-notice">{isEn?'Playing the reciter for comparison counts as assistance on this attempt, not independent recall evidence.':'تشغيل القارئ للمقارنة مساعدة في هذه المحاولة، وليس دليل استرجاع مستقلًا.'}</p>}{playButtons}<details className="qm-audio-settings" open={session.stage==='listen'||session.stage==='connect'?true:undefined}><summary>{isEn?'Reciter & Repetition Settings (Optional)':'إعدادات القارئ والتكرار (اختياري)'}</summary><div className="qm-fields"><label>{isEn?'Reciter':'القارئ'}<select aria-label={isEn?'Reciter':'القارئ'} value={reciter} onChange={e=>{const wasPlaying=playing;stopAudio();selectedReciter.current=Number(e.target.value);setReciter(selectedReciter.current);setAudioStatus(isEn?'Reciter changed while keeping your ayah and completed repetitions.':'تم تغيير القارئ مع حفظ الآية والتكرارات المكتملة.');if(wasPlaying)void play(true);}}>{SESSION_RECITERS.map(r=><option key={r.id} value={r.id}>{r.name}</option>)}</select></label><label>{isEn?'Playback Speed':'سرعة التشغيل'}<select aria-label={isEn?'Playback Speed':'سرعة التشغيل'} disabled={!sessionAudio.supportsPlaybackRate()} value={speed} onChange={e=>{const rate=Number(e.target.value);if(sessionAudio.setPlaybackRate(rate))setSpeed(rate);}}>{[.5,.75,1,1.25,1.5,2].map(rate=><option key={rate} value={rate}>{rate}×</option>)}</select>{!sessionAudio.supportsPlaybackRate()&&<small>{isEn?'Playback speed is not supported on this Android player; using 1× speed.':'تغيير السرعة غير مدعوم في مشغل أندرويد الحالي؛ السرعة الأصلية 1×.'}</small>}</label>{session.stage!=='connect'&&<label>{isEn?'Scope':'النطاق'}<select disabled={playing} value={effectiveScope} onChange={e=>setScope(e.target.value as RepetitionScope)}><option value="verse">{isEn?'Each Ayah':'كل آية'}</option><option value="group">{isEn?'Pair of Ayahs':'مجموعة آيتين'}</option><option value="passage">{isEn?'Entire Passage':'المقطع كاملًا'}</option></select></label>}<label>{isEn?'Repetitions':'مرات التكرار'}<input disabled={playing} type="number" min="1" max="100" value={repeat} onChange={e=>setRepeat(Math.max(1,Math.min(100,Math.round(Number(e.target.value))||1)))}/></label><label>{isEn?'Pause Between Ayahs (sec)':'وقفة بين الآيات (ثوانٍ)'}<input disabled={playing} type="number" min="0" max="30" value={pause} onChange={e=>setPause(Math.max(0,Math.min(30,Number(e.target.value)||0)))}/></label></div><div className="qm-chips">{REPETITION_PRESETS.map(n=><button disabled={playing} aria-pressed={repeat===n} key={n} onClick={()=>setRepeat(n)}>{toLatinDigits(n)}</button>)}</div><label className="qm-check"><input type="checkbox" checked={auto} disabled={playing} onChange={e=>setAuto(e.target.checked)}/>{isEn?'Auto-advance to next group':'انتقال تلقائي للمجموعة التالية'}</label></details><p role="status">{audioStatus}</p><p className="qm-muted">{isEn?`Completed in current scope: ${toLatinDigits(completed)}. Interrupted playback is not counted. Audio requires internet unless cached by your browser.`:`المكتمل في النطاق الحالي: ${toLatinDigits(completed)}. لا يُحسب التشغيل المقطوع. الصوت يحتاج اتصالًا ما لم يوفّره مخزن المتصفح.`}</p>{session.stage!=='connect'&&<div className="qm-chips"><button disabled={selectedAyah<=session.range.ayahStart} onClick={()=>navigateAyah(-1)}>{isEn?'Previous Ayah':'الآية السابقة'}</button><span>{isEn?`Selected Ayah: ${toLatinDigits(selectedAyah)}`:`الآية المحددة: ${toArabicNumber(selectedAyah)}`}</span><button disabled={selectedAyah>=session.range.ayahEnd} onClick={()=>navigateAyah(1)}>{isEn?'Next Ayah':'الآية التالية'}</button></div>}</div>;
  const displayedRange=session.stage==='connect'?connected:session.range;
  const displayedVerses=session.stage==='connect'?selectRange(asset,connected):verses;
  const basmala=basmalaText(asset);
  const pageNums=[...new Set(displayedVerses.map(v=>v.p))];
  const activePage=pageNums[Math.min(pageIdx,Math.max(0,pageNums.length-1))];
  const rangeKeys=new Set(displayedVerses.map(v=>`${v.s}:${v.a}`));
  const pageVerses=activePage==null?displayedVerses:asset.verses.filter(v=>v.p===activePage);
  useEffect(()=>{let live=true;void loadPageLines().then(d=>{if(live)setLineData(d);});return()=>{live=false;};},[]);
  const pageLines=useMemo(()=>activePage==null||!lineData?null:buildPageLines(asset,lineData[String(activePage)]),[asset,lineData,activePage]);
  useLayoutEffect(()=>{const box=linesRef.current;if(!box)return;const fit=()=>{const host=box.parentElement;if(!host)return;let fs=24;box.style.fontSize=`${fs}px`;const over=()=>box.scrollWidth>host.clientWidth+1;while(over()&&fs>15){fs-=0.5;box.style.fontSize=`${fs}px`;}};fit();const ro=typeof ResizeObserver!=='undefined'?new ResizeObserver(fit):null;ro?.observe(box);void document.fonts?.ready.then(fit);return()=>ro?.disconnect();},[pageLines,activePage]);
  useEffect(()=>{if(session.stage==='assess')return;const t=setTimeout(()=>{panelRef.current?.querySelector<HTMLElement>('.qm-verse-inline:not(.qm-verse-context)')?.scrollIntoView({block:'center',behavior:'auto'});},120);return()=>clearTimeout(t);},[activePage,session.stage==='assess']);
  const guidanceText=isEn
    ?({listen:'All ayahs are visible. Set your repetitions, then listen carefully.',understand:'Read the ayahs and open Tafsir & Meaning whenever helpful.',memorize:'Read and repeat the ayahs, then hide them to test your memory.',connect:'Each ayah is linked cumulatively with the ayahs before it from the start of the passage.',recite:'Recite from memory. Ayahs are hidden; revealing text is logged as assistance. Recording is optional.',assess:'Choose the rating that best reflects your recall; this is a self-assessment, not automated grading.'})[session.stage]
    :({listen:'الآيات أمامك كاملة. اضبط التكرار ثم استمع.',understand:'اقرأ الآيات وافتح فهم الآية عند الحاجة.',memorize:'اقرأ الآيات وكررها، ثم أخفها وجرب استرجاعها.',connect:'تُربط كل آية بما قبلها من أول المقطع.',recite:'سمّع من ذاكرتك. الآيات مخفية، والإظهار يُسجَّل مساعدة. التسجيل اختياري.',assess:'اختر الوصف الأقرب لاسترجاعك؛ تقييمك ذاتي وليس تصحيحًا آليًا.'})[session.stage];
  const nextStageKey=session.stages[session.stages.indexOf(session.stage)+1];
  return <section ref={panelRef} className="qm-workspace" dir={isEn?'ltr':'rtl'} aria-label={isEn?'Hifz & Mastery Session':'جلسة الحفظ والإتقان'}>
    <header className="qm-heading"><button onClick={()=>{stopAudio();recorder.current?.discard('exit');const interrupted=interruptSession(session);if(commit(r=>({...r,sessions:upsert(r.sessions,interrupted)}))){sessionRef.current=interrupted;onClose(isEn?'Session stage saved. You can resume later.':'حُفظت مرحلة الجلسة. يمكنك استئنافها لاحقًا.');}}}>{isEn?'Back & Save Progress':'رجوع وحفظ الموضع'}</button><span className="qm-kicker">{session.purpose==='new'?(isEn?'New Hifz':'حفظ جديد'):(isEn?'Revision':'مراجعة')} · {localizedRefLabel(asset,session.range.surah,session.range.ayahStart,session.range.ayahEnd,isEn)}</span><h2 tabIndex={-1}>{session.stage==='recite'?(isEn?'Recite from Memory':'سمّع من ذاكرتك'):stageLabel(session.stage,isEn)}</h2><div className="qm-journey-steps"><ol className="qm-steps" aria-label={isEn?'Session stages':'مراحل الجلسة'}>{session.stages.map((stage,i)=><li key={stage} aria-current={stage===session.stage?'step':undefined}><span>{toLatinDigits(i+1)}</span>{stageLabel(stage,isEn)}</li>)}</ol></div></header>
    <p className="qm-notice qm-guidance" role="status"><strong>{isEn?`Step ${toLatinDigits(session.stages.indexOf(session.stage)+1)} of ${toLatinDigits(session.stages.length)}`:`الخطوة ${toLatinDigits(session.stages.indexOf(session.stage)+1)} من ${toLatinDigits(session.stages.length)}`}</strong><br/>{guidanceText}</p>
    {session.stage==='listen'&&<div className="qm-listen-quick"><span>{isEn?'Listen to passage:':'استمع للمقطع:'}</span>{playButtons}</div>}
    {storageError&&<p role="alert" className="qm-error">{storageError}</p>}
    {session.stage!=='assess'&&<div className="qm-verses"><article className="qm-card qm-mushaf-card">{activePage!=null&&<div className="qm-page-bar"><span>{isEn?`Mushaf Page ${toLatinDigits(activePage)}`:`صفحة ${toArabicNumber(activePage)} من المصحف`}</span>{pageNums.length>1&&<span className="qm-page-nav"><button aria-label={isEn?'Previous Page':'الصفحة السابقة'} disabled={pageIdx<=0} onClick={()=>setPageIdx(i=>Math.max(0,i-1))}>‹</button><button aria-label={isEn?'Next Page':'الصفحة التالية'} disabled={pageIdx>=pageNums.length-1} onClick={()=>setPageIdx(i=>Math.min(pageNums.length-1,i+1))}>›</button></span>}</div>}{playingAyah!==null&&<div className="qm-current-verse qm-playing-banner" aria-current="true"><span>{isEn?`Current Ayah: ${localizedRefLabel(asset,session.range.surah,playingAyah,undefined,true)}`:`الآية الحالية: ${referenceLabel(asset,session.range.surah,playingAyah)}`}</span></div>}{!pageLines&&showsBasmala(displayedRange.surah)&&displayedRange.ayahStart===1&&basmala&&<p className="qm-basmala" dir="rtl" lang="ar" data-no-translate="true">{basmala}</p>}{pageLines?<div className="qm-lines-scroll" dir="rtl" lang="ar" data-no-translate="true"><div className="qm-lines" dir="rtl" lang="ar" data-no-translate="true" ref={linesRef}>{pageLines.map((line,li)=>{const f=line[0];const lastW=line[line.length-1];const surahEnd=lastW.last&&lastW.a===(surahInfo(asset,lastW.s)?.ayahs??-1);const head=f.a===1&&f.w===0;return <div key={li} className="qm-line-wrap">{head&&<div className="qm-surah-head" dir="rtl" lang="ar" data-no-translate="true"><span className="mf-surah-band-inner">سُورَةُ {surahInfo(asset,f.s)?.name??''}</span></div>}{head&&showsBasmala(f.s)&&basmala&&<div className="qm-basmala-line" dir="rtl" lang="ar" data-no-translate="true">{basmala}</div>}<div className={`qm-line${surahEnd||activePage===1?' qm-line-center':''}`}>{line.map(word=>{const inRange=rangeKeys.has(`${word.s}:${word.a}`);const hidden=inRange&&masking&&isHidden(hide,word.a);const playingThis=playingAyah===word.a&&inRange;const selected=selectedAyah===word.a&&playingAyah===null&&inRange;return <span key={`${word.a}:${word.w}`} className={`qm-w${inRange?'':' qm-verse-context'}${hidden?' is-hidden':''}${playingThis?' qm-verse-playing':''}${selected?' qm-verse-selected':''}`} data-surah={word.s} data-ayah={word.a} onClick={inRange?()=>{setSelectedAyah(word.a);if(masking){if(isHidden(hide,word.a))reveal(word.a);else setHide(hideVerse(hide,word.a));}else if(session.stage==='understand'){openUnderstanding(word.a);}}:undefined}><span className="qm-w-text">{word.text}</span>{word.last&&<span className="quran-verse-marker">{word.marker}</span>}</span>;})}</div></div>;})}</div></div>:<p className="qm-mushaf-flow" dir="rtl" lang="ar" data-no-translate="true">{pageVerses.map(v=>{const inRange=rangeKeys.has(`${v.s}:${v.a}`);if(!inRange)return <span key={`${v.s}:${v.a}`} className="qm-verse-inline qm-verse-context" data-surah={v.s} data-ayah={v.a} aria-label={isEn?'Surrounding ayah on the same page':'آية من نفس الصفحة خارج مقطعك'}>{verseBody(v.t)}<span className="quran-verse-marker">{verseMarker(v.t)||`۝${toArabicNumber(v.a)}`}</span>{' '}</span>;const hidden=masking&&isHidden(hide,v.a);const isPlayingThis=playingAyah===v.a;const isSelected=selectedAyah===v.a&&playingAyah===null;return <span key={`${v.s}:${v.a}`} className={`qm-verse-inline${isPlayingThis?' qm-verse-playing':''}${isSelected?' qm-verse-selected':''}${hidden?' is-hidden':''}`} data-surah={v.s} data-ayah={v.a} onClick={()=>{setSelectedAyah(v.a);if(masking){if(isHidden(hide,v.a))reveal(v.a);else setHide(hideVerse(hide,v.a));}else if(session.stage==='understand'){openUnderstanding(v.a);}}}>{hidden?<span className="quran-verse-hidden qm-hidden-slot" aria-label={isEn?'Hidden ayah for recall':'آية مخفية للاختبار'} style={{width:`${Math.min(14,Math.max(2.5,verseBody(v.t).length*0.3)).toFixed(1)}em`}}>{'\u00A0'}</span>:verseBody(v.t)}<span className="quran-verse-marker" aria-label={isEn?`Ayah ${v.a}`:`رقم الآية ${v.a}`}>{verseMarker(v.t)||`۝${toArabicNumber(v.a)}`}</span>{' '}</span>;})}</p>}{(session.stage==='understand'||masking)?<div className="qm-verse-controls">{displayedVerses.map(v=><div key={`${v.s}:${v.a}`} className="qm-verse-actions"><small>{localizedRefLabel(asset,v.s,v.a,undefined,isEn)}</small>{session.stage==='understand'&&<button onClick={()=>openUnderstanding(v.a)}>{isEn?`Tafsir Ayah ${toLatinDigits(v.a)}`:`فهم الآية ${toArabicNumber(v.a)}`}</button>}{masking&&<><button aria-label={isEn?`${isHidden(hide,v.a)?'Show ayah':'Hide ayah'} ${v.a}`:`${isHidden(hide,v.a)?'إظهار الآية':'إخفاء الآية'} ${v.a}`} title={isEn?hideModeLabel(hide.mode,true):hiddenAriaLabel(hide.mode)} onClick={()=>{if(isHidden(hide,v.a)){reveal(v.a);}else setHide(hideVerse(hide,v.a));}}>{isHidden(hide,v.a)?(isEn?'Show Ayah':'إظهار الآية'):(isEn?'Hide Ayah':'إخفاء الآية')}</button><button aria-pressed={attempt?.difficultVerses.includes(`${v.s}:${v.a}`)??false} onClick={()=>{const id=ensureAttempt();if(id)commit(r=>({...r,recallAttempts:r.recallAttempts.map(a=>a.id===id?{...a,difficultVerses:a.difficultVerses.includes(`${v.s}:${v.a}`)?a.difficultVerses.filter(x=>x!==`${v.s}:${v.a}`):[...a.difficultVerses,`${v.s}:${v.a}`]}:a)}));}}>{isEn?'Challenging Ayah':'آية صعبة'}</button></>}</div>)}</div>:<div className="qm-verse-actions qm-passage-summary"><small>{localizedRefLabel(asset,displayedRange.surah,displayedRange.ayahStart,displayedRange.ayahEnd,isEn)} · {toLatinDigits(displayedVerses.length)} {isEn?(displayedVerses.length===1?'ayah':'ayahs'):(displayedVerses.length===1?'آية':'آيات')}</small></div>}</article></div>}
    
    {session.stage==='connect'&&<div className="qm-card"><h3>{isEn?'Progressive Cumulative Linking':'الربط التراكمي التدريجي'}</h3><p>{isEn?`Each new ayah is linked with all preceding ayahs from the start of the passage: ${formatCumulativePreview(ayahs,repeat,toLatinDigits)}.`:`تُربط الآية الجديدة بما قبلها من أول المقطع: ${formatCumulativePreview(ayahs,repeat,toArabicNumber)}. `}</p><div className="qm-chips">{chains.map((c,i)=><button key={i} aria-pressed={!connectPrevious&&chain===i} onClick={()=>{stopAudio();setChain(i);setConnectPrevious(false);}}>{toLatinDigits(c.ayahStart)}{c.ayahEnd!==c.ayahStart?`–${isEn?toLatinDigits(c.ayahEnd):toArabicNumber(c.ayahEnd)}`:''}</button>)}</div>{previous&&<button aria-pressed={connectPrevious} onClick={()=>{stopAudio();setConnectPrevious(v=>!v);}}>{isEn?`Link with previous passage: ${localizedRefLabel(asset,previous.range.surah,previous.range.ayahStart,session.range.ayahEnd,true)}`:`اربط بالمقطع السابق: ${referenceLabel(asset,previous.range.surah,previous.range.ayahStart,session.range.ayahEnd)}`}</button>}</div>}
    {masking&&<div className="qm-card"><h3>{isEn?'Hide & Recall':'الإخفاء والاسترجاع'}</h3><div className="qm-chips">{HIDE_MODES.map(m=><button key={m.value} aria-pressed={hide.mode===m.value} onClick={()=>changeMode(m.value)}>{hideModeLabel(m.value,isEn)}</button>)}<button disabled>{isEn?'Word Masking · Coming Soon':'إخفاء كلمات · قيد التحقق'}</button></div><p className="qm-muted">{hideModeHint(hide.mode,isEn)}</p><button className="qm-primary" onClick={()=>reveal()}>{isEn?'Show All Now':'إظهار الكل فورًا'}</button>{hide.mode==='D'&&<button onClick={()=>{const next=ayahs.find(a=>!isHidden(hide,a));if(next!=null)setHide(hideVerse(hide,next));}}>{isEn?'Hide Next Ayah':'أخفي الآية التالية'}</button>}<p role="status" className="qm-muted">{isEn?`Hidden: ${ayahs.filter(a=>isHidden(hide,a)).map(toLatinDigits).join(', ')||'No hidden ayahs'}`:`المخفي: ${ayahs.filter(a=>isHidden(hide,a)).map(toArabicNumber).join('، ')||'لا توجد آيات مخفية'}`}</p></div>}
    {session.stage==='memorize'&&<div className="qm-card qm-tally"><h3>{isEn?'Repetition Counter':'عدّاد التكرار'}</h3><p className="qm-muted">{isEn?'Tap + each time you repeat the passage. Aim for 15 repetitions — consistency builds lasting Hifz.':'اضغط + بعد كل مرة تكرر فيها المقطع. الهدف 15 مرة، والتكرار سر الحفظ المتقن.'}</p><div className="qm-tally-row"><button aria-label={isEn?'Increment count':'زيادة العدد'} className="qm-primary" onClick={()=>setTally(n=>Math.min(99,n+1))}>+</button><strong aria-live="polite">{toLatinDigits(tally)} / {toLatinDigits(15)}</strong><button aria-label={isEn?'Reset count':'تصفير العدد'} disabled={tally===0} onClick={()=>setTally(0)}>{isEn?'Reset':'تصفير'}</button></div><div className="qm-tally-bar" role="progressbar" aria-valuemin={0} aria-valuemax={15} aria-valuenow={Math.min(tally,15)}><span style={{width:`${Math.min(100,Math.round(tally/15*100))}%`}}/></div></div>}
    {audioControls}
    {session.stage==='recite'&&<div className="qm-card"><h3>{isEn?'Recite from Memory':'سمّع من الذاكرة'}</h3>{!recorder.current?<p>{isEn?'Microphone is not supported here. You can still recite without recording.':'الميكروفون غير مدعوم هنا. يمكنك التسميع دون تسجيل.'}</p>:<><p role="status">{recorderSnapshot.status==='denied'?(isEn?'Microphone permission was not granted. Continue without recording or try again.':'لم يُمنح إذن الميكروفون. تابع دون تسجيل أو أعد المحاولة.'):recorderSnapshot.status==='recording'?(isEn?'Recording locally…':'جارٍ التسجيل محليًا…'):recorderSnapshot.status==='requesting'?(isEn?'Waiting for microphone permission…':'بانتظار إذن الميكروفون…'):recorderSnapshot.status==='unsupported'?(isEn?'Could not start the microphone or recorder. Continue without recording or try again.':'تعذر تشغيل الميكروفون أو جهاز التسجيل. تابع دون تسجيل أو أعد المحاولة.'):(isEn?'Recording is optional':'التسجيل اختياري')}</p><div className="qm-chips">{recorderSnapshot.status==='recording'?<button onClick={()=>recorder.current?.stop()}>{isEn?'Stop Recording':'إيقاف التسجيل'}</button>:<button disabled={recorderSnapshot.status==='requesting'} onClick={()=>{const instance=recorder.current;if(!instance)return;stopAudio();const pending=instance.start();setRecorderSnapshot(instance.snapshot());void pending.then(()=>{if(mounted.current)setRecorderSnapshot(instance.snapshot());});}}>{isEn?'Start Local Recording':'ابدأ التسجيل بإذني'}</button>}{recorderSnapshot.url&&<><p className="qm-muted qm-listenback">{isEn?'Listen back and compare against the ayahs. You can reveal the ayahs now to check.':'استمع إلى تسجيلك وقارنه بالآيات. يمكنك إظهار الآيات الآن للمقارنة.'}</p><audio controls onPlay={()=>stopAudio()} src={recorderSnapshot.url} aria-label={isEn?'Temporary recitation recording':'تسجيل التسميع المؤقت'}/><button onClick={()=>void saveLocalRecording()}>{isEn?'Save on Device':'حفظ على الجهاز'}</button><button onClick={()=>recorder.current?.discard('user')}>{isEn?'Delete Recording':'حذف التسجيل'}</button></>}</div></>}</div>}
    {session.stage==='assess'&&<div className="qm-card"><h3>{isEn?'How was your recall?':'كيف كان استرجاعك؟'}</h3>{attempt?.helpEvents.length? <p className="qm-notice">{isEn?'Text reveal was used during this attempt, so it will not count as independent mastery evidence.':'استُخدم الإظهار في هذه المحاولة. لن تبني دليل إتقان مستقلًا.'}</p>:null}<div className="qm-ratings">{ASSESSMENT_LABELS.map(a=><button key={a.value} disabled={!attempt?.completedAt&&!recallDone} onClick={()=>assess(a.value)}>{assessmentLabel(a.value,isEn)}</button>)}</div></div>}
    {showUnderstanding&&<UnderstandingSheet surah={session.range.surah} surahName={surahDisplayName(asset,session.range.surah,isEn)} ayahStart={understandingAyah} ayahEnd={session.range.ayahEnd} verseText={(s,a)=>asset.verses.find(v=>v.s===s&&v.a===a)?.t??null} onClose={()=>setShowUnderstanding(false)}/>}
    {session.stage!=='assess'&&<footer className="qm-footer"><button onClick={()=>openUnderstanding()}>{isEn?'Tafsir & Meaning':'فهم الآيات'}</button>{session.stage==='recite'?<button className="qm-primary" onClick={finishRecall}>{isEn?'Finished Reciting — Proceed to Assessment':'أنهيت محاولة الاسترجاع، انتقل للتقييم'}</button>:<button className="qm-primary" onClick={nextStage}>{isEn?`Next: ${nextStageKey==='recite'?'Recite':stageLabel(nextStageKey,true)}`:`التالي: ${nextStageKey==='recite'?'سمّع':STAGE_LABELS[nextStageKey]}`}</button>}<small>{isEn?'Your progress is saved locally on your device':'موضعك محفوظ على جهازك فقط'}</small></footer>}
  </section>;
}
