// مدير المنبهات والتذكيرات الشخصية — إنشاء، تعديل، حذف، إيقاف/تشغيل، استنساخ، تأجيل.
// السحابة أولًا (Supabase RPC) والتخزين المحلي احتياطيًا عند غيابها — نفس النموذج يخدم
// تطبيقات الجوال المستقبلية لأنه نفس سجلات قاعدة البيانات نفسها.

import {type Draft, CATEGORY_LABELS, CATEGORY_LABELS_EN, RECURRENCE_LABELS_EN, WEEK_DAYS_EN, getTemplates, todayLocalYMD, emptyDraft, soundTitleOf, extrasSummaryParts, isPastYMD, draftFromReminder, buildReminder, draftError, recurrenceHint, clockReadout} from './reminder-draft';
import {useEffect, useMemo, useRef, useState} from 'react';
import {
  AlarmClock,
  Bell,
  ChevronDown,
  CalendarClock,
  Clock3,
  Copy,
  PencilLine,
  Plus,
  Power,
  Send,
  Sparkles,
  Trash2,
  Upload,
  X,
} from 'lucide-react';
import {uid} from '../../id';
import {effectiveNextDueDate, WEEK_DAYS} from '../../notifications/scheduler';
import {createReminder, deleteReminder, snoozeReminder, toggleReminder, updateReminder} from '../../notifications/service';
import {loadPrefs, loadReminders, readStoredReminders, REMINDERS_STORAGE_KEY, storeLocalReminder} from '../../notifications/prefs-store';
import {testAlertMessage} from '../../notifications/test-alert-copy';
import {applySnooze, mergeSnoozedReminder, snoozeMinutes} from './reminder-snooze';
import {SoundSelectField} from './SoundPanel';
import {RECURRENCE_LABELS, type Reminder, type ReminderRecurrence} from '../../notifications/types';
import {
  NATIVE_SCHEDULE_UPDATED_EVENT,
  NOTIFICATIONS_CHANGED_EVENT,
  isNativePlatform,
  notifyNativePrefsChanged,
} from '../../notifications/native-prayer-scheduler';
import {
  deliverNotification,
  getBrowserPermission,
  isBrowserNotificationSupported,
  requestBrowserPermission,
} from '../../notifications/delivery';
import {playAudio, stopAudio, unlockAudioPlayback} from '../../notifications/audio';
import {playBuiltInTone} from '../../notifications/builtin-sounds';
import {soundPlanForReminder} from '../../notifications/sound-selection';
import {
  decodeImportBytes,
  importableItems,
  importedToReminder,
  parseReminderImport,
  resolveModes,
  roomFor,
  type ImportDefaultMode,
  type ImportMode,
  type ImportedItem,
} from '../../notifications/reminder-import';

import {useLocale} from '../../i18n/locale';

export default function RemindersPanel({
  notify,
}: {
  notify: (message: string) => void;
  goals?: {id: string; title: string}[];
}) {
  const isEn = useLocale() === 'en';
  const [reminders, setReminders] = useState<Reminder[]>([]);
  const [draft, setDraft] = useState<Draft | null>(null);
  const [error, setError] = useState('');
  const [extrasOpen, setExtrasOpen] = useState(false);
  const [busy, setBusy] = useState(false);
  const [confirmDeleteId, setConfirmDeleteId] = useState<string | null>(null);
  const [now, setNow] = useState(() => new Date());
  const [globalEnabled, setGlobalEnabled] = useState(true);
  // استيراد تذكيرات من ملف: مراجعة قبل الإضافة، ونمط منبه أو تنبيه لكل صفّ أو للملف كله.
  const [importReview, setImportReview] = useState<{fileName: string; items: ImportedItem[]} | null>(null);
  const [importMode, setImportMode] = useState<ImportDefaultMode>('file');
  const [importOverrides, setImportOverrides] = useState<Record<string, ImportMode>>({});
  const importInputRef = useRef<HTMLInputElement | null>(null);
  const rootRef = useRef<HTMLDivElement | null>(null);

  useEffect(() => {
    let active = true;
    const sync = () => {
      void (async () => {
        try {
          const [{reminders: loaded}, {prefs: currentPrefs}] = await Promise.all([loadReminders(), loadPrefs()]);
          if (active) {
            setReminders(loaded);
            setGlobalEnabled(currentPrefs.global_enabled !== false);
          }
        } catch {/* تجاهل — القائمة فارغة في البداية */}
      })();
    };
    sync();
    window.addEventListener(NOTIFICATIONS_CHANGED_EVENT, sync);
    window.addEventListener(NATIVE_SCHEDULE_UPDATED_EVENT, sync);
    const onStorage = (event: StorageEvent) => {
      if (event.key === null || event.key === REMINDERS_STORAGE_KEY) sync();
    };
    window.addEventListener('storage', onStorage);
    const ticker = window.setInterval(() => setNow(new Date()), 30000);
    return () => {
      active = false;
      window.removeEventListener(NOTIFICATIONS_CHANGED_EVENT, sync);
      window.removeEventListener(NATIVE_SCHEDULE_UPDATED_EVENT, sync);
      window.removeEventListener('storage', onStorage);
      window.clearInterval(ticker);
    };
  }, []);

  const saved = useMemo(
    () =>
      [...reminders].sort((a, b) => {
        if (a.enabled !== b.enabled) return a.enabled ? -1 : 1;
        const nextA = effectiveNextDueDate(a, now)?.getTime() ?? Number.MAX_SAFE_INTEGER;
        const nextB = effectiveNextDueDate(b, now)?.getTime() ?? Number.MAX_SAFE_INTEGER;
        if (nextA !== nextB) return nextA - nextB;
        return a.scheduled_at.localeCompare(b.scheduled_at);
      }),
    [reminders, now],
  );

  const activeCount = useMemo(() => reminders.filter(r => r.enabled).length, [reminders]);
  const pausedCount = reminders.length - activeCount;

  const commitReminders = (updater: (current: Reminder[]) => Reminder[]) => {
    // اقرأ أحدث نسخة محفوظة قبل التعديل: تبويب آخر قد يكون أضاف تذكيرات بعد آخر قراءة هنا.
    const next = storeLocalReminder(updater(readStoredReminders() ?? reminders));
    setReminders(next);
    setNow(new Date());
    notifyNativePrefsChanged();
  };

  const openDraft = (nextDraft: Draft) => {
    setConfirmDeleteId(null);
    setError('');
    setExtrasOpen(extrasSummaryParts(nextDraft, isEn).length > 0);
    setDraft(nextDraft);
    window.requestAnimationFrame(() => {
      rootRef.current?.scrollIntoView({behavior: 'smooth', block: 'start'});
    });
  };

  const submit = async () => {
    if (!draft || busy) return;
    const invalid = draftError(draft, isEn);
    if (invalid) {
      setError(invalid);
      return;
    }
    setBusy(true);
    try {
      const values = buildReminder(draft, isEn);
      if (draft.id) {
        const editId = draft.id;
        try {
          // تُحفظ حالة التشغيل كما هي في المسودة: تعديل منبه موقوف لا يعيد تشغيله.
          // null يعني «امسح» للصوت والهدف المرتبط، بدلًا من ترك القيمة القديمة.
          const stored = await updateReminder(editId, {
            ...values,
            sound_id: values.sound_id ?? null,
            linked_goal_id: values.linked_goal_id ?? null,
            snooze_until: undefined,
          });
          commitReminders(list => list.map(item => (item.id === stored.id ? {...stored, alarm_mode: values.alarm_mode} : item)));
          notify(isEn ? 'Alarm updated' : 'حُدِّث المنبه');
        } catch {
          commitReminders(list =>
            list.map(item =>
              item.id === editId
                ? {...item, ...values, snooze_until: undefined, updated_at: new Date().toISOString()}
                : item,
            ),
          );
          notify(isEn ? 'Alarm updated locally' : 'حُدِّث المنبه محليًا');
        }
      } else {
        try {
          const stored = await createReminder(values);
          commitReminders(list => [...list, {...stored, alarm_mode: values.alarm_mode}]);
          notify(isEn ? 'Alarm added' : 'أُضيف المنبه');
        } catch {
          const stamp = new Date().toISOString();
          const local: Reminder = {
            id: uid(),
            user_id: '',
            ...values,
            created_at: stamp,
            updated_at: stamp,
          };
          commitReminders(list => [...list, local]);
          notify(isEn ? 'Alarm added locally' : 'أُضيف المنبه محليًا');
        }
      }
      setDraft(null);
      setError('');
    } finally {
      setBusy(false);
    }
  };

  const remove = async (reminder: Reminder) => {
    if (busy) return;
    setBusy(true);
    try {
      try {
        await deleteReminder(reminder.id);
      } catch {/* حذف محلي عند غياب السحابة */}
      commitReminders(list => list.filter(item => item.id !== reminder.id));
      setConfirmDeleteId(null);
      notify(isEn ? 'Alarm deleted' : 'حُذف المنبه');
    } finally {
      setBusy(false);
    }
  };

  const toggle = async (reminder: Reminder) => {
    if (busy) return;
    setBusy(true);
    try {
      const nextEnabled = !reminder.enabled;
      try {
        await toggleReminder(reminder.id, nextEnabled);
      } catch {/* تعديل محلي عند غياب السحابة */}
      commitReminders(list =>
        list.map(item =>
          item.id === reminder.id
            ? {...item, enabled: nextEnabled, updated_at: new Date().toISOString()}
            : item,
        ),
      );
      notify(nextEnabled ? (isEn ? 'Alarm enabled' : 'تم تشغيل المنبه') : (isEn ? 'Alarm paused' : 'أُوقف المنبه مؤقتًا'));
    } finally {
      setBusy(false);
    }
  };

  const duplicate = async (reminder: Reminder) => {
    if (busy) return;
    setBusy(true);
    const copySuffix = isEn ? ' (Copy)' : ' (نسخة)';
    try {
      try {
        const stored = await createReminder({
          title: `${reminder.title}${copySuffix}`,
          description: reminder.description,
          scheduled_at: reminder.scheduled_at,
          recurrence: reminder.recurrence,
          recurrence_config: reminder.recurrence_config,
          sound_id: reminder.sound_id,
          category: reminder.category,
          linked_goal_id: reminder.linked_goal_id,
          linked_task_id: reminder.linked_task_id,
          enabled: reminder.enabled,
          alarm_mode: reminder.alarm_mode,
        });
        commitReminders(list => [...list, {...stored, alarm_mode: reminder.alarm_mode}]);
        notify(isEn ? 'Alarm duplicated' : 'تم نسخ المنبه');
      } catch {
        const stamp = new Date().toISOString();
        commitReminders(list => [
          ...list,
          {
            id: uid(),
            user_id: reminder.user_id,
            title: `${reminder.title}${copySuffix}`,
            description: reminder.description,
            scheduled_at: reminder.scheduled_at,
            recurrence: reminder.recurrence,
            recurrence_config: reminder.recurrence_config,
            sound_id: reminder.sound_id,
            category: reminder.category,
            linked_goal_id: reminder.linked_goal_id,
            linked_task_id: reminder.linked_task_id,
            enabled: reminder.enabled,
            alarm_mode: reminder.alarm_mode,
            created_at: stamp,
            updated_at: stamp,
          },
        ]);
        notify(isEn ? 'Alarm duplicated locally' : 'تم نسخ المنبه محليًا');
      }
    } finally {
      setBusy(false);
    }
  };

  const snooze = async (reminder: Reminder) => {
    if (busy) return;
    setBusy(true);
    // المدة من إعدادات الإشعارات (snooze_minutes)، لا رقم ثابت في الكود.
    const minutes = snoozeMinutes();
    try {
      try {
        const stored = await snoozeReminder(reminder.id, minutes);
        // الحالة المحفوظة تغلب رد الخادم: منبه موقوف يبقى موقوفًا بعد التأجيل.
        commitReminders(list => list.map(item => (item.id === stored.id ? mergeSnoozedReminder(stored, item) : item)));
      } catch {
        commitReminders(list =>
          list.map(item => (item.id === reminder.id ? applySnooze(item, minutes) : item)),
        );
      }
      notify(isEn ? `Alarm snoozed for ${minutes} minutes` : `أُجّل المنبه ${minutes} دقيقة`);
    } finally {
      setBusy(false);
    }
  };

  const testReminderAlert = async (soundId?: string, title?: string) => {
    unlockAudioPlayback();
    const {prefs} = await loadPrefs();
    const effectiveSound = soundId ?? prefs.reminder_settings?.default_sound_id;
    const plan = soundPlanForReminder(effectiveSound, prefs, []);
    stopAudio();
    if (plan.mode === 'tone') playBuiltInTone(plan.id);
    else if (plan.mode === 'file') playAudio(plan.url, () => playBuiltInTone('builtin:soft'));

    if (!isNativePlatform() && isBrowserNotificationSupported() && getBrowserPermission() === 'default') {
      await requestBrowserPermission();
    }
    const label = title?.trim() || (isEn ? 'Personal Reminder' : 'تذكير شخصي');
    await deliverNotification(
      'reminder',
      isEn ? `Test Alert · ${label}` : `تنبيه تجريبي · ${label}`,
      isEn ? 'This is a test of your alarm sound and notification.' : 'هذا اختبار لصوت وظهور المنبه.',
      'settings',
      effectiveSound,
    );
    notify(isEn
      ? (prefs.global_enabled !== false ? 'Test alarm sent.' : 'Test played, though notifications are currently turned off.')
      : testAlertMessage(plan.mode, prefs.global_enabled !== false));
  };

  const importPreview = useMemo(
    () => (importReview ? resolveModes(importReview.items, {defaultMode: importMode, overrides: importOverrides}) : []),
    [importReview, importMode, importOverrides],
  );

  const importableCount = useMemo(() => importableItems(importPreview).length, [importPreview]);
  const importSkipped = useMemo(() => importPreview.length - importableCount, [importPreview, importableCount]);

  const readImportFile = async (file: File | undefined) => {
    if (!file) return;
    setError('');
    setImportReview(null);
    try {
      const decoded = decodeImportBytes(new Uint8Array(await file.arrayBuffer()));
      if (decoded.fileProblem || !decoded.text) {
        setError(decoded.fileProblem ?? (isEn ? 'Could not read the file.' : 'تعذّر قراءة الملف.'));
        return;
      }
      const parsed = parseReminderImport(decoded.text, {
        defaultMode: importMode === 'file' ? 'reminder' : importMode,
        existing: reminders,
      });
      if (parsed.fileProblem) {
        setError(parsed.fileProblem);
        return;
      }
      setImportOverrides({});
      setImportReview({fileName: file.name, items: parsed.items});
    } catch {
      setError(isEn ? 'Could not read the file. Choose a JSON reminders file.' : 'تعذّر قراءة الملف. اختر ملف تذكيرات بصيغة JSON.');
    }
  };

  const applyImport = () => {
    if (!importReview) return;
    const rows = importableItems(importPreview);
    if (!rows.length) {
      setError(isEn ? 'Nothing to import: all rows are duplicates or invalid.' : 'لا يوجد ما يُضاف: كل الصفوف مكرّرة أو غير صالحة.');
      return;
    }
    const room = roomFor(reminders.length);
    if (rows.length > room) {
      setError(room === 0
        ? (isEn ? 'Reached the maximum limit of 200 reminders. Delete some reminders and try again.' : 'بلغت الحدّ الأقصى 200 تذكير. احذف بعض التذكيرات ثم أعد الاستيراد.')
        : (isEn ? `Only space for ${room} of ${rows.length} reminders. Delete some or split the file.` : `لا توجد مساحة إلا لـ ${room} تذكير من ${rows.length}. احذف بعض التذكيرات أو قسّم الملف.`));
      return;
    }
    const stamp = new Date().toISOString();
    commitReminders(list => [
      ...list,
      ...rows.map(row => ({...importedToReminder(row, uid(), new Date(stamp)), created_at: stamp, updated_at: stamp})),
    ]);
    setImportReview(null);
    setImportOverrides({});
    setError('');
    const alarms = rows.filter(row => row.alarmMode).length;
    notify(alarms > 0
      ? (isEn ? `Added ${rows.length} reminders (${alarms} in alarm mode)` : `أُضيف ${rows.length} تذكيرًا، منها ${alarms} بنمط منبه`)
      : (isEn ? `Added ${rows.length} reminders` : `أُضيف ${rows.length} تذكيرًا`));
  };

  const editing = draft !== null;

  return (
    <div ref={rootRef} className="notif-reminders">
      {!globalEnabled && (
        <p className="notif-state" role="status">
          <Bell size={17}/> {isEn ? 'Notifications are turned off; no alarm will ring until you enable them.' : 'التنبيهات متوقفة؛ لن يرنّ أي منبه حتى تفعّلها.'}
        </p>
      )}
      {!editing && (
        <div className="notif-reminders-toolbar">
          <div className="notif-reminders-summary">
            <strong>{isEn ? 'Personal Alarms' : 'المنبهات الشخصية'}</strong>
            {/* الرسالة الفارغة تظهر مرة واحدة في بطاقة الحالة أدناه، فلا تتكرر هنا. */}
            {reminders.length > 0 && (
              <span className="muted small">
                {isEn
                  ? `${activeCount} active${pausedCount > 0 ? ` · ${pausedCount} paused` : ''}`
                  : `${activeCount} مفعّل${pausedCount > 0 ? ` · ${pausedCount} متوقف` : ''}`}
              </span>
            )}
          </div>
          <div style={{display: 'flex', gap: 8, flexWrap: 'wrap'}}>
            <button
              type="button"
              className="soft-btn"
              onClick={() => void testReminderAlert()}
            >
              <Send size={15}/> {isEn ? 'Test alarm' : 'تجربة المنبه'}
            </button>
            <button
              type="button"
              className="soft-btn notif-import-open"
              onClick={() => importInputRef.current?.click()}
            >
              <Upload size={15}/> {isEn ? 'Import file' : 'استيراد من ملف'}
            </button>
            <input
              ref={importInputRef}
              className="notif-import-input"
              type="file"
              accept="application/json,.json,.txt"
              aria-label={isEn ? 'Reminders file to import' : 'ملف التذكيرات للاستيراد'}
              onChange={event => {
                const file = event.target.files?.[0];
                event.target.value = '';
                void readImportFile(file);
              }}
            />
            <button
              type="button"
              className="primary notif-add-btn"
              onClick={() => openDraft(emptyDraft())}
            >
              <Plus size={17}/> {isEn ? 'New alarm' : 'منبه جديد'}
            </button>
          </div>
        </div>
      )}

      {importReview && (
        <section className="notif-import" aria-label={isEn ? 'Review imported reminders' : 'مراجعة التذكيرات المستوردة'}>
          <div className="notif-import-head">
            <h3><Upload size={17}/> {isEn ? 'Import Review' : 'مراجعة الاستيراد'}</h3>
            <span className="muted small">
              {importReview.fileName} · {isEn ? `${importReview.items.length} rows` : `${importReview.items.length} صفًّا`}
            </span>
          </div>
          <label className="notif-import-mode">
            <span>{isEn ? 'Alert mode for all items in this file' : 'نمط كل التذكيرات في هذا الملف'}</span>
            <select
              value={importMode}
              onChange={event => {
                setImportMode(event.target.value as ImportDefaultMode);
                setImportOverrides({});
              }}
            >
              <option value="file">{isEn ? 'Use file setting' : 'حسب الملف'}</option>
              <option value="reminder">{isEn ? 'Standard reminder for all' : 'تنبيه عادي للكل'}</option>
              <option value="alarm">{isEn ? 'Alarm mode for all (repeating sound)' : 'نمط منبه للكل (صوت متكرر)'}</option>
            </select>
          </label>
          <p className="muted small">
            {isEn ? 'Rings for about a minute or until you tap Stop.' : 'يرنّ نحو دقيقة أو حتى تضغط إيقاف.'}</p>
          <ul className="notif-import-rows">
            {importPreview.map(item => (
              <li
                key={item.key}
                className={`notif-import-row${item.problem ? ' invalid' : item.duplicate ? ' duplicate' : ''}`}
              >
                <span className="notif-import-title">{item.title || (isEn ? 'Untitled' : 'بلا عنوان')}</span>
                <span className="muted small">
                  {item.scheduled_at ? `${item.scheduled_at.slice(0, 10)} · ${item.scheduled_at.slice(11, 16)}` : '—'}
                </span>
                {item.problem ? (
                  <span className="notif-import-note">{item.problem}</span>
                ) : item.duplicate ? (
                  <span className="notif-import-note">{isEn ? 'Duplicate — skipped' : 'مكرّر — سيُتجاهل'}</span>
                ) : (
                  <button
                    type="button"
                    className="soft-btn notif-import-toggle"
                    aria-pressed={item.alarmMode}
                    onClick={() =>
                      setImportOverrides(previous => ({...previous, [item.key]: item.alarmMode ? 'reminder' : 'alarm'}))
                    }
                  >
                    {item.alarmMode ? (isEn ? 'Alarm' : 'منبه') : (isEn ? 'Reminder' : 'تنبيه')}
                  </button>
                )}
              </li>
            ))}
          </ul>
          <p className="muted small">
            {importableCount > 0 ? (isEn ? `${importableCount} to add` : `${importableCount} سيُضاف`) : (isEn ? 'Nothing to add' : 'لا شيء سيُضاف')}
            {importSkipped > 0 ? (isEn ? ` · ${importSkipped} skipped (duplicate or invalid)` : ` · ${importSkipped} سيُتجاهل (مكرّر أو غير صالح)`) : ''}
          </p>
          <div className="notif-import-actions">
            <button
              type="button"
              className="primary notif-import-apply"
              disabled={importableCount === 0}
              onClick={applyImport}
            >
              {isEn ? `Add ${importableCount} reminders` : `أضف ${importableCount} تذكيرًا`}
            </button>
            <button
              type="button"
              className="soft-btn notif-import-cancel"
              onClick={() => {
                setImportReview(null);
                setImportOverrides({});
                setError('');
              }}
            >
              {isEn ? 'Cancel' : 'إلغاء'}
            </button>
          </div>
        </section>
      )}

      {!editing && error && <p role="alert" className="notif-error">{error}</p>}

      {editing && draft && (
        <form
          className="notif-reminder-form"
          onSubmit={event => {
            event.preventDefault();
            void submit();
          }}
          noValidate
        >
          <div className="notif-form-head">
            <h3><AlarmClock size={18}/> {draft.id ? (isEn ? 'Edit Alarm' : 'تعديل المنبه') : (isEn ? 'Add New Alarm' : 'إضافة منبه جديد')}</h3>
            <button
              type="button"
              className="icon-btn notif-form-close"
              aria-label={isEn ? 'Close alarm form' : 'إغلاق نموذج المنبه'}
              onClick={() => {
                setDraft(null);
                setError('');
              }}
            >
              <X size={18}/>
            </button>
          </div>

          <label>{isEn ? 'Time' : 'الوقت'}
            <input
              type="time"
              dir="ltr"
              value={draft.time}
              onChange={event => setDraft({...draft, time: event.target.value})}
            />
          </label>
          <label>{isEn ? 'Title (optional)' : 'العنوان (اختياري)'}
            <input
              type="text"
              value={draft.title}
              maxLength={200}
              placeholder={isEn ? 'e.g. Quran Wird after Fajr' : 'مثل: ورد القرآن بعد الفجر'}
              onChange={event => setDraft({...draft, title: event.target.value})}
            />
          </label>
          <label>{isEn ? 'Alert tone' : 'نغمة التنبيه'}
            <SoundSelectField value={draft.soundId} onChange={id => setDraft({...draft, soundId: id})} hideTakbeer/>
          </label>

          <details
            className="notif-extras"
            open={extrasOpen}
            onToggle={event => setExtrasOpen((event.target as HTMLDetailsElement).open)}
          >
            <summary><ChevronDown size={15}/> {isEn ? 'Additional options' : 'خيارات إضافية'}</summary>

          <label>{isEn ? 'Date' : 'التاريخ'}
            <input
              type="date"
              value={draft.date}
              onChange={event => setDraft({...draft, date: event.target.value})}
            />
          </label>

          <label>{isEn ? 'Repeat' : 'التكرار'}
            <select
              value={draft.recurrence}
              onChange={event => {
                const recurrence = event.target.value as ReminderRecurrence;
                setDraft({
                  ...draft,
                  recurrence,
                  days: recurrence === 'weekdays' && !draft.days.length ? [1, 2, 3, 4, 5] : draft.days,
                });
              }}
            >
              {(['none', 'daily', 'weekdays', 'weekly', 'monthly', 'custom', 'specific_dates'] as ReminderRecurrence[])
                .map(option => <option key={option} value={option}>{isEn ? RECURRENCE_LABELS_EN[option] : RECURRENCE_LABELS[option]}</option>)}
            </select>
          </label>

          {draft.recurrence === 'weekdays' && (
            <fieldset className="notif-days">
              <legend>{isEn ? 'Repeat days' : 'أيام التكرار'}</legend>
              <div className="notif-days-grid">
                {[6, 0, 1, 2, 3, 4, 5].map(day => {
                  const label = WEEK_DAYS[day];
                  const selected = draft.days.includes(day);
                  return (
                    <label key={label} className={`notif-day${selected ? ' selected' : ''}`}>
                      <input
                        type="checkbox"
                        checked={selected}
                        onChange={event =>
                          setDraft({
                            ...draft,
                            days: event.target.checked
                              ? [...draft.days, day]
                              : draft.days.filter(item => item !== day),
                          })
                        }
                      />
                      <span>{isEn ? (WEEK_DAYS_EN[day] ?? label) : label}</span>
                    </label>
                  );
                })}
              </div>
            </fieldset>
          )}

          {draft.recurrence === 'custom' && (
            <label>{isEn ? 'Every how many days?' : 'كل كم يوم؟'}
              <input
                type="number"
                inputMode="numeric"
                min={1}
                max={366}
                value={draft.intervalDays}
                onChange={event => setDraft({...draft, intervalDays: Number(event.target.value)})}
              />
            </label>
          )}

          {draft.recurrence === 'specific_dates' && (
            <label>{isEn ? 'Specific dates (comma-separated, YYYY-MM-DD)' : 'تواريخ محددة (بفواصل، بصيغة YYYY-MM-DD)'}
              <input
                type="text"
                dir="ltr"
                value={draft.specificDates}
                placeholder="2026-11-25, 2026-12-02"
                onChange={event => setDraft({...draft, specificDates: event.target.value})}
              />
            </label>
          )}

          {(draft.recurrence === 'daily' || draft.recurrence === 'weekdays' || draft.recurrence === 'weekly' || draft.recurrence === 'monthly' || draft.recurrence === 'custom') && (
            <label>{isEn ? 'Repeat end date (optional)' : 'تاريخ انتهاء التكرار (اختياري)'}
              <input
                type="date"
                value={draft.endDate}
                onChange={event => setDraft({...draft, endDate: event.target.value})}
              />
            </label>
          )}

          <label className="notif-alarm-mode">
            <input
              type="checkbox"
              checked={draft.alarmMode}
              onChange={event => setDraft({...draft, alarmMode: event.target.checked})}
            />
            <span>{isEn ? 'Alarm mode (repeating ring for ~1 minute)' : 'نمط منبه (رنين متكرر نحو دقيقة)'}</span>
          </label>
          {draft.alarmMode && <p className="muted notif-alarm-mode-hint">{isEn ? 'Off by default.' : 'مغلق افتراضيًا.'}</p>}
          </details>

          {!extrasOpen && extrasSummaryParts(draft, isEn).length > 0 && (
            <p className="muted notif-extras-summary">{extrasSummaryParts(draft, isEn).join(' · ')}</p>
          )}
          {isPastYMD(draft.date) && (
            <p role="alert" className="notif-error">{isEn ? 'This date is in the past; a one-time alarm will not ring.' : 'التاريخ في الماضي؛ منبه «مرة واحدة» لن يرن.'}</p>
          )}

          {error && <p role="alert" className="notif-error">{error}</p>}

          <div className="notif-form-actions">
            <button type="submit" className="primary" disabled={busy}>
              {busy ? (isEn ? 'Saving…' : 'جارٍ الحفظ…') : draft.id ? (isEn ? 'Save changes' : 'حفظ التعديل') : (isEn ? 'Add alarm' : 'إضافة المنبه')}
            </button>
            <button
              type="button"
              className="soft-btn"
              onClick={() => void testReminderAlert(draft.soundId, draft.title)}
            >
              <Send size={15}/> {isEn ? 'Test sound & alert' : 'تجربة الصوت والتنبيه'}
            </button>
            <button
              type="button"
              className="soft-btn"
              onClick={() => {
                setDraft(null);
                setError('');
              }}
            >
              {isEn ? 'Cancel' : 'إلغاء'}
            </button>
          </div>
        </form>
      )}

      {!editing && saved.length === 0 && (
        <div className="notif-empty">
          <Bell size={20} aria-hidden="true"/>
          <div>
            <strong>{isEn ? 'No personal alarms yet' : 'لا توجد منبهات شخصية بعد'}</strong>
          </div>
        </div>
      )}

      {!editing && saved.length > 0 && (
        <ul className="notif-reminder-list">
          {saved.map(reminder => {
            const info = clockReadout(reminder, now, isEn);
            const confirmOpen = confirmDeleteId === reminder.id;
            const catLabel = isEn
              ? (CATEGORY_LABELS_EN[reminder.category] ?? CATEGORY_LABELS[reminder.category] ?? reminder.category)
              : (CATEGORY_LABELS[reminder.category] ?? reminder.category);
            const soundName = soundTitleOf(reminder.sound_id, isEn);
            return (
              <li key={reminder.id} className={`notif-reminder-card${reminder.enabled ? '' : ' paused'}`}>
                <div className="notif-reminder-top">
                  <div className="notif-reminder-main">
                    <div className="notif-reminder-title-row">
                      <span className="notif-reminder-clock" dir="ltr">{info.clock}</span>
                      <strong data-no-translate="true">{reminder.title}</strong>
                    </div>
                    <small className="notif-reminder-meta">
                      {recurrenceHint(reminder, isEn)} · {catLabel}
                      {reminder.alarm_mode ? (isEn ? ' · Alarm mode' : ' · نمط منبه') : ''}
                      {soundName ? ` · ${soundName}` : ''}
                      {reminder.description ? ` · ${reminder.description}` : ''}
                    </small>
                    <small className={`notif-reminder-due${info.isSnoozed ? ' snoozed' : ''}`}>
                      <CalendarClock size={13} aria-hidden="true"/> {info.dueText}
                    </small>
                  </div>

                  <button
                    type="button"
                    role="switch"
                    aria-checked={reminder.enabled}
                    aria-label={reminder.enabled
                      ? (isEn ? `Pause ${reminder.title}` : `إيقاف ${reminder.title}`)
                      : (isEn ? `Enable ${reminder.title}` : `تشغيل ${reminder.title}`)}
                    className={`notif-power-switch${reminder.enabled ? ' on' : ''}`}
                    disabled={busy}
                    onClick={() => void toggle(reminder)}
                  >
                    <Power size={15} aria-hidden="true"/>
                    <span>{reminder.enabled ? (isEn ? 'Active' : 'مفعّل') : (isEn ? 'Paused' : 'متوقف')}</span>
                  </button>
                </div>

                <div className="notif-reminder-actions">
                  <button
                    type="button"
                    className="soft-btn"
                    disabled={busy}
                    onClick={() => openDraft(draftFromReminder(reminder))}
                    aria-label={isEn ? `Edit ${reminder.title}` : `تعديل ${reminder.title}`}
                  >
                    <PencilLine size={15}/> <span>{isEn ? 'Edit' : 'تعديل'}</span>
                  </button>
                  <button
                    type="button"
                    className="soft-btn"
                    disabled={busy}
                    onClick={() => void snooze(reminder)}
                    aria-label={isEn ? `Snooze ${reminder.title} for 10 minutes` : `تأجيل ${reminder.title} 10 دقائق`}
                  >
                    <Clock3 size={15}/> <span>{isEn ? 'Snooze 10m' : 'تأجيل 10 د'}</span>
                  </button>
                  <button
                    type="button"
                    className="soft-btn"
                    disabled={busy}
                    onClick={() => void duplicate(reminder)}
                    aria-label={isEn ? `Duplicate ${reminder.title}` : `نسخ ${reminder.title}`}
                  >
                    <Copy size={15}/> <span>{isEn ? 'Copy' : 'نسخ'}</span>
                  </button>
                  <button
                    type="button"
                    className="soft-btn danger"
                    disabled={busy}
                    onClick={() => setConfirmDeleteId(confirmOpen ? null : reminder.id)}
                    aria-label={isEn ? `Delete ${reminder.title}` : `حذف ${reminder.title}`}
                  >
                    <Trash2 size={15}/> <span>{isEn ? 'Delete' : 'حذف'}</span>
                  </button>
                </div>

                {confirmOpen && (
                  <div className="notif-confirm notif-inline-confirm" role="alertdialog" aria-label={isEn ? `Confirm deleting ${reminder.title}` : `تأكيد حذف ${reminder.title}`}>
                    <p>{isEn ? `Permanently delete alarm "${reminder.title}"?` : `هل تريد حذف منبه «${reminder.title}» نهائيًا؟`}</p>
                    <div className="notif-confirm-actions">
                      <button type="button" className="outline-danger" disabled={busy} onClick={() => void remove(reminder)}>
                        {isEn ? 'Confirm delete' : 'تأكيد الحذف'}
                      </button>
                      <button type="button" className="soft-btn" onClick={() => setConfirmDeleteId(null)}>
                        {isEn ? 'Cancel' : 'إلغاء'}
                      </button>
                    </div>
                  </div>
                )}
              </li>
            );
          })}
        </ul>
      )}

      {!editing && (
        <div className="notif-templates">
          <div className="notif-templates-head">
            <h4><Sparkles size={15}/> {isEn ? 'Ready-made daily templates' : 'قوالب يومية جاهزة'}</h4>
          </div>
          <div className="notif-template-grid">
            {getTemplates(isEn).map(template => (
              <button
                type="button"
                key={template.title}
                className="notif-template"
                onClick={() => {
                  openDraft({
                    ...emptyDraft(),
                    title: template.title,
                    description: template.description,
                    time: template.time,
                    category: template.category,
                    recurrence: 'daily',
                    date: todayLocalYMD(),
                  });
                }}
              >
                <span className="notif-template-top">
                  <strong>{template.title}</strong>
                  <span className="notif-template-time" dir="ltr">{template.time}</span>
                </span>
                <small>{template.description}</small>
              </button>
            ))}
          </div>
        </div>
      )}
    </div>
  );
}
