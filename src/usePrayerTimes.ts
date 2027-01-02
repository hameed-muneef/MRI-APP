import {useEffect, useState} from 'react';
import {prayerLocationKey, type PrayerLocation} from './prayer-location';

export function prayerDate(now = new Date()) {
  return `${String(now.getDate()).padStart(2,'0')}-${String(now.getMonth()+1).padStart(2,'0')}-${now.getFullYear()}`;
}

export function parsePrayerTimes(data: unknown): Record<string,string> {
  const names = {Fajr:'الفجر',Sunrise:'الشروق',Dhuhr:'الظهر',Asr:'العصر',Maghrib:'المغرب',Isha:'العشاء'};
  const timings = data as Record<string,unknown> | undefined;
  return Object.fromEntries(Object.entries(names).map(([key,name])=>{
    const value = timings?.[key];
    if(typeof value !== 'string' || !/^([01]\d|2[0-3]):[0-5]\d$/.test(value)) throw new Error('Invalid prayer times');
    return [name,value];
  }));
}

const CACHE_KEY='rabbani-prayer-times-v1';
type PrayerTimesCache={date:string;zone:string;times:Record<string,string>};
function loadPrayerTimesCache(context:{date:string;zone:string}):PrayerTimesCache|null{
  try{
    const raw=localStorage.getItem(CACHE_KEY);
    if(!raw)return null;
    const entry=JSON.parse(raw) as PrayerTimesCache;
    if(!entry||entry.date!==context.date||entry.zone!==context.zone||!entry.times||typeof entry.times!=='object')return null;
    return entry;
  }catch{return null}
}

// Prayer times are calculated on the device with the `adhan` library. No
// coordinates or device location are sent to any server.
export default function usePrayerTimes(enabled: boolean, saved?: PrayerLocation) {
  const [context,setContext] = useState(()=>({date:prayerDate(),zone:Intl.DateTimeFormat().resolvedOptions().timeZone}));
  const [attempt,setAttempt] = useState(0);
  const [prayers,setPrayers] = useState<Record<string,string>>({});
  const [status,setStatus] = useState('');
  const [loading,setLoading] = useState(false);
  const [centralCoords,setCentralCoords] = useState<{latitude:number;longitude:number}|null>(null);

  useEffect(()=>{
    let active=true;
    let unsub:(()=>void)|undefined;
    void import('./lib/location-store').then(({getCentralLocationState,subscribeCentralLocation})=>{
      if(!active) return;
      const sync=(coords:{latitude:number;longitude:number}|null)=>{
        setCentralCoords(prev=>{
          if(!coords) return prev ? null : prev;
          if(prev && prev.latitude===coords.latitude && prev.longitude===coords.longitude) return prev;
          return {latitude:coords.latitude,longitude:coords.longitude};
        });
      };
      sync(getCentralLocationState().coords);
      unsub=subscribeCentralLocation(next=>sync(next.coords));
    }).catch(()=>{/* ignore */});
    return ()=>{active=false;unsub?.()};
  },[]);

  useEffect(()=>{
    const check = ()=>setContext(old=>{
      const date=prayerDate(), zone=Intl.DateTimeFormat().resolvedOptions().timeZone;
      return old.date===date && old.zone===zone ? old : {date,zone};
    });
    const timer=window.setInterval(check,30000);
    window.addEventListener('focus',check);
    const onVis=()=>{if(document.visibilityState==='visible')check()};
    document.addEventListener('visibilitychange',onVis);
    return ()=>{clearInterval(timer);window.removeEventListener('focus',check);document.removeEventListener('visibilitychange',onVis)};
  },[]);
  const savedKey=saved?prayerLocationKey(saved):'';
  const savedLabelKey=saved?`${saved.name}|${saved.country}`:'';
  const centralKey=centralCoords?`coords:${centralCoords.latitude.toFixed(3)},${centralCoords.longitude.toFixed(3)},${context.zone}`:'';
  useEffect(()=>{
    if(!enabled) return;
    let active=true;
    const fail=(message:string)=>{if(active){setStatus(message);setLoading(false)}};
    const store=(times:Record<string,string>,targetCacheZone:string,label:string)=>{
      if(!active)return;
      setPrayers(times);
      try{localStorage.setItem(CACHE_KEY,JSON.stringify({date:context.date,zone:targetCacheZone,times}))}catch{}
      setStatus(label);
      setLoading(false);
    };
    const computeLocally=async(loc:PrayerLocation,targetCacheZone:string,label:string):Promise<boolean>=>{
      try{
        const {computeDayPrayerStrings,defaultMethodForCoordinates,mapAlAdhanMadhab,mapAlAdhanMethod}=await import('./lib/prayer-schedule');
        const method=loc.method===undefined?defaultMethodForCoordinates(loc.latitude,loc.longitude):mapAlAdhanMethod(loc.method);
        const times=computeDayPrayerStrings(
          // القاعدة المختارة تُمرَّر كما هي، وإلا اختلف المعروض عن المسلَّح في خطوط العرض العالية.
          {latitude:loc.latitude,longitude:loc.longitude,highLatitude:loc.highLatitude},
          new Date(),
          method,
          mapAlAdhanMadhab(loc.school),
          loc.timezone,
        );
        if(Object.keys(times).length>=5){
          store(times,targetCacheZone,label);
          return true;
        }
      }catch{/* fall through to the message below */}
      return false;
    };
    void (async()=>{
      const {resolveOfflinePlace}=await import('./lib/place-resolution');
      if(!active) return;
      const resolvedCentral=centralCoords?resolveOfflinePlace(centralCoords.latitude,centralCoords.longitude):undefined;
      const centralZone=resolvedCentral?.timezone??context.zone;
      const centralCacheZone=centralCoords?`coords:${centralCoords.latitude.toFixed(3)},${centralCoords.longitude.toFixed(3)},${centralZone}`:'';
      const cacheZone=saved?savedKey:(centralCacheZone||context.zone);
      if(!attempt){
        const cached=loadPrayerTimesCache({date:context.date,zone:cacheZone});
        if(cached){
          setPrayers(cached.times);
          setStatus(saved?`مواقيت ${saved.name} محفوظة محليًا · ${context.date}`:`مواقيت اليوم محفوظة محليًا · ${context.date} · التوقيت: ${centralZone}`);
          setLoading(false);
          return;
        }
      }
      setLoading(true);
      if(saved){
        const label=`مواقيت ${saved.name}${saved.country?`، ${saved.country}`:''} · ${context.date} · محسوبة على جهازك`;
        const ok=await computeLocally(saved,savedKey,label);
        if(!ok) fail('تعذر حساب المواقيت لهذا الموقع. اختر مدينة أخرى أو أدخل المواقيت يدويًا.');
      } else if(centralCoords && !attempt){
        // نملك إحداثيات صالحة بالفعل من المخزن المركزي: نحسب المواقيت فورًا على الجهاز
        // دون انتظار مستشعر GPS الذي قد يتأخر داخل المباني، وبالمنطقة الزمنية المحلولة محليًا.
        const loc=resolvedCentral??{name:'موقعي',country:'',latitude:centralCoords.latitude,longitude:centralCoords.longitude,timezone:context.zone};
        const label=`مواقيت اليوم حسب موقعك · ${context.date} · التوقيت: ${loc.timezone} · محسوبة على جهازك`;
        const ok=await computeLocally(loc,centralCacheZone||context.zone,label);
        if(!ok&&active) fail('تعذر حساب المواقيت. ابحث عن مدينتك أدناه أو أدخل المواقيت يدويًا.');
      } else {
        setStatus('جارٍ تحديد موقعك من الجهاز…');
        const advice='ابحث عن مدينتك أدناه أو أدخل المواقيت يدويًا.';
        // المخزن المركزي: طلب واحد مشترك مع القبلة والمساجد وبقية الأجزاء،
        // ويستخدم الموقع اليدوي المشترك إن اختاره المستخدم.
        const {ensureCentralLocation,getCentralLocationState}=await import('./lib/location-store');
        const res=await ensureCentralLocation({timeout:10000});
        if(!active) return;
        const coords=res.ok?res.coords:getCentralLocationState().coords;
        if(!coords){ fail(`${res.ok?'':res.message} ${advice}`.trim()); return; }
        const loc=resolveOfflinePlace(coords.latitude,coords.longitude)??{name:'موقعي',country:'',latitude:coords.latitude,longitude:coords.longitude,timezone:context.zone};
        const targetZone=`coords:${coords.latitude.toFixed(3)},${coords.longitude.toFixed(3)},${loc.timezone}`;
        const label=`مواقيت اليوم حسب موقعك · ${context.date} · التوقيت: ${loc.timezone} · محسوبة على جهازك`;
        const ok=await computeLocally(loc,targetZone,label);
        if(!ok&&active) fail(`تعذر حساب المواقيت. ${advice}`);
      }
    })().catch(()=>{if(active)fail('تعذر حساب المواقيت. ابحث عن مدينتك أدناه أو أدخل المواقيت يدويًا.')});
    return ()=>{active=false};
  },[enabled,context,attempt,savedKey,savedLabelKey,centralKey]);
  return {prayers,status,loading,refresh:()=>setAttempt(value=>value+1)};
}
