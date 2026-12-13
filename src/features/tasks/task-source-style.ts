import {
  BookOpen,
  Calendar,
  CalendarDays,
  CalendarRange,
  Target,
  Wind,
  type LucideIcon,
} from 'lucide-react';
import type {Period} from '../../app-state';

export type TaskSourceKind = 'daily' | 'weekly' | 'monthly' | 'goal' | 'wird' | 'quran';

export type TaskSourceInput = {
  id?: string;
  period?: Period | string;
  sourceLabel?: string;
  goalId?: string;
  dayPlanSlot?: string;
  hifz?: unknown;
  plan?: unknown;
  isWird?: boolean;
};

/**
 * Resolves the canonical visual source kind for any agenda/home item so every
 * task displays a consistent, calm side accent bar and icon across the app.
 */
export function resolveTaskSourceKind(item: TaskSourceInput): TaskSourceKind {
  const id = item.id ?? '';
  const src = (item.sourceLabel ?? '').trim();

  if (item.isWird || id.startsWith('wird:') || id.startsWith('wird-task-') || src.startsWith('ورد')) {
    return 'wird';
  }
  if (
    item.hifz ||
    item.plan ||
    id.startsWith('quran:') ||
    id.startsWith('hifz:') ||
    src.includes('القرآن') ||
    src.includes('الحفظ') ||
    src.includes('التسميع') ||
    src.includes('مراجعة')
  ) {
    return 'quran';
  }
  if (item.goalId || id.startsWith('goal:') || id.startsWith('goal-pull:') || src.includes('المؤمن القوي')) {
    return 'goal';
  }
  if (item.dayPlanSlot || id.startsWith('dayplan:') || id.startsWith('plan:') || src === 'يومي مع الله') {
    return 'daily';
  }
  if (src === 'أسبوعي مع الله' || item.period === 'weekly') {
    return 'weekly';
  }
  if (src === 'شهري مع الله' || item.period === 'monthly') {
    return 'monthly';
  }
  return 'daily';
}

export const TASK_SOURCE_ICON: Record<TaskSourceKind, LucideIcon> = {
  daily: CalendarDays,
  weekly: CalendarRange,
  monthly: Calendar,
  goal: Target,
  wird: Wind,
  quran: BookOpen,
};

export const TASK_SOURCE_SHORT_LABEL: Record<TaskSourceKind, {ar: string; en: string}> = {
  daily: {ar: 'يومي مع الله', en: 'My Day'},
  weekly: {ar: 'أسبوعي مع الله', en: 'Weekly'},
  monthly: {ar: 'شهري مع الله', en: 'Monthly'},
  goal: {ar: 'المؤمن القوي', en: 'Goal'},
  wird: {ar: 'الأوراد والذكر', en: 'Wird'},
  quran: {ar: 'القرآن والحفظ', en: 'Quran'},
};
