import {useEffect, useRef, useState} from 'react';
import {AlarmClock, Bell, BellOff, Check, Play, Square, X} from 'lucide-react';
import type {TaskSchedule} from '../app-state';
import {TaskTimeSelect, timeOfDayClock12, timeOfDayClock12En} from '../TaskTimeSelect';
import {useLocale} from '../i18n/locale';
import {NOTIFICATION_TONES, findNotificationTone} from '../sounds/notification-tones';
import {BUILTIN_SOUNDS, playBuiltInTone} from '../notifications/builtin-sounds';
import {getAudioElement, playAudio, stopAudio} from '../notifications/audio';
import {getCustomAlarmUrl, getCustomSoundUrl, setCustomAlarmUrl, setCustomSoundUrl} from '../notifications/sound-selection';
import {
  CUSTOM_SOUNDS_CHANGED_EVENT,
  customSoundUrl,
  listAllCustomSounds,
} from '../sounds/custom-store';

export type TaskAlertDraft = {
  enabled: boolean;
  time: string;
  remindBeforeMinutes?: number;
  alarmMode: boolean;
  soundId?: string;
};

export function createDefaultAlertDraft(time = '09:00', enabled = false): TaskAlertDraft {
  return {
    enabled,
    time,
    remindBeforeMinutes: undefined,
    alarmMode: false,
    soundId: undefined,
  };
}

export function formatAlertClock(time: string | undefined, isEn: boolean): string {
  if (!time) return '';
  return isEn ? timeOfDayClock12En(time) : timeOfDayClock12(time);
}

/** يرجع الاسم المقروء لنغمة التنبيه المختارة للمهمة (أو فارغ عند استخدام الافتراضي). */
export function taskToneLabel(soundId: string | undefined, isEn: boolean): string {
  if (!soundId) return '';
  const tone = findNotificationTone(soundId);
  if (tone) return isEn ? (tone.nameEn ?? tone.name) : tone.name;
  const builtin = BUILTIN_SOUNDS.find(s => s.id === soundId);
  if (builtin) return isEn ? (builtin.titleEn ?? builtin.title) : builtin.title;
  return isEn ? 'Custom tone' : 'نغمة مخصصة';
}

const LEAD_OPTIONS: Array<{value: string; ar: string; en: string}> = [
  {value: '', ar: 'حسب الإعداد العام', en: 'Use default'},
  {value: '0', ar: 'عند الموعد فقط', en: 'At exact time'},
  {value: '5', ar: 'قبل 5 دقائق', en: '5 min before'},
  {value: '10', ar: 'قبل 10 دقائق', en: '10 min before'},
  {value: '15', ar: 'قبل 15 دقيقة', en: '15 min before'},
  {value: '30', ar: 'قبل 30 دقيقة', en: '30 min before'},
  {value: '60', ar: 'قبل ساعة', en: '1 hour before'},
];

type CustomToneOption = {id: string; title: string; url: string};

function useImportedTaskTones(): CustomToneOption[] {
  const [items, setItems] = useState<CustomToneOption[]>([]);
  const blobUrlsRef = useRef<string[]>([]);

  useEffect(() => {
    let active = true;
    const revokeAll = () => {
      for (const u of blobUrlsRef.current) {
        try { URL.revokeObjectURL(u); } catch { /* ignore */ }
      }
      blobUrlsRef.current = [];
    };
    const load = async () => {
      try {
        const records = await listAllCustomSounds();
        if (!active) return;
        revokeAll();
        const next: CustomToneOption[] = [];
        for (const rec of records) {
          const url = customSoundUrl(rec);
          blobUrlsRef.current.push(url);
          const id = rec.slot === 'alarm' ? 'custom:alarm' : rec.slot;
          if (rec.slot === 'alarm') setCustomAlarmUrl(url);
          setCustomSoundUrl(rec.slot, url);
          if (rec.slot === 'alarm') setCustomSoundUrl('custom:alarm', url);
          next.push({
            id,
            title: rec.name.replace(/\.[^.]+$/, '') || rec.name,
            url,
          });
        }
        setItems(next);
      } catch {
        // IndexedDB unavailable in restricted contexts — bundled tones still work.
      }
    };
    void load();
    const onChanged = () => { void load(); };
    window.addEventListener(CUSTOM_SOUNDS_CHANGED_EVENT, onChanged);
    return () => {
      active = false;
      window.removeEventListener(CUSTOM_SOUNDS_CHANGED_EVENT, onChanged);
      revokeAll();
    };
  }, []);

  return items;
}

type ToneFieldProps = {
  value: string | undefined;
  onChange: (soundId: string | undefined) => void;
  ariaLabel?: string;
  compact?: boolean;
};

/**
 * قائمة اختيار نغمة التنبيه مع زر معاينة فوري (تشغيل/إيقاف).
 * تعرض النغمات الإسلامية المدمجة (تعمل بلا إنترنت على الويب وأندرويد) + النغمات الخفيفة + النغمات المستوردة.
 */
export function TaskToneSelectField({value, onChange, ariaLabel, compact = false}: ToneFieldProps) {
  const isEn = useLocale() === 'en';
  const imported = useImportedTaskTones();
  const [playing, setPlaying] = useState(false);
  const timerRef = useRef<number | null>(null);
  const cleanupRef = useRef<(() => void) | null>(null);

  const stopPreview = () => {
    if (timerRef.current !== null) {
      window.clearTimeout(timerRef.current);
      timerRef.current = null;
    }
    if (cleanupRef.current) {
      cleanupRef.current();
      cleanupRef.current = null;
    }
    stopAudio();
    setPlaying(false);
  };

  useEffect(() => () => stopPreview(), []);

  const isSilent = value === 'builtin:silent';

  const togglePreview = () => {
    if (playing) {
      stopPreview();
      return;
    }
    if (isSilent) return;
    stopPreview();

    const effectiveId = value || 'builtin:chime';
    const bundledTone = findNotificationTone(effectiveId);
    const importedItem = imported.find(item => item.id === effectiveId);
    const customUrl =
      importedItem?.url ??
      (effectiveId === 'custom:alarm' ? getCustomAlarmUrl() : getCustomSoundUrl(effectiveId));
    const fileUrl = bundledTone?.url ?? customUrl;

    setPlaying(true);
    if (fileUrl) {
      playAudio(fileUrl, () => {
        playBuiltInTone('builtin:chime');
        setPlaying(false);
      });
      const el = getAudioElement();
      const onEnded = () => {
        setPlaying(false);
        cleanupRef.current = null;
      };
      el.addEventListener('ended', onEnded, {once: true});
      cleanupRef.current = () => el.removeEventListener('ended', onEnded);
      return;
    }

    playBuiltInTone(effectiveId.startsWith('builtin:') ? effectiveId : 'builtin:chime');
    timerRef.current = window.setTimeout(() => {
      setPlaying(false);
      timerRef.current = null;
    }, 1100);
  };

  const importedSuffix = isEn ? ' (Imported)' : ' (مستوردة)';

  return (
    <div className={`task-alert-tone-row${compact ? ' is-compact' : ''}`}>
      <select
        aria-label={ariaLabel ?? (isEn ? 'Alert tone' : 'نغمة التنبيه')}
        value={value ?? ''}
        onChange={event => {
          if (playing) stopPreview();
          onChange(event.target.value || undefined);
        }}
      >
        <option value="">{isEn ? 'Default tone' : 'حسب الإعداد العام'}</option>
        <optgroup label={isEn ? 'Islamic Tones' : 'نغمات إسلامية'}>
          {NOTIFICATION_TONES.map(tone => (
            <option key={tone.soundId} value={tone.soundId}>
              {isEn ? (tone.nameEn ?? tone.name) : tone.name}
            </option>
          ))}
        </optgroup>
        <optgroup label={isEn ? 'General Tones' : 'نغمات عامة'}>
          {BUILTIN_SOUNDS.map(sound => (
            <option key={sound.id} value={sound.id}>
              {isEn ? (sound.titleEn ?? sound.title) : sound.title}
            </option>
          ))}
        </optgroup>
        {imported.length > 0 && (
          <optgroup label={isEn ? 'My Imported Tones' : 'نغماتي المستوردة'}>
            {imported.map(sound => (
              <option key={sound.id} value={sound.id}>
                {sound.title}{importedSuffix}
              </option>
            ))}
          </optgroup>
        )}
      </select>
      <button
        type="button"
        className={`task-alert-preview-btn${playing ? ' is-playing' : ''}`}
        disabled={isSilent}
        aria-label={
          isSilent
            ? (isEn ? 'Silent — no sound' : 'صامت — بدون صوت')
            : playing
              ? (isEn ? 'Stop preview' : 'إيقاف المعاينة')
              : (isEn ? 'Preview tone' : 'استماع للنغمة')
        }
        title={
          isSilent
            ? (isEn ? 'Silent' : 'صامت')
            : playing
              ? (isEn ? 'Stop' : 'إيقاف')
              : (isEn ? 'Preview tone' : 'استماع للنغمة')
        }
        onClick={togglePreview}
      >
        {playing ? <Square size={13} aria-hidden="true"/> : <Play size={13} aria-hidden="true"/>}
      </button>
    </div>
  );
}

type ComposerFieldProps = {
  draft: TaskAlertDraft;
  onChange: (next: TaskAlertDraft) => void;
  showTime?: boolean;
  labelPrefix?: string;
  hint?: string;
};

/**
 * شريط إضافة تنبيه داخل بطاقة إنشاء المهمة/النشاط/الخطوة
 * (يومي مع الله · أسبوعي مع الله · شهري مع الله · المؤمن القوي).
 */
export function TaskAlertComposerField({
  draft,
  onChange,
  showTime = true,
  labelPrefix,
  hint,
}: ComposerFieldProps) {
  const isEn = useLocale() === 'en';
  const ariaBase = labelPrefix || (isEn ? 'Task alert' : 'تنبيه المهمة');

  return (
    <div className={`task-alert-composer${draft.enabled ? ' is-enabled' : ''}`}>
      <div className="task-alert-composer-bar">
        <button
          type="button"
          className={`task-alert-toggle-btn${draft.enabled ? ' is-active' : ''}`}
          aria-pressed={draft.enabled}
          onClick={() => onChange({...draft, enabled: !draft.enabled})}
        >
          {draft.enabled ? <Bell size={15} aria-hidden="true"/> : <BellOff size={15} aria-hidden="true"/>}
          <span>
            {draft.enabled
              ? (isEn ? 'Reminder enabled' : 'التنبيه مفعّل')
              : (isEn ? 'Add reminder' : 'إضافة تنبيه')}
          </span>
        </button>
        {draft.enabled && showTime && draft.time && (
          <span className="task-alert-summary-time">{formatAlertClock(draft.time, isEn)}</span>
        )}
      </div>

      {draft.enabled && (
        <div className="task-alert-composer-body">
          <div className="task-alert-controls-grid">
            {showTime && (
              <label className="task-composer-field">
                <span>{isEn ? 'Alert time' : 'وقت التنبيه'}</span>
                <TaskTimeSelect
                  value={draft.time || '09:00'}
                  label={isEn ? `${ariaBase} time` : `وقت ${ariaBase}`}
                  onChange={time => onChange({...draft, time})}
                />
              </label>
            )}
            <label className="task-composer-field">
              <span>{isEn ? 'Remind before' : 'تنبيه مسبق'}</span>
              <select
                aria-label={isEn ? `${ariaBase} lead time` : `وقت التنبيه المسبق لـ ${ariaBase}`}
                value={draft.remindBeforeMinutes === undefined ? '' : String(draft.remindBeforeMinutes)}
                onChange={event => {
                  const raw = event.target.value;
                  onChange({
                    ...draft,
                    remindBeforeMinutes: raw === '' ? undefined : Number(raw),
                  });
                }}
              >
                {LEAD_OPTIONS.map(opt => (
                  <option key={opt.value || 'default'} value={opt.value}>
                    {isEn ? opt.en : opt.ar}
                  </option>
                ))}
              </select>
            </label>
            <div className="task-composer-field task-alert-tone-field">
              <span>{isEn ? 'Alert tone' : 'نغمة التنبيه'}</span>
              <TaskToneSelectField
                value={draft.soundId}
                ariaLabel={isEn ? `${ariaBase} tone` : `نغمة ${ariaBase}`}
                onChange={soundId => onChange({...draft, soundId})}
              />
            </div>
          </div>
          <label className="task-alert-alarm-check">
            <input
              type="checkbox"
              checked={draft.alarmMode}
              onChange={event => onChange({...draft, alarmMode: event.target.checked})}
            />
            <AlarmClock size={14} aria-hidden="true"/>
            <span>{isEn ? 'Alarm mode (repeating ring)' : 'نمط منبه (رنّ متكرر)'}</span>
          </label>
          {hint && <p className="task-alert-hint">{hint}</p>}
        </div>
      )}
    </div>
  );
}

type InlineEditorProps = {
  title: string;
  schedule?: TaskSchedule;
  defaultDate: string;
  defaultTime?: string;
  showDate?: boolean;
  showTime?: boolean;
  minDate?: string;
  maxDate?: string;
  onSave: (payload: {
    date: string;
    time: string;
    notifyEnabled: boolean;
    remindBeforeMinutes?: number;
    alarmMode: boolean;
    soundId?: string;
  }) => void;
  onDisable?: () => void;
};

/**
 * زر وتعديل تنبيه مضمّن على بطاقة المهمة/النشاط/الخطوة الموجودة بالفعل.
 */
export function TaskAlertInlineControl({
  title,
  schedule,
  defaultDate,
  defaultTime = '09:00',
  showDate = false,
  showTime = true,
  minDate,
  maxDate,
  onSave,
  onDisable,
}: InlineEditorProps) {
  const isEn = useLocale() === 'en';
  const [open, setOpen] = useState(false);

  const existingTime = schedule?.confirmedTime ?? schedule?.initialTime ?? defaultTime;
  const existingDate = schedule?.confirmedDate ?? schedule?.initialDate ?? defaultDate;
  const isActive = Boolean(schedule && schedule.notifyEnabled !== false && (schedule.confirmedTime || schedule.initialTime || !showTime));
  const isMuted = Boolean(schedule && schedule.notifyEnabled === false);

  const [date, setDate] = useState(existingDate);
  const [time, setTime] = useState(existingTime);
  const [lead, setLead] = useState<string>(
    schedule?.remindBeforeMinutes === undefined ? '' : String(schedule.remindBeforeMinutes),
  );
  const [alarmMode, setAlarmMode] = useState<boolean>(schedule?.alarmMode === true);
  const [soundId, setSoundId] = useState<string | undefined>(schedule?.soundId);

  const openEditor = () => {
    setDate(schedule?.confirmedDate ?? schedule?.initialDate ?? defaultDate);
    setTime(schedule?.confirmedTime ?? schedule?.initialTime ?? defaultTime);
    setLead(schedule?.remindBeforeMinutes === undefined ? '' : String(schedule.remindBeforeMinutes));
    setAlarmMode(schedule?.alarmMode === true);
    setSoundId(schedule?.soundId);
    setOpen(prev => !prev);
  };

  const handleSave = () => {
    const finalDate = (showDate ? date : defaultDate) || defaultDate;
    const finalTime = (showTime ? time : defaultTime) || defaultTime || '09:00';
    onSave({
      date: finalDate,
      time: finalTime,
      notifyEnabled: true,
      remindBeforeMinutes: lead === '' ? undefined : Number(lead),
      alarmMode,
      soundId,
    });
    setOpen(false);
  };

  const handleMute = () => {
    if (onDisable) {
      onDisable();
    } else {
      const finalDate = (showDate ? date : defaultDate) || defaultDate;
      const finalTime = (showTime ? time : defaultTime) || defaultTime || '09:00';
      onSave({
        date: finalDate,
        time: finalTime,
        notifyEnabled: false,
        remindBeforeMinutes: lead === '' ? undefined : Number(lead),
        alarmMode: false,
        soundId,
      });
    }
    setOpen(false);
  };

  const toneSuffix = isActive && schedule?.soundId ? ` · ${taskToneLabel(schedule.soundId, isEn)}` : '';
  const badgeText = isActive
    ? (schedule?.alarmMode
        ? (isEn ? `Alarm · ${formatAlertClock(existingTime, true)}${toneSuffix}` : `منبه · ${formatAlertClock(existingTime, false)}${toneSuffix}`)
        : (isEn ? `Alert · ${formatAlertClock(existingTime, true)}${toneSuffix}` : `تنبيه · ${formatAlertClock(existingTime, false)}${toneSuffix}`))
    : isMuted
      ? (isEn ? 'Muted' : 'التنبيه صامت')
      : (isEn ? 'Add alert' : 'إضافة تنبيه');

  return (
    <div className="task-alert-inline-wrap">
      <button
        type="button"
        className={`task-alert-chip-btn${isActive ? ' is-active' : isMuted ? ' is-muted' : ''}`}
        aria-expanded={open}
        aria-label={isEn ? `Reminder settings for ${title}` : `إعدادات التنبيه لـ ${title}`}
        onClick={openEditor}
      >
        {isActive ? (schedule?.alarmMode ? <AlarmClock size={13} aria-hidden="true"/> : <Bell size={13} aria-hidden="true"/>) : <BellOff size={13} aria-hidden="true"/>}
        <span>{badgeText}</span>
      </button>

      {open && (
        <div className="task-alert-inline-panel" role="region" aria-label={isEn ? `Alert for ${title}` : `تنبيه ${title}`}>
          <div className="task-alert-inline-head">
            <strong>{isEn ? 'Task Alert' : 'تنبيه المهمة'}</strong>
            <button
              type="button"
              className="icon-btn"
              aria-label={isEn ? 'Close' : 'إغلاق'}
              onClick={() => setOpen(false)}
            >
              <X size={15} aria-hidden="true"/>
            </button>
          </div>
          <div className="task-alert-controls-grid">
            {showDate && (
              <label className="task-composer-field">
                <span>{isEn ? 'Date' : 'التاريخ'}</span>
                <input
                  type="date"
                  value={date}
                  min={minDate}
                  max={maxDate}
                  aria-label={isEn ? `Alert date for ${title}` : `تاريخ تنبيه ${title}`}
                  onChange={event => setDate(event.target.value)}
                />
              </label>
            )}
            {showTime && (
              <label className="task-composer-field">
                <span>{isEn ? 'Time' : 'الوقت'}</span>
                <TaskTimeSelect
                  value={time}
                  label={isEn ? `Alert time for ${title}` : `وقت تنبيه ${title}`}
                  onChange={setTime}
                />
              </label>
            )}
            <label className="task-composer-field">
              <span>{isEn ? 'Remind before' : 'تنبيه مسبق'}</span>
              <select
                aria-label={isEn ? `Remind before for ${title}` : `تنبيه مسبق لـ ${title}`}
                value={lead}
                onChange={event => setLead(event.target.value)}
              >
                {LEAD_OPTIONS.map(opt => (
                  <option key={opt.value || 'default'} value={opt.value}>
                    {isEn ? opt.en : opt.ar}
                  </option>
                ))}
              </select>
            </label>
            <div className="task-composer-field task-alert-tone-field">
              <span>{isEn ? 'Alert tone' : 'نغمة التنبيه'}</span>
              <TaskToneSelectField
                value={soundId}
                ariaLabel={isEn ? `Alert tone for ${title}` : `نغمة تنبيه ${title}`}
                onChange={setSoundId}
              />
            </div>
          </div>
          <label className="task-alert-alarm-check">
            <input
              type="checkbox"
              checked={alarmMode}
              onChange={event => setAlarmMode(event.target.checked)}
            />
            <AlarmClock size={14} aria-hidden="true"/>
            <span>{isEn ? 'Alarm mode (repeating ring)' : 'نمط منبه (رنّ متكرر)'}</span>
          </label>
          <div className="task-alert-inline-actions">
            <button type="button" className="primary task-alert-save-btn" onClick={handleSave}>
              <Check size={14} aria-hidden="true"/> {isEn ? 'Save Alert' : 'حفظ التنبيه'}
            </button>
            {isActive && (
              <button type="button" className="soft-btn task-alert-mute-btn" onClick={handleMute}>
                <BellOff size={14} aria-hidden="true"/> {isEn ? 'Turn Off' : 'إيقاف التنبيه'}
              </button>
            )}
          </div>
        </div>
      )}
    </div>
  );
}
