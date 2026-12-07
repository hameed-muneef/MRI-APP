// لوحة الصوت — مكتبة النغمات والتنبيهات والأذان بتصنيفاتها (أذان / تكبيرات / نغمات عامة) مع الاستيراد والحفظ المحلي.
import {useCallback, useEffect, useMemo, useRef, useState} from 'react';
import {Play, Square, Trash2, Upload} from 'lucide-react';
import {authClient} from '../../auth';
import {LOCAL_ONLY} from '../../config';
import {BUILTIN_SOUNDS, playBuiltInTone, previewSound, type SoundOption} from '../../notifications/builtin-sounds';
import {getAudioElement, playAudio, stopAudio} from '../../notifications/audio';
import {notifyNativePrefsChanged} from '../../notifications/native-prayer-scheduler';
import {listAudioResources, uploadAudioResource} from '../../notifications/service';
import type {AudioResource, NotificationChannel} from '../../notifications/types';
import {
  getCustomAlarmUrl,
  setCustomAlarmUrl,
  setCustomSoundUrl,
} from '../../notifications/sound-selection';
import {
  CUSTOM_SOUNDS_CHANGED_EVENT,
  customSoundUrl,
  deleteCustomSound,
  isSupportedAudioFile,
  listAllCustomSounds,
  resolveSoundCategory,
  saveCustomLibrarySound,
  updateCustomSoundCategory,
  type CustomSoundCategory,
  type SoundSlot,
} from '../../sounds/custom-store';
import {BUNDLED_ADHAN_SOUNDS, EID_TAKBEERAT_SOUNDS} from '../../sounds/adhan-catalog';
import {NOTIFICATION_TONES} from '../../sounds/notification-tones';
import {useEntitlement} from '../../subscription/useEntitlement';
import {canUseCustomAudioLibrary, isAdhanVoiceUnlocked} from '../../subscription/gates';
import SubscriptionPrompt from '../../subscription/SubscriptionPrompt';
import {useLocale} from '../../i18n/locale';
import {adhanLabel, toneLabel} from '../../i18n/display-names';

const MAX_SIZE = 10 * 1024 * 1024;
const CHANNEL_LABELS: Record<NotificationChannel, string> = {
  in_app: 'داخل التطبيق فقط',
  system: 'إشعار على الجهاز فقط',
  both: 'داخل التطبيق + إشعار على الجهاز',
};

const CHANNEL_LABELS_EN: Record<NotificationChannel, string> = {
  in_app: 'In-app only',
  system: 'Device notification only',
  both: 'In-app + Device notification',
};

const CHANNEL_DESCRIPTIONS: Record<NotificationChannel, string> = {
  both: 'داخل التطبيق وعلى الهاتف.',
  system: 'إشعار على الهاتف فقط.',
  in_app: 'داخل التطبيق فقط.',
};

const CHANNEL_DESCRIPTIONS_EN: Record<NotificationChannel, string> = {
  both: 'Inside the app and on your phone.',
  system: 'Phone notification only.',
  in_app: 'Inside the app only.',
};

export const SOUND_CATEGORY_LABELS: Record<CustomSoundCategory, string> = {
  adhan: 'أذان',
  takbeer: 'تكبيرات',
  general: 'نغمات عامة',
};

const SOUND_CATEGORY_LABELS_EN: Record<CustomSoundCategory, string> = {
  adhan: 'Adhan',
  takbeer: 'Takbeerat',
  general: 'General Tones',
};

type SoundFilter = 'all' | CustomSoundCategory;

type CustomLibraryEntry = {
  id: string;
  slot: SoundSlot;
  title: string;
  category: CustomSoundCategory;
  url: string;
  source: 'local' | 'cloud';
};

export function channelLabel(channel: NotificationChannel, isEn = false): string {
  return (isEn ? CHANNEL_LABELS_EN[channel] : CHANNEL_LABELS[channel]) ?? channel;
}

export function channelDescription(channel: NotificationChannel, isEn = false): string {
  return (isEn ? CHANNEL_DESCRIPTIONS_EN[channel] : CHANNEL_DESCRIPTIONS[channel]) ?? '';
}

function categoryLabel(cat: CustomSoundCategory, isEn: boolean): string {
  return isEn ? SOUND_CATEGORY_LABELS_EN[cat] : SOUND_CATEGORY_LABELS[cat];
}

let cloudSounds: AudioResource[] = [];
let cloudLoading: Promise<void> | null = null;

export function useCloudSounds(): AudioResource[] {
  const [list, setList] = useState(cloudSounds);
  useEffect(() => {
    if (LOCAL_ONLY || !authClient) return;
    let active = true;
    cloudLoading ??= listAudioResources()
      .then(rows => { cloudSounds = rows.filter(row => row.kind === 'adhan' || row.kind === 'tone'); })
      .catch(() => { cloudLoading = null; });
    void cloudLoading.then(() => { if (active) setList(cloudSounds); });
    return () => { active = false; };
  }, []);
  return list;
}

function useLocalCustomLibrary(): {
  items: CustomLibraryEntry[];
  reload: () => Promise<void>;
} {
  const [items, setItems] = useState<CustomLibraryEntry[]>([]);
  const blobUrlsRef = useRef<string[]>([]);

  const revokeAll = () => {
    for (const url of blobUrlsRef.current) {
      try { URL.revokeObjectURL(url); } catch { /* ignore */ }
    }
    blobUrlsRef.current = [];
  };

  const reload = useCallback(async () => {
    const records = await listAllCustomSounds();
    revokeAll();
    const next: CustomLibraryEntry[] = [];
    for (const rec of records) {
      const url = customSoundUrl(rec);
      blobUrlsRef.current.push(url);
      if (rec.slot === 'alarm') {
        setCustomAlarmUrl(url);
      }
      setCustomSoundUrl(rec.slot, url);
      const id = rec.slot === 'alarm' ? 'custom:alarm' : rec.slot;
      if (rec.slot === 'alarm') {
        setCustomSoundUrl('custom:alarm', url);
      }
      next.push({
        id,
        slot: rec.slot,
        title: rec.name.replace(/\.[^.]+$/, '') || rec.name,
        category: resolveSoundCategory(rec),
        url,
        source: 'local',
      });
    }
    setItems(next);
  }, []);

  useEffect(() => {
    void reload();
    const onChanged = () => { void reload(); };
    window.addEventListener(CUSTOM_SOUNDS_CHANGED_EVENT, onChanged);
    return () => {
      window.removeEventListener(CUSTOM_SOUNDS_CHANGED_EVENT, onChanged);
      revokeAll();
    };
  }, [reload]);

  return {items, reload};
}

export function SoundSelectField({value, onChange, allowNone = true, defaultLabel, hideTakbeer = false, showTones = true}:
  {value: string | undefined; onChange: (id: string | undefined) => void; allowNone?: boolean; defaultLabel?: string; hideTakbeer?: boolean; showTones?: boolean}) {
  const isEn = useLocale() === 'en';
  const effectiveDefaultLabel = defaultLabel ?? (isEn ? 'Default' : 'الافتراضي');
  const entitlement = useEntitlement();
  const cloud = useCloudSounds();
  const {items: localCustom} = useLocalCustomLibrary();
  const customAlarmUrl = getCustomAlarmUrl();

  const customAdhans = localCustom.filter(item => item.category === 'adhan' && item.id !== 'custom:alarm');
  const customTakbeers = localCustom.filter(item => item.category === 'takbeer' && item.id !== 'custom:alarm');
  const customGenerals = localCustom.filter(item => item.category === 'general' && item.id !== 'custom:alarm');
  const legacyAlarm = localCustom.find(item => item.id === 'custom:alarm');
  const importedSuffix = isEn ? ' (Imported)' : ' (مستورد)';

  return (
    <select aria-label={isEn ? 'Notification tone' : 'نغمة التنبيه'} value={value ?? ''} onChange={event => onChange(event.target.value || undefined)}>
      {allowNone && <option value="">{effectiveDefaultLabel}</option>}
      <optgroup label={isEn ? 'Adhan' : 'أذان'}>
        {BUNDLED_ADHAN_SOUNDS.map((sound, index) => {
          const unlocked = isAdhanVoiceUnlocked(index, entitlement.premium, entitlement.enforced);
          return (
            <option key={sound.soundId} value={sound.soundId} disabled={!unlocked}>
              {adhanLabel(sound, isEn)}{unlocked ? '' : (isEn ? ' (Al-Rabbaniyyun Plus)' : ' (الربانيون بلس)')}
            </option>
          );
        })}
        {customAdhans.map(sound => <option key={sound.id} value={sound.id}>{sound.title}{importedSuffix}</option>)}
      </optgroup>
      {!hideTakbeer && (
        <optgroup label={isEn ? 'Takbeerat' : 'تكبيرات'}>
          {EID_TAKBEERAT_SOUNDS.map(sound => <option key={sound.soundId} value={sound.soundId}>{adhanLabel(sound, isEn)}</option>)}
          {customTakbeers.map(sound => <option key={sound.id} value={sound.id}>{sound.title}{importedSuffix}</option>)}
        </optgroup>
      )}
      <optgroup label={isEn ? 'General Tones' : 'نغمات عامة'}>
        {BUILTIN_SOUNDS.map(sound => <option key={sound.id} value={sound.id}>{isEn ? (sound.titleEn ?? sound.title) : sound.title}</option>)}
        {customGenerals.map(sound => <option key={sound.id} value={sound.id}>{sound.title}{importedSuffix}</option>)}
        {(legacyAlarm || customAlarmUrl) && <option value="custom:alarm">{legacyAlarm ? `${legacyAlarm.title}${importedSuffix}` : (isEn ? 'External tone (file from device)' : 'نغمة خارجية (ملف من جهازك)')}</option>}
      </optgroup>
      {showTones && NOTIFICATION_TONES.length > 0 && (
        <optgroup label={isEn ? 'Islamic Tones' : 'نغمات إسلامية'}>
          {NOTIFICATION_TONES.map(tone => <option key={tone.soundId} value={tone.soundId}>{toneLabel(tone, isEn)}</option>)}
        </optgroup>
      )}
      {cloud.length > 0 && <optgroup label={isEn ? 'Approved Adhan & Tones' : 'الأذان والنغمات المعتمدة'}>{cloud.map(sound => <option key={sound.id} value={sound.id}>{sound.title}</option>)}</optgroup>}
    </select>
  );
}

export default function SoundPanel({notify}: {notify: (message: string) => void}) {
  const isEn = useLocale() === 'en';
  const [filter, setFilter] = useState<SoundFilter>('all');
  const [importCategory, setImportCategory] = useState<CustomSoundCategory>('general');
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState('');
  const [playing, setPlaying] = useState<string | null>(null);
  const endedCleanupRef = useRef<(() => void) | null>(null);
  const toneTimerRef = useRef<number | null>(null);

  const cloud = useCloudSounds();
  const {items: localCustom, reload} = useLocalCustomLibrary();

  const stop = useCallback(() => {
    if (toneTimerRef.current !== null) {
      window.clearTimeout(toneTimerRef.current);
      toneTimerRef.current = null;
    }
    if (endedCleanupRef.current) {
      endedCleanupRef.current();
      endedCleanupRef.current = null;
    }
    stopAudio();
    setPlaying(null);
  }, []);

  const play = (sound: SoundOption) => {
    stop();
    if (sound.kind === 'silent') {
      setMessage(isEn ? 'Silent — no sound.' : 'صامت — لا صوت.');
      return;
    }
    setPlaying(sound.id);
    setMessage('');
    if (sound.url) {
      playAudio(sound.url, () => {
        playBuiltInTone('builtin:chime');
        setPlaying(null);
        setMessage(isEn ? 'Could not play audio file; played fallback chime.' : 'تعذر تشغيل ملف الصوت؛ شُغِّلت نغمة تنبيه بديلة.');
      });
      const el = getAudioElement();
      const onEnded = () => {
        setPlaying(current => (current === sound.id ? null : current));
        endedCleanupRef.current = null;
      };
      el.addEventListener('ended', onEnded, {once: true});
      endedCleanupRef.current = () => el.removeEventListener('ended', onEnded);
    } else {
      previewSound(sound);
      toneTimerRef.current = window.setTimeout(() => {
        setPlaying(current => (current === sound.id ? null : current));
        toneTimerRef.current = null;
      }, 2500);
    }
  };

  const handleFilterChange = (nextFilter: SoundFilter) => {
    setFilter(nextFilter);
    if (nextFilter !== 'all') {
      setImportCategory(nextFilter);
    }
  };

  const entitlement = useEntitlement();
  const canCustom = canUseCustomAudioLibrary(entitlement.premium, entitlement.enforced);
  const [showPlans, setShowPlans] = useState(false);

  const upload = async (file: File) => {
    if (!canCustom) {
      setShowPlans(true);
      return;
    }
    if (!isSupportedAudioFile(file)) {
      setMessage(isEn ? 'Unsupported file format. Supported: MP3, WAV, OGG, M4A, AAC, WEBM, FLAC.' : 'صيغة الملف غير مدعومة. الصيغ المدعومة: MP3، WAV، OGG، M4A، AAC، WEBM، FLAC.');
      return;
    }
    if (file.size === 0) {
      setMessage(isEn ? 'Audio file is empty or invalid.' : 'الملف الصوتي فارغ أو غير صالح.');
      return;
    }
    if (file.size > MAX_SIZE) {
      setMessage(isEn ? 'File exceeds the maximum allowed size (10 MB).' : 'حجم الملف أكبر من المسموح (10 ميغابايت).');
      return;
    }
    setBusy(true);
    setMessage('');
    const title = (file.name.replace(/\.[^.]+$/, '') || (isEn ? 'Custom sound' : 'صوت مخصص')).slice(0, 60);
    try {
      if (!LOCAL_ONLY && authClient) {
        await uploadAudioResource(file, title);
      }
      const saved = await saveCustomLibrarySound(file, importCategory);
      await reload();
      const categoryName = categoryLabel(importCategory, isEn);
      setMessage(isEn ? `Imported "${title}" under "${categoryName}" and saved locally.` : `تم استيراد «${title}» وتصنيفه تحت «${categoryName}» وحفظه محليًا.`);
      notify(isEn ? `Imported "${title}" (${categoryName})` : `تم استيراد «${title}» (${categoryName})`);
      if (filter !== 'all' && filter !== importCategory) {
        setFilter(importCategory);
      }
      void saved;
    } catch (error) {
      setMessage(isEn
        ? `Could not import sound: ${error instanceof Error ? error.message : 'Unknown error'}`
        : `تعذر استيراد الصوت: ${error instanceof Error ? error.message : 'خطأ غير معروف'}`);
    } finally {
      setBusy(false);
    }
  };

  const changeCategory = async (item: CustomLibraryEntry, nextCategory: CustomSoundCategory) => {
    try {
      await updateCustomSoundCategory(item.slot, nextCategory);
      await reload();
      setMessage(isEn
        ? `Moved "${item.title}" to "${categoryLabel(nextCategory, true)}".`
        : `تم نقل «${item.title}» إلى تصنيف «${SOUND_CATEGORY_LABELS[nextCategory]}».`);
      notify(isEn ? `Updated category for "${item.title}"` : `تم تحديث تصنيف «${item.title}»`);
    } catch {
      setMessage(isEn ? 'Could not update category.' : 'تعذر تحديث التصنيف.');
    }
  };

  const removeCustom = async (item: CustomLibraryEntry) => {
    if (playing === item.id) stop();
    await deleteCustomSound(item.slot);
    // Reminders that used this sound re-plan now: their phone rows fall back to the normal sound.
    notifyNativePrefsChanged();
    setCustomSoundUrl(item.id, undefined);
    if (item.slot === 'alarm') setCustomAlarmUrl(undefined);
    await reload();
    setMessage(isEn ? `Deleted "${item.title}".` : `تم حذف «${item.title}».`);
    notify(isEn ? `Deleted "${item.title}"` : `تم حذف «${item.title}»`);
  };

  useEffect(() => () => { stop(); }, [stop]);

  const counts = useMemo(() => {
    const adhan = BUNDLED_ADHAN_SOUNDS.length
      + cloud.filter(c => c.kind === 'adhan').length
      + localCustom.filter(c => c.category === 'adhan').length;
    const takbeer = EID_TAKBEERAT_SOUNDS.length + localCustom.filter(c => c.category === 'takbeer').length;
    const general = NOTIFICATION_TONES.length
      + BUILTIN_SOUNDS.length
      + cloud.filter(c => c.kind !== 'adhan').length
      + localCustom.filter(c => c.category === 'general').length;
    return {all: adhan + takbeer + general, adhan, takbeer, general};
  }, [cloud, localCustom]);

  const showAdhan = filter === 'all' || filter === 'adhan';
  const showTakbeer = filter === 'all' || filter === 'takbeer';
  const showGeneral = filter === 'all' || filter === 'general';

  const visibleCustom = localCustom.filter(item => filter === 'all' || item.category === filter);
  const visibleCloud = cloud.filter(item => {
    const cat: CustomSoundCategory = item.kind === 'adhan' ? 'adhan' : 'general';
    return filter === 'all' || cat === filter;
  });

  return (
    <div className="notif-sound-panel">
      <div className="notif-sound-filters" role="tablist" aria-label={isEn ? 'Sound categories' : 'تصنيف النغمات والأصوات'}>
        {(
          [
            {id: 'all', label: isEn ? `All (${counts.all})` : `الكل (${counts.all})`},
            {id: 'adhan', label: isEn ? `Adhan (${counts.adhan})` : `أذان (${counts.adhan})`},
            {id: 'takbeer', label: isEn ? `Takbeerat (${counts.takbeer})` : `تكبيرات (${counts.takbeer})`},
            {id: 'general', label: isEn ? `General Tones (${counts.general})` : `نغمات عامة (${counts.general})`},
          ] as {id: SoundFilter; label: string}[]
        ).map(tab => (
          <button
            key={tab.id}
            type="button"
            role="tab"
            aria-selected={filter === tab.id}
            className={filter === tab.id ? 'active' : ''}
            onClick={() => handleFilterChange(tab.id)}
          >
            {tab.label}
          </button>
        ))}
      </div>

      <div className="notif-sound-import-box">
        <label className="notif-sound-cat-field">
          <span>{isEn ? 'Category for imported sound' : 'تصنيف الصوت عند الاستيراد'}</span>
          <select
            aria-label={isEn ? 'Imported sound category' : 'تصنيف الصوت المستورد'}
            value={importCategory}
            disabled={busy}
            onChange={event => setImportCategory(event.target.value as CustomSoundCategory)}
          >
            <option value="adhan">{isEn ? 'Adhan' : 'أذان'}</option>
            <option value="takbeer">{isEn ? 'Takbeerat' : 'تكبيرات'}</option>
            <option value="general">{isEn ? 'General Tones' : 'نغمات عامة'}</option>
          </select>
        </label>
        <label className="notif-upload">
          <Upload size={16}/> {busy ? (isEn ? 'Importing…' : 'جارٍ الاستيراد…') : (isEn ? 'Import audio tone (up to 10 MB)' : 'استيراد نغمة أو صوت (حتى 10 ميغابايت)')}
          <input
            type="file"
            accept="audio/*,.mp3,.wav,.ogg,.oga,.opus,.m4a,.aac,.webm,.flac"
            disabled={busy}
            onChange={event => {
              const file = event.target.files?.[0];
              event.target.value = '';
              if (file) void upload(file);
            }}
          />
        </label>
      </div>

      {showPlans && !canCustom && (
        <SubscriptionPrompt reason="adhan_voices" onClose={() => setShowPlans(false)} />
      )}

      {message && <p role="status" className="muted small">{message}</p>}
      {playing && (
        <div className="notif-stop-bar">
          <button type="button" className="primary" onClick={stop}><Square size={15}/> {isEn ? 'Stop sound' : 'إيقاف الصوت'}</button>
        </div>
      )}

      <ul className="notif-sound-list">
        {showAdhan && BUNDLED_ADHAN_SOUNDS.map(sound => (
          <li key={sound.soundId}>
            <div className="notif-sound-main">
              <strong>{adhanLabel(sound, isEn)}</strong>
              <small>{isEn ? 'Adhan · Built-in' : 'أذان · مدمج'}</small>
            </div>
            <button
              type="button"
              className="soft-btn notif-play"
              onClick={() => playing === sound.soundId ? stop() : play({id: sound.soundId, title: sound.name, kind: 'adhan', url: sound.url})}
              aria-label={playing === sound.soundId ? (isEn ? `Stop ${adhanLabel(sound, isEn)}` : `إيقاف ${sound.name}`) : (isEn ? `Play ${adhanLabel(sound, isEn)}` : `تشغيل ${sound.name}`)}
            >
              {playing === sound.soundId ? <Square size={15}/> : <Play size={15}/>}
            </button>
          </li>
        ))}

        {showTakbeer && EID_TAKBEERAT_SOUNDS.map(takbeer => (
          <li key={takbeer.soundId}>
            <div className="notif-sound-main">
              <strong>{adhanLabel(takbeer, isEn)}</strong>
              <small>{isEn ? 'Takbeerat · Built-in' : 'تكبيرات · مدمج'}</small>
            </div>
            <button
              type="button"
              className="soft-btn notif-play"
              onClick={() => playing === takbeer.soundId ? stop() : play({id: takbeer.soundId, title: takbeer.name, kind: 'adhan', url: takbeer.url})}
              aria-label={playing === takbeer.soundId ? (isEn ? `Stop ${adhanLabel(takbeer, isEn)}` : `إيقاف ${takbeer.name}`) : (isEn ? `Play ${adhanLabel(takbeer, isEn)}` : `تشغيل ${takbeer.name}`)}
            >
              {playing === takbeer.soundId ? <Square size={15}/> : <Play size={15}/>}
            </button>
          </li>
        ))}

        {showGeneral && NOTIFICATION_TONES.map(tone => (
          <li key={tone.soundId}>
            <div className="notif-sound-main">
              <strong>{toneLabel(tone, isEn)}</strong>
              <small>{isEn ? `Islamic Tones · ${tone.descriptionEn ?? tone.description}` : `نغمات إسلامية · ${tone.description}`}</small>
            </div>
            <button
              type="button"
              className="soft-btn notif-play"
              onClick={() => playing === tone.soundId ? stop() : play({id: tone.soundId, title: tone.name, kind: 'tone', url: tone.url})}
              aria-label={playing === tone.soundId ? (isEn ? `Stop ${toneLabel(tone, isEn)}` : `إيقاف ${tone.name}`) : (isEn ? `Play ${toneLabel(tone, isEn)}` : `تشغيل ${tone.name}`)}
            >
              {playing === tone.soundId ? <Square size={15}/> : <Play size={15}/>}
            </button>
          </li>
        ))}

        {showGeneral && BUILTIN_SOUNDS.map(sound => (
          <li key={sound.id}>
            <div className="notif-sound-main">
              <strong>{isEn ? (sound.titleEn ?? sound.title) : sound.title}</strong>
              <small>{isEn ? `General Tones · ${sound.descriptionEn ?? sound.description}` : `نغمات عامة · ${sound.description}`}</small>
            </div>
            {sound.kind === 'silent'
              ? <span className="muted small">—</span>
              : <button
                  type="button"
                  className="soft-btn notif-play"
                  onClick={() => playing === sound.id ? stop() : play(sound)}
                  aria-label={playing === sound.id ? (isEn ? `Stop ${sound.titleEn ?? sound.title}` : `إيقاف ${sound.title}`) : (isEn ? `Play ${sound.titleEn ?? sound.title}` : `تشغيل ${sound.title}`)}
                >
                  {playing === sound.id ? <Square size={15}/> : <Play size={15}/>}
                </button>}
          </li>
        ))}

        {visibleCloud.map(sound => (
          <li key={sound.id}>
            <div className="notif-sound-main">
              <strong>{sound.title}</strong>
              <small>{sound.kind === 'adhan' ? (isEn ? 'Adhan · Approved' : 'أذان · معتمد') : (isEn ? 'General Tones · Approved' : 'نغمات عامة · معتمد')}</small>
            </div>
            <button
              type="button"
              className="soft-btn notif-play"
              onClick={() => playing === sound.id ? stop() : play(sound)}
              aria-label={playing === sound.id ? (isEn ? `Stop ${sound.title}` : `إيقاف ${sound.title}`) : (isEn ? `Play ${sound.title}` : `تشغيل ${sound.title}`)}
            >
              {playing === sound.id ? <Square size={15}/> : <Play size={15}/>}
            </button>
          </li>
        ))}

        {visibleCustom.map(item => (
          <li key={item.slot}>
            <div className="notif-sound-main">
              <strong>{item.title}</strong>
              <small>{categoryLabel(item.category, isEn)} · {isEn ? 'Imported sound (saved on device)' : 'صوت مستورد (محفوظ على الجهاز)'}</small>
            </div>
            <div className="notif-sound-actions">
              <select
                className="notif-sound-cat-select"
                aria-label={isEn ? `Category for ${item.title}` : `تصنيف ${item.title}`}
                value={item.category}
                onChange={event => void changeCategory(item, event.target.value as CustomSoundCategory)}
              >
                <option value="adhan">{isEn ? 'Adhan' : 'أذان'}</option>
                <option value="takbeer">{isEn ? 'Takbeerat' : 'تكبيرات'}</option>
                <option value="general">{isEn ? 'General Tones' : 'نغمات عامة'}</option>
              </select>
              <button
                type="button"
                className="soft-btn notif-play"
                onClick={() => playing === item.id ? stop() : play({id: item.id, title: item.title, kind: 'custom', url: item.url})}
                aria-label={playing === item.id ? (isEn ? `Stop ${item.title}` : `إيقاف ${item.title}`) : (isEn ? `Play ${item.title}` : `تشغيل ${item.title}`)}
              >
                {playing === item.id ? <Square size={15}/> : <Play size={15}/>}
              </button>
              <button
                type="button"
                className="soft-btn notif-play"
                onClick={() => void removeCustom(item)}
                aria-label={isEn ? `Delete ${item.title}` : `حذف ${item.title}`}
              >
                <Trash2 size={15}/>
              </button>
            </div>
          </li>
        ))}
      </ul>
    </div>
  );
}
