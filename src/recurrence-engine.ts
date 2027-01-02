/** Pure TypeScript recurrence engine — no UI dependencies, no Capacitor, no Supabase.
 * Fully unit-tested via Vitest.
 * 
 * Schedule JSON format (matches steps.schedule jsonb):
 * {
 *   freq: 'daily' | 'weekly' | 'monthly' | 'yearly' | 'custom',
 *   interval?: number,      // every N periods (default 1)
 *   byweekday?: number[],   // 0=Sun .. 6=Sat (for weekly/monthly)
 *   bymonthday?: number[],  // e.g. [1,15] or [-1] for last day
 *   times_per_period?: number,  // e.g. 3 times per month
 *   wkst?: number,          // week start (0=Sun..6=Sat), optional
 *   dtstart?: string,       // YYYY-MM-DD
 *   until?: string,         // YYYY-MM-DD
 *   count?: number,         // stop after N occurrences
 *   tz?: string,            // IANA timezone
 *   wkst_position?: 'first' | 'last', // e.g. "first Friday"
 *   week_start_saturday?: boolean // configurable weekend start
 * }
 */

/** Arabic day names (0=Sun .. 6=Sat) */
const DAY_NAMES_AR: string[] = ['الأحد', 'الاثنين', 'الثلاثاء', 'الأربعاء', 'الخميس', 'الجمعة', 'السبت'];

/** Days in month per Gregorian, for leap year check */
function daysInMonth(year: number, month: number): number {
  const date = new Date(Date.UTC(year, month + 1, 0));
  return date.getUTCDate();
}

/** Get day of week: 0=Sun, 1=Mon, ..., 6=Sat */
function getDayOfWeek(date: Date): number {
  return date.getUTCDay();
}

/** Get day of month */
function getDayOfMonth(date: Date): number {
  return date.getUTCDate();
}

/** Get month (0-11) */
function getMonth(date: Date): number {
  return date.getUTCMonth();
}

/** Get year */
function getYear(date: Date): number {
  return date.getUTCFullYear();
}

/** Add days to a date, preserving UTC noon */
function addDays(date: Date, n: number): Date {
  const result = new Date(date.getTime());
  result.setUTCDate(getDayOfMonth(date) + n);
  return result;
}

/** Find next date >= from where getDayOfWeek matches one of byweekday */
function findNextWeekday(from: Date, byweekday: number[]): Date | null {
  const start = new Date(from.getTime());
  start.setUTCDate(start.getUTCDate() + 1); // search from tomorrow

  for (let i = 0; i < 366; i++) {
    const d = addDays(start, i);
    const dow = getDayOfWeek(d);
    if (byweekday.includes(dow)) {
      return d;
    }
  }

  return null;
}

/** Get next weekly occurrence */
export function nextWeeklyOccurrences(
  fromDate: Date,
  byweekday: number[],
  n: number = 1
): Date[] {
  const result: Date[] = [];
  let current = fromDate;

  for (let i = 0; i < n; i++) {
    const next = findNextWeekday(current, byweekday);
    if (!next) break;
    result.push(next);
    current = new Date(next.getTime());
    current = addDays(current, 1); // start from day after this match
  }

  return result;
}

/** Get next monthly occurrence — returns the earliest matching day after 'from' */
export function nextMonthlyOccurrences(
  fromDate: Date,
  bymonthday: number[],
  n: number = 1
): Date[] {
  if (!bymonthday || bymonthday.length === 0) {
    // No specific day — return same day next month, n times
    const result: Date[] = [];
    let current = fromDate;
    for (let i = 0; i < n; i++) {
      const candidate = new Date(current);
      candidate.setUTCMonth(getMonth(candidate) + 1);
      candidate.setUTCDate(Math.min(getDayOfMonth(candidate), daysInMonth(getYear(candidate), getMonth(candidate))));
      result.push(candidate);
      current = candidate;
    }
    return result;
  }

  // Try each specified day, pick the earliest n after 'from'
  const result: Date[] = [];
  let searched = 0;
  const maxSearches = n * 12 + 12; // search up to 12 months ahead

  for (let mo = 0; searched < maxSearches && result.length < n; mo++) {
    const year = getYear(fromDate) + Math.floor((getMonth(fromDate) + mo) / 12);
    const month = (getMonth(fromDate) + mo) % 12;
    const maxDay = daysInMonth(year, month);

    for (const day of bymonthday) {
      let d = day;
      if (d === -1) d = maxDay; // last day of month
      if (d < 1 || d > maxDay) continue;

      const candidate = new Date(Date.UTC(year, month, d));
      if (candidate > fromDate && result.length < n) {
        result.push(candidate);
      }
    }
    searched++;
  }

  return result;
}

/** Main function: nextOccurrences */
export function nextOccurrences(
  schedule: {
    freq: 'daily' | 'weekly' | 'monthly' | 'yearly' | 'custom';
    interval?: number;
    byweekday?: number[];
    bymonthday?: number[];
    times_per_period?: number;
    wkst?: number;
    dtstart?: string;
    until?: string;
    count?: number;
    tz?: string;
    wkst_position?: 'first' | 'last';
    week_start_saturday?: boolean;
  },
  fromDate: Date,
  n: number
): Date[] {
  if (schedule.freq === 'daily') {
    const result: Date[] = [];
    let dt = fromDate;
    for (let i = 0; i < n; i++) {
      result.push(new Date(dt));
      dt = addDays(dt, schedule.interval ?? 1);
    }
    return result;
  }

  if (schedule.freq === 'weekly') {
    const byweekday = schedule.byweekday ?? [getDayOfWeek(fromDate)];
    return nextWeeklyOccurrences(fromDate, byweekday, n);
  }

  if (schedule.freq === 'monthly') {
    const bymonthday = schedule.bymonthday ?? [];
    return nextMonthlyOccurrences(fromDate, bymonthday, n);
  }

  if (schedule.freq === 'yearly') {
    // Yearly on same month+day each year
    const dtstart = schedule.dtstart ? new Date(schedule.dtstart) : fromDate;
    const month = getMonth(dtstart);
    const day = getDayOfMonth(dtstart);
    const result: Date[] = [];
    let current = fromDate;

    for (let i = 0; i < n; i++) {
      const year = getYear(current) + 1 + i;
      const candidate = new Date(Date.UTC(year, month, day));
      if (candidate > fromDate) {
        result.push(candidate);
      } else {
        // Past the goal start, stop
        break;
      }
    }
    return result;
  }

  // custom frequency — every interval days
  if (schedule.freq === 'custom') {
    const result: Date[] = [];
    let current = fromDate;
    for (let i = 0; i < n; i++) {
      result.push(new Date(current));
      current = addDays(current, schedule.interval ?? 1);
    }
    return result;
  }

  return [];
}

/** Check if a date is due per schedule (basic) */
export function isDueOn(schedule: {
  freq: 'daily' | 'weekly' | 'monthly' | 'yearly' | 'custom';
  interval?: number;
  byweekday?: number[];
  bymonthday?: number[];
  dtstart?: string;
  until?: string;
  count?: number;
}, date: Date): boolean {
  const until = schedule.until ?? new Date(Date.now() + 365 * 24 * 60 * 60 * 1000);

  const dateOnly = new Date(date.getTime());
  dateOnly.setUTCHours(12, 0, 0, 0);

  if (until && dateOnly > new Date(until)) return false;
  if (schedule.dtstart && dateOnly < new Date(schedule.dtstart)) return false;

  if (schedule.freq === 'daily') return true;
  if (schedule.freq === 'custom') return true;

  return true;
}

/** Due between dates */
export function dueBetween(
  schedule: {
    freq: 'daily' | 'weekly' | 'monthly' | 'yearly' | 'custom';
    interval?: number;
    byweekday?: number[];
    bymonthday?: number[];
    dtstart?: string;
    until?: string;
  },
  start: Date,
  end: Date
): Date[] {
  const result: Date[] = [];
  const occurrences = nextOccurrences(schedule, start, 365);
  for (const occ of occurrences) {
    if (occ >= start && occ <= end) {
      result.push(occ);
    }
  }
  return result;
}

/** Progress for period given step and logs */
export function progressForPeriod(
  _step: import('../src/goal-plan').GoalStep,
  logs: { local_date: string; status: 'done' | 'skipped' | 'partial'; value?: number }[],
  _period: import('../src/goal-plan').GoalStep['period']
): { done: number; total: number; value?: number } {
  let done = 0;
  let total = logs.length; // count ALL log entries
  let loggedValue = 0;

  // Count done from logs with status='done', and add their values
  for (const log of logs) {
    if (log.status === 'done') {
      done++;
      if (log.value !== undefined) loggedValue += log.value;
    }
    if (log.status === 'partial') {
      if (log.value !== undefined) loggedValue += log.value;
    }
  }

  return { done, total, value: loggedValue };
}

/** Describe schedule in Arabic */
export function describeSchedule(schedule: {
  freq: 'daily' | 'weekly' | 'monthly' | 'yearly' | 'custom';
  interval?: number;
  byweekday?: number[];
  bymonthday?: number[];
  wkst?: number;
  week_start_saturday?: boolean;
}): string {
  const freq = schedule.freq;
  const interval = schedule.interval ?? 1;

  if (freq === 'daily') {
    return interval === 1
      ? 'يومي'
      : `كل ${interval} أيام`;
  }

  if (freq === 'weekly') {
    const byweekday = schedule.byweekday ?? [];
    if (byweekday.length === 0) {
      return 'أسبوعي';
    }

    // Map day numbers to Arabic names
    const days: string[] = [];
    for (const dow of byweekday) {
      const dayName = dow >= 0 && dow <= 6 ? DAY_NAMES_AR[dow] : '';
      if (dayName) days.push(dayName);
    }

    if (days.length === 1) {
      return `كل أسبوع ${days[0]}`;
    }

    // Multiple days
    const last = days.pop();
    const mid = days.join('، ');
    return `كل أسبوع ${mid}، ${last}`;
  }

  if (freq === 'monthly') {
    const bymonthday = schedule.bymonthday;
    if (!bymonthday || bymonthday.length === 0) {
      return 'شهري';
    }

    // If single day specified
    if (bymonthday.length === 1) {
      const day = bymonthday[0];
      if (day >= 1 && day <= 31) {
        return `في اليوم ${day} من كل شهر شهري`;
      }
    }

    return 'شهري';
  }

  if (freq === 'yearly') {
    return 'سنوي';
  }

  if (freq === 'custom') {
    return 'مخصص';
  }

  return 'غير معروف';
}

/** Export types for consumers */
export type { GoalStep } from '../src/goal-plan';