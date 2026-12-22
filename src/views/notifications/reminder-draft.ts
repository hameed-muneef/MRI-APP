// مسوّدة التذكير: نوع المسوّدة والقوالب والتنسيقات وبناء التذكير من المسوّدة
// والتحقق من صحتها وحساب موعده القادم. منطق خالص بلا واجهة، مستخرج من
// RemindersPanel (البند 35) بلا أي تغيير في السلوك.
import {nextHourSlot} from './default-reminder-time';
import {effectiveNextDueDate, formatTimeHM, WEEK_DAYS} from '../../notifications/scheduler';
import {RECURRENCE_LABELS, type Reminder, type ReminderRecurrence} from '../../notifications/types';
import {BUILTIN_SOUNDS} from '../../notifications/builtin-sounds';
import {endDateError, parseSpecificDates} from '../../notifications/reminder-date-input';
import {formatRemaining} from '../../notifications/upcoming';
import {BUNDLED_ADHAN_SOUNDS, EID_TAKBEERAT_SOUNDS} from '../../sounds/adhan-catalog';
import {findNotificationTone} from '../../sounds/notification-tones';
import {translateUiPhrase} from '../../i18n/phrase-map';

export type Draft = {
  id?: string;
  title: string;
  description: string;
  date: string;
  time: string;
  recurrence: ReminderRecurrence;
  days: number[];
  intervalDays: number;
  specificDates: string;
  endDate: string;
  category: string;
  soundId: string | undefined;
  linkedGoalId: string | undefined;
  alarmMode: boolean;
  /** الحالة المحفوظة للمنبه. المسودة الجديدة تبدأ مفعّلة، وتعديل منبه موقوف يبقيه موقوفًا. */
  enabled: boolean;
};

export const CATEGORY_LABELS: Record<string, string> = {
  prayer: 'الصلاة',
  reminder: 'تذكير شخصي',
  worship: 'ذكر وعمل',
  goal: 'هدف',
  task: 'مهمة',
  custom: 'عام',
};

export const CATEGORY_LABELS_EN: Record<string, string> = {
  prayer: 'Prayer',
  reminder: 'Personal Reminder',
  worship: 'Worship & Dhikr',
  goal: 'Goal',
  task: 'Task',
  custom: 'General',
  general: 'General',
  quran: 'Quran',
  dhikr: 'Adhkar',
  dua: 'Dua',
  study: 'Knowledge',
  health: 'Health',
  family: 'Family',
  work: 'Work',
};

export const RECURRENCE_LABELS_EN: Record<ReminderRecurrence, string> = {
  none: 'Once',
  daily: 'Daily',
  weekday: 'Weekdays',
  weekdays: 'Selected days',
  weekly: 'Weekly',
  monthly: 'Monthly',
  custom: 'Every N days',
  specific_dates: 'Specific dates',
};

export const WEEK_DAYS_EN = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'];

/** قوالب إسلامية جاهزة تبرز كاقتراحات لا كإلزام — يخصصها المستخدم كما يشاء */
export const TEMPLATES: {title: string; description: string; time: string; category: string}[] = [
  {title: 'أذكار الصباح', description: 'ورد الذكر الصباحي', time: '06:30', category: 'worship'},
  {title: 'أذكار المساء', description: 'ورد الذكر المسائي', time: '17:30', category: 'worship'},
  {title: 'ورد القرآن بعد الفجر', description: 'قراءة وتدبر', time: '06:00', category: 'worship'},
  {title: 'السنن الرواتب والوتر', description: 'الصلاة على الفريضة', time: '18:45', category: 'prayer'},
  {title: 'قيام الليل', description: 'قيام ما قبل الفجر', time: '04:15', category: 'worship'},
  {title: 'محاسبة النفس', description: 'حاسب نفسك قبل أن تُحاسب', time: '21:00', category: 'worship'},
  {title: 'مراجعة أهداف اليوم', description: 'تقويم خطوات اليوم وتجديد النية', time: '20:30', category: 'goal'},
];

export const TEMPLATES_EN: {title: string; description: string; time: string; category: string}[] = [
  {title: 'Morning Adhkar', description: 'Daily morning remembrance', time: '06:30', category: 'worship'},
  {title: 'Evening Adhkar', description: 'Daily evening remembrance', time: '17:30', category: 'worship'},
  {title: 'Quran Wird after Fajr', description: 'Recitation and reflection', time: '06:00', category: 'worship'},
  {title: 'Sunnah & Witr Prayers', description: 'Consistent Sunnah prayers', time: '18:45', category: 'prayer'},
  {title: 'Qiyam al-Layl', description: 'Night prayer before Fajr', time: '04:15', category: 'worship'},
  {title: 'Muhasabah (Self-Reflection)', description: 'Take account of yourself daily', time: '21:00', category: 'worship'},
  {title: 'Review Today’s Goals', description: 'Check progress and renew intention', time: '20:30', category: 'goal'},
];

export function getTemplates(isEn = false) {
  return isEn ? TEMPLATES_EN : TEMPLATES;
}

export const time12Fmt = new Intl.DateTimeFormat('ar-EG-u-nu-latn', {hour: 'numeric', minute: '2-digit'});
export const time12FmtEn = new Intl.DateTimeFormat('en-US', {hour: 'numeric', minute: '2-digit'});
export const shortDayFmt = new Intl.DateTimeFormat('ar-EG-u-nu-latn', {weekday: 'short', day: 'numeric', month: 'short'});
export const shortDayFmtEn = new Intl.DateTimeFormat('en-US', {weekday: 'short', day: 'numeric', month: 'short'});

export function todayLocalYMD(now = new Date()): string {
  return `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, '0')}-${String(now.getDate()).padStart(2, '0')}`;
}

export function emptyDraft(): Draft {
  const slot = nextHourSlot();
  return {
    title: '',
    description: '',
    date: slot.date,
    time: slot.time,
    recurrence: 'none',
    days: [],
    intervalDays: 2,
    specificDates: '',
    endDate: '',
    category: 'reminder',
    soundId: undefined,
    linkedGoalId: undefined,
    alarmMode: false,
    enabled: true,
  };
}

export const dayMonthFmt = new Intl.DateTimeFormat('ar-EG-u-nu-latn', {day: 'numeric', month: 'long'});
export const dayMonthFmtEn = new Intl.DateTimeFormat('en-US', {day: 'numeric', month: 'long'});

/** اسم مختصر للصوت المختار يظهر في سطر ملخص الخيارات الإضافية. */
export function soundTitleOf(soundId: string | undefined, isEn = false): string {
  if (!soundId) return '';
  const adhan = BUNDLED_ADHAN_SOUNDS.find(sound => sound.soundId === soundId);
  if (adhan) {
    const ar = adhan.name.startsWith('أذان') ? adhan.name : `أذان ${adhan.name}`;
    return isEn ? (translateUiPhrase(ar) ?? ar) : ar;
  }
  const takbeer = EID_TAKBEERAT_SOUNDS.find(sound => sound.soundId === soundId);
  if (takbeer) return isEn ? (translateUiPhrase(takbeer.name) ?? takbeer.name) : takbeer.name;
  const tone = findNotificationTone(soundId);
  if (tone) return isEn ? (translateUiPhrase(tone.name) ?? tone.name) : tone.name;
  const builtin = BUILTIN_SOUNDS.find(sound => sound.id === soundId);
  if (builtin) return isEn ? (translateUiPhrase(builtin.title) ?? builtin.title) : builtin.title;
  return isEn ? 'Custom sound' : 'صوت مخصص';
}

/** قيم الخيارات الإضافية غير الافتراضية — تظهر في سطر مختصر لما القسم يكون مطويًا. */
export function extrasSummaryParts(draft: Draft, isEn = false): string[] {
  const parts: string[] = [];
  if (draft.date && draft.date !== todayLocalYMD()) {
    const at = new Date(`${draft.date}T12:00:00`);
    if (!isNaN(at.getTime())) parts.push((isEn ? dayMonthFmtEn : dayMonthFmt).format(at));
  }
  if (draft.recurrence !== 'none') {
    parts.push(isEn ? RECURRENCE_LABELS_EN[draft.recurrence] : RECURRENCE_LABELS[draft.recurrence]);
  }
  if (draft.alarmMode) parts.push(isEn ? 'Alarm mode' : 'نمط منبه');
  return parts;
}

export function isPastYMD(date: string): boolean {
  return /^\d{4}-\d{2}-\d{2}$/.test(date) && date < todayLocalYMD();
}

export function draftFromReminder(reminder: Reminder): Draft {
  const at = new Date(reminder.scheduled_at);
  const validAt = !isNaN(at.getTime());
  return {
    id: reminder.id,
    title: reminder.title,
    description: reminder.description ?? '',
    date: validAt ? todayLocalYMD(at) : todayLocalYMD(),
    time: validAt ? formatTimeHM(at) : '07:00',
    recurrence: reminder.recurrence,
    days: reminder.recurrence_config?.days_of_week ?? [],
    intervalDays: reminder.recurrence_config?.interval_days ?? 2,
    specificDates: (reminder.recurrence_config?.specific_dates ?? []).join('، '),
    endDate: reminder.recurrence_config?.end_date ?? '',
    category: reminder.category,
    soundId: reminder.sound_id,
    linkedGoalId: reminder.linked_goal_id,
    alarmMode: reminder.alarm_mode === true,
    enabled: reminder.enabled !== false,
  };
}

export function buildReminder(draft: Draft, isEn = false): Omit<Reminder, 'id' | 'user_id' | 'created_at' | 'updated_at'> {
  const scheduled_at = `${draft.date}T${draft.time}:00`;
  const base = new Date(`${draft.date}T12:00:00`);
  const fallbackTitle = isEn
    ? (CATEGORY_LABELS_EN[draft.category] || 'Alarm')
    : (CATEGORY_LABELS[draft.category] || 'منبه');
  return {
    title: draft.title.trim().slice(0, 200) || fallbackTitle,
    description: draft.description.trim().slice(0, 1000),
    scheduled_at,
    recurrence: draft.recurrence,
    recurrence_config: {
      days_of_week: draft.recurrence === 'weekdays'
        ? [...draft.days].sort((a, b) => a - b)
        : draft.recurrence === 'weekly' ? [base.getDay()] : undefined,
      start_date: draft.date,
      end_date: draft.endDate || undefined,
      specific_dates: draft.recurrence === 'specific_dates'
        ? parseSpecificDates(draft.specificDates).dates
        : undefined,
      interval_days: draft.recurrence === 'custom' ? Math.max(1, Math.round(draft.intervalDays)) : undefined,
    },
    sound_id: draft.soundId,
    category: draft.category,
    linked_goal_id: draft.linkedGoalId,
    alarm_mode: draft.alarmMode ? true : undefined,
    snooze_until: undefined,
    // تُحفظ الحالة كما هي: تعديل منبه موقوف لا يعيد تشغيله.
    enabled: draft.enabled !== false,
  };
}

export function draftError(draft: Draft, isEn = false): string {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(draft.date)) {
    return isEn ? 'Choose a valid date.' : 'اختر تاريخًا صحيحًا.';
  }
  if (draft.recurrence === 'none' && isPastYMD(draft.date)) {
    return isEn
      ? 'The selected date is in the past; choose today or a future date.'
      : 'التاريخ المختار في الماضي؛ اختر اليوم أو تاريخًا قادمًا.';
  }
  if (!/^([01]\d|2[0-3]):[0-5]\d$/.test(draft.time)) {
    return isEn ? 'Choose a valid time.' : 'اختر وقتًا صحيحًا.';
  }
  const endIssue = endDateError(draft.date, draft.endDate, isEn);
  if (endIssue) return endIssue;
  if (draft.recurrence === 'weekdays' && !draft.days.length) {
    return isEn ? 'Select at least one repeat day.' : 'اختر يومًا واحدًا على الأقل للتكرار.';
  }
  if (draft.recurrence === 'specific_dates') {
    const {dates, invalid} = parseSpecificDates(draft.specificDates);
    if (!dates.length && !invalid.length) {
      return isEn ? 'Enter at least one date (comma-separated).' : 'اكتب تاريخًا واحدًا على الأقل (بفواصل بينها).';
    }
    if (invalid.length) {
      return isEn ? 'Enter dates in YYYY-MM-DD format, e.g. 2026-12-01.' : 'اكتب التواريخ بصيغة YYYY-MM-DD، مثل 2026-12-01.';
    }
  }
  return '';
}

export function recurrenceHint(reminder: Reminder, isEn = false): string {
  const config = reminder.recurrence_config ?? {};
  if (reminder.recurrence === 'weekdays' && (config.days_of_week ?? []).length) {
    const ordered = [...config.days_of_week!].sort((a, b) => ((a + 1) % 7) - ((b + 1) % 7));
    if (isEn) {
      return `Every ${ordered.map(day => WEEK_DAYS_EN[day] ?? WEEK_DAYS[day]).join(', ')}`;
    }
    return `كل ${ordered.map(day => WEEK_DAYS[day]).join('، ')}`;
  }
  if (reminder.recurrence === 'custom') {
    const n = config.interval_days ?? 1;
    if (isEn) return n === 1 ? 'Every day' : `Every ${n} days`;
    return `كل ${n} يومًا`;
  }
  return isEn ? RECURRENCE_LABELS_EN[reminder.recurrence] : RECURRENCE_LABELS[reminder.recurrence];
}

export function clockReadout(reminder: Reminder, now: Date, isEn = false): {clock: string; dueText: string; isSnoozed: boolean} {
  const fmtClock = isEn ? time12FmtEn : time12Fmt;
  const fmtDay = isEn ? shortDayFmtEn : shortDayFmt;
  const next = effectiveNextDueDate(reminder, now);
  const snoozeMs = reminder.snooze_until ? new Date(reminder.snooze_until).getTime() : NaN;
  const isSnoozed = Boolean(next && Number.isFinite(snoozeMs) && snoozeMs > now.getTime() && next.getTime() === snoozeMs);
  if (!reminder.enabled) {
    const base = new Date(reminder.scheduled_at);
    return {
      clock: !isNaN(base.getTime()) ? fmtClock.format(base) : '—',
      dueText: isEn ? 'Paused' : 'متوقف مؤقتًا',
      isSnoozed: false,
    };
  }
  if (!next) {
    const base = new Date(reminder.scheduled_at);
    return {
      clock: !isNaN(base.getTime()) ? fmtClock.format(base) : '—',
      dueText: isEn ? 'Ended' : 'انتهى موعده',
      isSnoozed: false,
    };
  }
  const sameDay =
    next.getFullYear() === now.getFullYear()
    && next.getMonth() === now.getMonth()
    && next.getDate() === now.getDate();
  const tomorrow = new Date(now);
  tomorrow.setDate(tomorrow.getDate() + 1);
  const isTomorrow =
    next.getFullYear() === tomorrow.getFullYear()
    && next.getMonth() === tomorrow.getMonth()
    && next.getDate() === tomorrow.getDate();
  const dayText = sameDay
    ? (isEn ? 'Today' : 'اليوم')
    : isTomorrow
      ? (isEn ? 'Tomorrow' : 'غدًا')
      : fmtDay.format(next);
  const remaining = formatRemaining(next.getTime() - now.getTime(), isEn ? 'en' : 'ar');
  return {
    clock: fmtClock.format(next),
    dueText: isSnoozed
      ? (isEn ? `Snoozed · ${remaining}` : `مؤجل مؤقتًا · ${remaining}`)
      : `${dayText} · ${remaining}`,
    isSnoozed,
  };
}
