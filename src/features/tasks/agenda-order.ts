import {minutesUntil, relativeLabel} from '../../next-up';

export type AgendaOrderInput = {id: string; time: string};

export type AgendaTimedBadge = {
  id: string;
  minutes: number;
  label: string;
  state: 'now' | 'soon' | 'later' | 'missed';
};

export type OrderedTodayAgenda = {
  /** أقرب 4 مهام قادمة إلى الوقت الحالي (مرتبة تصاعديًا). */
  nextUp: AgendaTimedBadge[];
  /** بقية المهام المجدولة لاحقًا اليوم بعد الأقرب 4. */
  laterToday: AgendaTimedBadge[];
  /** مهام اليوم التي لم يُحدَّد لها وقت بعد. */
  untimedIds: string[];
  /** مهام فات وقتها اليوم دون إنجاز أو إعادة جدولة — تُنقل تلقائيًا إلى الأسفل. */
  missed: AgendaTimedBadge[];
  /** خريطة سريعة للبحث عن حالة أي مهمة بالمعرّف. */
  metaById: Map<string, AgendaTimedBadge>;
};

/**
 * يرتّب عناصر أجندة اليوم حسب الساعة الحالية:
 * 1) أقرب `topLimit` (افتراضيًا 4) مهام قادمة إلى الوقت الحالي في الأعلى.
 * 2) بقية المهام المجدولة لاحقًا اليوم.
 * 3) المهام بلا وقت محدد.
 * 4) المهام التي فات وقتها دون إنجاز أو إعادة جدولة تُنقل تلقائيًا إلى الأخير.
 */
export function orderTodayAgendaItems(
  items: AgendaOrderInput[],
  now: Date,
  topLimit = 4,
): OrderedTodayAgenda {
  const upcomingRaw: Array<{id: string; minutes: number}> = [];
  const missedRaw: Array<{id: string; minutes: number}> = [];
  const untimedIds: string[] = [];

  for (const item of items) {
    const minutes = minutesUntil(item.time, now);
    if (minutes === null) {
      untimedIds.push(item.id);
    } else if (minutes < -1) {
      missedRaw.push({id: item.id, minutes});
    } else {
      upcomingRaw.push({id: item.id, minutes});
    }
  }

  upcomingRaw.sort((a, b) => a.minutes - b.minutes);
  missedRaw.sort((a, b) => a.minutes - b.minutes);

  const toUpcomingBadge = (entry: {id: string; minutes: number}): AgendaTimedBadge => ({
    id: entry.id,
    minutes: entry.minutes,
    label: relativeLabel(entry.minutes),
    state: entry.minutes < 1 ? 'now' : entry.minutes <= 30 ? 'soon' : 'later',
  });

  const nextUp = upcomingRaw.slice(0, topLimit).map(toUpcomingBadge);
  const laterToday = upcomingRaw.slice(topLimit).map(entry => ({
    ...toUpcomingBadge(entry),
    state: 'later' as const,
  }));
  const missed: AgendaTimedBadge[] = missedRaw.map(entry => ({
    id: entry.id,
    minutes: entry.minutes,
    label: relativeLabel(entry.minutes),
    state: 'missed',
  }));

  const metaById = new Map<string, AgendaTimedBadge>();
  for (const row of [...nextUp, ...laterToday, ...missed]) {
    metaById.set(row.id, row);
  }

  return {nextUp, laterToday, untimedIds, missed, metaById};
}

/** هل فات وقت عنصر مجدول اليوم (أو بتاريخ سابق)؟ */
export function isAgendaScheduleMissed(
  scheduledDate: string | undefined,
  scheduledTime: string | undefined,
  todayKey: string,
  now: Date,
): boolean {
  if (!scheduledDate) return false;
  if (scheduledDate < todayKey) return true;
  if (scheduledDate > todayKey || !scheduledTime) return false;
  const minutes = minutesUntil(scheduledTime, now);
  return minutes !== null && minutes < -1;
}
