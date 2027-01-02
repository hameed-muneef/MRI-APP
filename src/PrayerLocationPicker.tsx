import {useEffect,useState} from 'react';
import { Capacitor } from '@capacitor/core';
import {MapPin,Search,Settings2} from 'lucide-react';
import {parseGeocodingResults,prayerMethods,sanitizePrayerLocation,type HighLatitudeChoice,type PrayerLocation} from './prayer-location';
import {openAppSettings} from './lib/settings-opener';
import {setManualLocation,clearManualLocation} from './lib/location-store';
import {searchCities} from './lib/qibla-cities';
import {resolveOfflinePlace} from './lib/place-resolution';
import {useLocale} from './i18n/locale';
import {localizedPlaceName} from './i18n/display-names';
import {localizeLocationMessage} from './i18n/location-messages';
import LocationQuickModal, {
  locationResultToIssue,
  type LocationModalIssue,
} from './components/LocationQuickModal';

const PRAYER_METHOD_EN: Record<number, string> = {
  4: 'Umm al-Qura University, Makkah',
  5: 'Egyptian General Authority of Survey',
  3: 'Muslim World League (MWL)',
  2: 'Islamic Society of North America (ISNA)',
  1: 'University of Islamic Sciences, Karachi',
  8: 'Gulf Region',
  9: 'Kuwait',
  10: 'Qatar',
};

type Props={location?:PrayerLocation;onChange:(location?:PrayerLocation)=>void};

function offlineCityMatches(query:string,isEn:boolean):PrayerLocation[]{
  return searchCities(query).slice(0,8).map(c=>({
    name:isEn?c.nameEn:c.name,
    country:isEn?c.countryEn:c.country,
    latitude:c.lat,
    longitude:c.lon,
    timezone:c.tz,
  }));
}

export default function PrayerLocationPicker({location,onChange}:Props){
  const isEn=useLocale()==='en';
  const [query,setQuery]=useState('');
  const [results,setResults]=useState<PrayerLocation[]>([]);
  const [busy,setBusy]=useState(false);
  const [message,setMessage]=useState('');
  const [denied,setDenied]=useState(false);
  const [modalOpen,setModalOpen]=useState(false);
  const [modalIssue,setModalIssue]=useState<LocationModalIssue>(null);
  useEffect(()=>{setResults([]);setMessage('');setDenied(false)},[location]);
  const search=async(event:React.FormEvent)=>{
    event.preventDefault();
    const name=query.trim();
    if(name.length<2){setMessage(isEn?'Enter at least 2 characters of the city name.':'اكتب حرفين على الأقل من اسم المدينة.');return}
    setBusy(true);setMessage('');
    const offlineFound=offlineCityMatches(name,isEn);
    if(offlineFound.length>0)setResults(offlineFound);
    else setResults([]);
    if(typeof navigator!=='undefined'&&navigator.onLine===false){
      setBusy(false);
      if(!offlineFound.length)setMessage(isEn?'No matching offline city found. Connect to search smaller towns.':'لم نجد المدينة في القائمة المحلية. اتصل بالإنترنت للبحث عن المدن الأصغر.');
      return;
    }
    const ctrl=typeof AbortController!=='undefined'?new AbortController():undefined;
    const timer=ctrl?window.setTimeout(()=>ctrl.abort(),4500):undefined;
    try{
      const params=new URLSearchParams({name,count:'8',language:isEn?'en':'ar',format:'json'});
      const response=await fetch(`https://geocoding-api.open-meteo.com/v1/search?${params}`,ctrl?{signal:ctrl.signal}:undefined);
      if(!response.ok)throw new Error('Request failed');
      const found=parseGeocodingResults(await response.json());
      const merged=found.length>0?found:offlineFound;
      setResults(merged);
      if(!merged.length)setMessage(isEn?'City not found. Try a different spelling.':'لم نجد هذه المدينة. جرّب كتابتها بطريقة أخرى أو بالإنجليزية.');
    }catch{
      if(offlineFound.length>0){
        setResults(offlineFound);
        setMessage('');
      }else{
        setMessage(isEn?'Search unavailable right now. Check your connection or enter times manually.':'تعذر البحث الآن. تحقق من الاتصال أو أدخل المواقيت يدويًا.');
      }
    }finally{
      if(timer!==undefined)window.clearTimeout(timer);
      setBusy(false);
    }
  };
  const choose=(item:PrayerLocation)=>{
    const next=sanitizePrayerLocation({...item,method:location?.method,school:location?.school,highLatitude:location?.highLatitude,origin:'manual'});
    if(next){onChange(next);setQuery('');
      // المدينة المختارة تُشارك مركزيًا: القبلة والمساجد تتبعها وتبقى بعد إعادة الفتح.
      setManualLocation(next.latitude,next.longitude,next.country?`${next.name}${isEn?', ':'، '}${next.country}`:next.name)}
  };
  const detect=async()=>{
    setBusy(true);setMessage(isEn?'Detecting your location…':'جارٍ تحديد موقعك…');setDenied(false);
    // المخزن المركزي: نفس طلب الإذن الواحد المشترك بين كل أجزاء التطبيق.
    const {refreshDeviceLocation}=await import('./lib/location-store');
    clearManualLocation();
    const res=await refreshDeviceLocation({timeout:12000,maximumAge:600000});
    if(!res.ok){
      if(!Capacitor.isNativePlatform()){
        const {resolveApproximateWebLocation,shouldAutoFallbackOnWeb}=await import('./lib/approx-location');
        if(shouldAutoFallbackOnWeb(res)){
          const approx=await resolveApproximateWebLocation(isEn,location);
          if(approx){
            setManualLocation(approx.location.latitude,approx.location.longitude,approx.label);
            setBusy(false);
            setMessage('');
            onChange(approx.location);
            return;
          }
        }
      }
      setBusy(false);
      setMessage(res.message);
      setDenied(res.reason==='denied'||res.reason==='permanently-denied');
      setModalIssue(locationResultToIssue(res));
      setModalOpen(true);
      return;
    }
    setBusy(false);
    const next=resolveOfflinePlace(res.coords.latitude,res.coords.longitude,{isEn,origin:'device',
      prefs:{method:location?.method,school:location?.school,highLatitude:location?.highLatitude}});
    if(next){setMessage('');onChange(next)}else setMessage(isEn?'Unable to detect your location. Please search for your city.':'تعذر تحديد موقعك. ابحث عن مدينتك.');
  };
  const handleOpenSettings=async()=>{
    const r=await openAppSettings();
    if(!r.opened) setMessage(isEn?'Open Phone Settings → Apps → Al-Rabbaniyyun → Permissions → Location.':'افتح إعدادات الهاتف ← التطبيقات ← الربانيون ← الأذونات ← الموقع.');
  };
  return <div className="prayer-city-picker">
    <button type="button" className="soft-btn" onClick={detect} disabled={busy}><MapPin size={16}/> {isEn?'Auto-detect prayer times from my location':'ضبط المواقيت تلقائيًا من موقعي'}</button>
    {denied && Capacitor.isNativePlatform() && <button type="button" className="soft-btn" onClick={handleOpenSettings}><Settings2 size={16}/> {isEn?'Open App Settings':'فتح إعدادات التطبيق'}</button>}
    <form onSubmit={search} role="search" aria-label={isEn?'Search city for prayer times':'البحث عن مدينة لمواقيت الصلاة'}>
      <label>{isEn?'Your City':'مدينتك'}<input type="search" value={query} maxLength={80} onChange={event=>setQuery(event.target.value)} placeholder={isEn?'e.g., Makkah, London, Cairo, New York':'مثل: صنعاء، القاهرة، الرياض'}/></label>
      <button type="submit" className="soft-btn" disabled={busy}><Search size={16}/> {isEn?'Search':'بحث'}</button>
    </form>
    {message&&<p role="status" className="muted small">{localizeLocationMessage(message,isEn)}</p>}
    {results.length>0&&<ul className="prayer-city-results" aria-label={isEn?'Search results':'نتائج البحث'}>{results.map(item=><li key={`${item.latitude},${item.longitude}`}>
      <button type="button" onClick={()=>choose(item)}><MapPin size={15}/> {item.name}{item.country?`${isEn?', ':'، '}${item.country}`:''} <small>{item.timezone}</small></button>
    </li>)}</ul>}
    {location&&<div className="prayer-city-selected">
      <p><MapPin size={16}/> {isEn?'Saved City: ':'المدينة المحفوظة: '}<strong>{localizedPlaceName(location.country?`${location.name}، ${location.country}`:location.name, isEn)}</strong> · {isEn?'Saved on this device.':'تُحفظ على هذا الجهاز.'}</p>
      <div className="form-grid">
        <label>{isEn?'Calculation Method':'طريقة الحساب'}<select value={location.method??''} onChange={event=>onChange({...location,method:event.target.value===''?undefined:Number(event.target.value)})}>
          <option value="">{isEn?'Automatic by location':'تلقائية حسب الموقع'}</option>{prayerMethods.map(method=><option key={method.value} value={method.value}>{isEn?(PRAYER_METHOD_EN[method.value]??method.label):method.label}</option>)}
        </select></label>
        <label>{isEn?'Asr Juristic Method':'وقت العصر'}<select value={location.school??0} onChange={event=>onChange({...location,school:event.target.value==='1'?1:0})}>
          <option value="0">{isEn?'Standard (Shafi‘i, Maliki, Hanbali)':'الجمهور (الشافعي والمالكي والحنبلي)'}</option><option value="1">{isEn?'Hanafi':'الحنفي'}</option>
        </select></label>
        <label>{isEn?'High-Latitude Rule (above 48°)':'قاعدة خطوط العرض العالية (فوق 48°)'}<select value={location.highLatitude??'auto'} onChange={event=>onChange({...location,highLatitude:event.target.value as HighLatitudeChoice})}>
          <option value="auto">{isEn?'Automatic (one-seventh above 48°, half below)':'تلقائي (سُبع الليل فوق 48°، ونصفه تحته)'}</option><option value="seventh">{isEn?'One-Seventh of the Night':'سُبع الليل'}</option><option value="middle">{isEn?'Middle of the Night':'نصف الليل'}</option><option value="angle">{isEn?'Twilight Angle (18° / 17°)':'زاوية الشفق (18° / 17°)'}</option>
        </select></label>
      </div>
      <button type="button" className="soft-btn" onClick={()=>onChange(undefined)}>{isEn?'Clear Saved Location':'إلغاء الموقع المحفوظ'}</button>
    </div>}
    <LocationQuickModal
      open={modalOpen}
      onClose={()=>setModalOpen(false)}
      currentPrayerLocation={location}
      onPrayerLocation={onChange}
      initialIssue={modalIssue}
    />
  </div>;
}
