import {addDays} from './engine';
import {applyCatchUp, localDay, nextPlanDay, revisionQueue} from './planning';
import type {MasteryStateRoot} from './types';

/** بنود مجموعة اليوم: مقرر جديد، مراجعة قريبة، مراجعة بعيدة، وربط الجديد بما قبله. */
export type DaySetKind = 'new' | 'near' | 'far' | 'link';

export interface DaySetRange {
  surah: number;
  from: number;
  to: number;
}

export interface DaySetItem {
  kind: DaySetKind;
  ranges: DaySetRange[];
  verseCount: number;
}

export interface DaySet {
  items: DaySetItem[];
  /** مستحق لم يتسع له اليوم؛ بيتباعد بأداة catchUp بدل ما يتكدّس. */
  deferred: number;
  /** نفس المستحق بالمعرّف، عشان التوزيع يعرف يباعد اللي اتأجل بس. */
  deferredIds: string[];
}

export interface DaySetLimits {
  near: number;
  far: number;
}

export const DEFAULT_DAY_SET_LIMITS: DaySetLimits = {near: 3, far: 2};

/** المراجعة القريبة: آخر دليل في آخر ٣ أيام، أو المقطع لسه في أول درجتين من السلّم. */
export const NEAR_WINDOW_DAYS = 3;
const NEAR_MAX_INTERVAL_INDEX = 1;

const verseCount = (ranges: DaySetRange[]) =>
  ranges.reduce((total, range) => total + Math.max(0, range.to - range.from + 1), 0);

const toRange = (surah: number, ayahStart: number, ayahEnd: number): DaySetRange => ({surah, from: ayahStart, to: ayahEnd});

const isNear = (root: MasteryStateRoot, passageId: string, today: string): boolean => {
  const schedule = root.schedules.find(item => item.passageId === passageId);
  if (!schedule) return false;
  if (schedule.intervalIndex <= NEAR_MAX_INTERVAL_INDEX) return true;
  if (!schedule.lastEvidenceDate) return false;
  const windowStart = addDays(today, -NEAR_WINDOW_DAYS);
  return schedule.lastEvidenceDate >= windowStart && schedule.lastEvidenceDate <= today;
};

/**
 * مجموعة اليوم مشتقّة من الخطة والتقييمات: المستخدم مايختارش اللي يراجعه،
 * revisionQueue هو اللي بيرتّب المستحق (الضعيف الأول ثم الأقدم استحقاقًا).
 */
export function buildDaySet(args: {
  root: MasteryStateRoot;
  now?: Date;
  zone?: string;
  newRanges: DaySetRange[];
  linkRanges?: DaySetRange[];
  limits?: DaySetLimits;
}): DaySet {
  const {root, newRanges, linkRanges = []} = args;
  const now = args.now ?? new Date();
  const zone = args.zone ?? Intl.DateTimeFormat().resolvedOptions().timeZone;
  const limits = args.limits ?? DEFAULT_DAY_SET_LIMITS;
  const today = localDay(now, zone);

  const due = revisionQueue(root, now);
  const near: DaySetRange[] = [];
  const far: DaySetRange[] = [];
  let takenNear = 0;
  let takenFar = 0;
  const deferredIds: string[] = [];

  for (const schedule of due) {
    const passage = root.passages.find(item => item.id === schedule.passageId);
    if (!passage) continue;
    const range = toRange(passage.range.surah, passage.range.ayahStart, passage.range.ayahEnd);
    if (isNear(root, schedule.passageId, today)) {
      if (takenNear < limits.near) { near.push(range); takenNear += 1; } else deferredIds.push(schedule.passageId);
    } else if (takenFar < limits.far) { far.push(range); takenFar += 1; } else deferredIds.push(schedule.passageId);
  }

  // الربط مايتكررش لو نفس المقطع داخل أصلاً في بند تاني من مجموعة اليوم.
  const covered = new Set([...newRanges, ...near, ...far].map(range => `${range.surah}:${range.from}-${range.to}`));
  const link = linkRanges.filter(range => !covered.has(`${range.surah}:${range.from}-${range.to}`));

  const items: DaySetItem[] = [];
  if (newRanges.length) items.push({kind: 'new', ranges: newRanges, verseCount: verseCount(newRanges)});
  if (near.length) items.push({kind: 'near', ranges: near, verseCount: verseCount(near)});
  if (far.length) items.push({kind: 'far', ranges: far, verseCount: verseCount(far)});
  if (link.length) items.push({kind: 'link', ranges: link, verseCount: verseCount(link)});
  return {items, deferred: deferredIds.length, deferredIds};
}

/**
 * اليوم مايستوعبش كل المستحق؟ بيتوزّع على الأيام الجاية بدل ما يتكدّس،
 * من بكرة (مش من النهاردة) وبنفس سعة اليوم، وبمواعيد الخطة وأيامها.
 * الأيام اللي اتوزّعت بتتسجل في deferrals، والتقييمات والأدلة ما بتتغيرش.
 */
export function spaceDaySetBacklog(args: {
  root: MasteryStateRoot;
  now?: Date;
  zone?: string;
  limits?: DaySetLimits;
}): {root: MasteryStateRoot; moved: number; firstDate: string} {
  const {root} = args;
  const now = args.now ?? new Date();
  const limits = args.limits ?? DEFAULT_DAY_SET_LIMITS;
  const capacity = limits.near + limits.far;
  const set = buildDaySet({root, now, zone: args.zone, newRanges: [], limits});
  if (!set.deferredIds.length) return {root, moved: 0, firstDate: ''};

  // المواعيد المستقبلية بتحجز سعتها، فالتوزيع مايزحمش يوم ورا يوم.
  const slots = new Map<string, number>();
  for (const schedule of root.schedules) {
    const today = localDay(now, schedule.timezone);
    if (schedule.dueDate > today) slots.set(schedule.dueDate, (slots.get(schedule.dueDate) ?? 0) + 1);
  }

  const deferred = new Set(set.deferredIds);
  const proposal = revisionQueue(root, now)
    .filter(schedule => deferred.has(schedule.passageId))
    .map(schedule => {
      const plan = root.plans.find(p => p.id === root.passages.find(x => x.id === schedule.passageId)?.planId);
      let date = nextPlanDay(addDays(localDay(now, schedule.timezone), 1), plan?.weekdays);
      while ((slots.get(date) ?? 0) >= capacity) date = nextPlanDay(addDays(date, 1), plan?.weekdays);
      slots.set(date, (slots.get(date) ?? 0) + 1);
      return {passageId: schedule.passageId, from: schedule.dueDate, to: date};
    });

  if (!proposal.length) return {root, moved: 0, firstDate: ''};
  return {root: applyCatchUp(root, proposal, now), moved: proposal.length, firstDate: proposal[0].to};
}
