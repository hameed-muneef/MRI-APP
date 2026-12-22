import {describe, expect, it} from 'vitest';
import {pickDueItems} from './engine';
import {isPrayerEventAllowed} from './prayer-planner';
import {DEFAULT_NOTIFICATION_PREFERENCE, type NotificationPreference, type Reminder} from './types';
import {buildNativeTaskPayloads, GENERAL_CHANNEL_ID} from './native-prayer-scheduler';
import type {Task, TaskSchedule} from '../app-state';
import type {MemorizationPassage} from '../quran/types';

// ساعات الهدوء لا تحذف شيئًا: الأذان ومنبّه الصلاة يصلان في موعدهما، وكل تذكير آخر
// يُزاح إلى أول دقيقة بعد النافذة ويظهر ذلك في موعده القادم.

const prefs = (patch: Partial<NotificationPreference> = {}): NotificationPreference => ({
  ...structuredClone(DEFAULT_NOTIFICATION_PREFERENCE),
  ...patch,
});

const quietPrefs = (start = '22:00', end = '06:00') => prefs({quiet_hours: {enabled: true, start, end}});

const reminder = (patch: Partial<Reminder> = {}): Reminder => ({
  id: 'r1',
  user_id: '',
  title: 'قيام الليل',
  description: '',
  scheduled_at: new Date(2026, 11, 20, 3, 0, 0).toISOString(),
  recurrence: 'daily',
  recurrence_config: {},
  category: 'worship',
  enabled: true,
  created_at: '',
  updated_at: '',
  ...patch,
});

const at = (hours: number, minutes = 0) => new Date(2026, 11, 20, hours, minutes, 0, 0);

const taskContext = () => {
  const tasks: Task[] = [{id: 't1', title: 'مراجعة سورة الكهف', period: 'daily', done: false, optional: true}];
  const taskSchedules: Record<string, TaskSchedule> = {
    t1: {
      title: 'مراجعة سورة الكهف',
      sourceLabel: 'يومي مع الله',
      initialDate: '2026-12-20',
      initialTime: '05:00',
      confirmedDate: '2026-12-20',
      confirmedTime: '05:00',
    },
  };
  return {tasks, taskSchedules};
};

const passages = (dueDate = '2026-12-20'): MemorizationPassage[] => [{
  id: 'p1',
  contentType: 'quran',
  surah: 1,
  ayahStart: 1,
  ayahEnd: 7,
  state: 'needs_revision',
  ease: 2.5,
  intervalDays: 3,
  dueDate,
  reviewCount: 2,
  lapses: 0,
  createdAt: '',
  updatedAt: '',
} as MemorizationPassage];

describe('quiet hours never delete an alarm or a reminder', () => {
  it('does not deliver a reminder inside the window, and delivers the same occurrence right after it', () => {
    const p = quietPrefs();
    expect(pickDueItems([reminder()], null, p, new Set(), at(3, 5))).toEqual([]);

    const after = pickDueItems([reminder()], null, p, new Set(), at(6, 1));
    expect(after).toHaveLength(1);
    expect(after[0].kind).toBe('reminder');
    // الموعد المؤجل ظاهر في موعد التذكير القادم نفسه.
    expect(after[0].at.getTime()).toBe(at(6, 1).getTime());
  });

  it('still respects the master switch and do-not-disturb', () => {
    expect(pickDueItems([reminder()], null, prefs({global_enabled: false, quiet_hours: {enabled: true, start: '22:00', end: '06:00'}}), new Set(), at(6, 1))).toEqual([]);
    expect(pickDueItems([reminder()], null, prefs({dnd_enabled: true, quiet_hours: {enabled: true, start: '22:00', end: '06:00'}}), new Set(), at(6, 1))).toEqual([]);
  });

  it('delivers the adhan at its own time inside quiet hours', () => {
    const p = quietPrefs();
    const prayers = {'الفجر': '05:00', 'الظهر': '12:00', 'العصر': '15:00', 'المغرب': '18:00', 'العشاء': '20:00'};
    const due = pickDueItems([], prayers, p, new Set(), at(5, 0));
    const fajr = due.filter(item => item.kind === 'prayer' && item.event.prayer === 'الفجر');
    expect(fajr).toHaveLength(1);
    expect(fajr[0].at.getTime()).toBe(at(5, 0).getTime());
    // القاعدة نفسها: ساعات الهدوء ليست سبب منع لأي حدث صلاة.
    expect(isPrayerEventAllowed({kind: 'at'} as never, p, at(5, 0))).toBe(true);
    expect(isPrayerEventAllowed({kind: 'before'} as never, p, at(5, 0))).toBe(true);
  });

  it('defers the before/after prayer reminder instead of muting it', () => {
    const p = quietPrefs();
    p.prayer_settings['الفجر'] = {...p.prayer_settings['الفجر'], enabled: true, remind_before_minutes: 30};
    const prayers = {'الفجر': '05:00', 'الظهر': '12:00', 'العصر': '15:00', 'المغرب': '18:00', 'العشاء': '20:00'};
    expect(pickDueItems([], prayers, p, new Set(), at(4, 30))).toEqual([]);
    const due = pickDueItems([], prayers, p, new Set(), at(6, 1));
    const before = due.filter(item => item.kind === 'prayer' && item.event.kind === 'before');
    expect(before).toHaveLength(1);
    expect(before[0].at.getTime()).toBe(at(6, 1).getTime());
  });

  it('defers a task reminder inside the window instead of dropping it', () => {
    const p = quietPrefs();
    // بلا تذكير «قبل» كي يبقى حدث واحد لكل يوم.
    p.reminder_settings.task_notifications = {...p.reminder_settings.task_notifications!, remind_before_minutes: 0};
    const ctx = taskContext();
    const early = pickDueItems([], null, p, new Set(), at(5, 0), [], ctx);
    expect(early.filter(item => item.kind === 'task')).toEqual([]);

    const later = pickDueItems([], null, p, new Set(), at(6, 1), [], ctx);
    const tasks = later.filter(item => item.kind === 'task');
    expect(tasks).toHaveLength(1);
    expect(tasks[0].at.getTime()).toBe(at(6, 1).getTime());

    // المسار الأصلي على الهاتف يؤجل بنفس القاعدة.
    const payloads = buildNativeTaskPayloads(ctx, p, at(5, 0), GENERAL_CHANNEL_ID);
    const first = payloads[0];
    expect(first.schedule.at.getTime()).toBe(at(6, 1).getTime());
    expect(payloads.every(payload => !(payload.schedule.at.getHours() < 6))).toBe(true);
  });

  it('defers a memorization review instead of dropping it', () => {
    const p = quietPrefs('06:00', '10:00');
    expect(pickDueItems([], null, p, new Set(), at(9, 30), passages())).toEqual([]);
    const due = pickDueItems([], null, p, new Set(), at(10, 1), passages());
    expect(due.filter(item => item.kind === 'review')).toHaveLength(1);
    expect(due[0].at.getTime()).toBe(at(10, 1).getTime());
  });
});
