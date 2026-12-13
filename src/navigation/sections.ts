// مصدر واحد للتنقل (PR-14): كل قسم يُعرَّف هنا مرة واحدة — اسمه الكامل، اسمه
// القصير الثابت للشريط، أيقونته، والوجوه التي تُعدّه نشطًا. الشريط الجانبي
// والشريط السفلي كلاهما عرض لهذه القائمة، فلا يمكن أن يختلفا بعد اليوم.
import {
  BookMarked, CalendarDays, Compass, Heart, Home, MapPin, MonitorPlay, Sparkles, Trophy,
  type LucideIcon,
} from 'lucide-react';
import type {View} from '../app-state';

export type NavSection = {
  /** الوجهة عند الضغط. */
  id: View;
  /** الاسم الكامل: الشريط الجانبي والعنوان. */
  label: string;
  /** English full label for sidebar and titles. */
  labelEn: string;
  /** الاسم القصير الثابت: الشريط السفلي. */
  shortLabel: string;
  /** English compact label for bottom navigation. */
  shortLabelEn: string;
  icon: LucideIcon;
  /** قيمة data-section المحفوظة في التنسيقات. */
  section: string;
  /** الوجوه التي تُبرز هذا القسم كنشط. */
  activeOn: View[];
  /** يظهر في شريط التنقل السفلي على الهاتف. */
  mobile: boolean;
};

/** وجوه «حياتي مع الله» التي يُعدّ أيٌّ منها القسم نشطًا. */
export const DAILY_SUITE_VIEWS: View[] = ['tasks', 'day', 'week', 'month', 'goals'];

export const NAV_SECTIONS: NavSection[] = [
  {id: 'home', label: 'الرئيسية', labelEn: 'Home', shortLabel: 'الرئيسية', shortLabelEn: 'Home', icon: Home, section: 'home', activeOn: ['home'], mobile: true},
  {id: 'day', label: 'حياتي مع الله', labelEn: 'Daily Life', shortLabel: 'حياتي', shortLabelEn: 'Daily', icon: CalendarDays, section: 'daily', activeOn: DAILY_SUITE_VIEWS, mobile: false},
  {id: 'coach', label: 'المدرّب الذكي', labelEn: 'Smart Coach', shortLabel: 'المدرّب', shortLabelEn: 'Coach', icon: Sparkles, section: 'daily', activeOn: ['coach'], mobile: false},
  {id: 'quran', label: 'القرآن والسنة', labelEn: 'Quran & Sunnah', shortLabel: 'القرآن', shortLabelEn: 'Quran', icon: BookMarked, section: 'quran', activeOn: ['quran'], mobile: true},
  {id: 'achievement', label: 'الإنجاز', labelEn: 'Progress', shortLabel: 'الإنجاز', shortLabelEn: 'Progress', icon: Trophy, section: 'journey', activeOn: ['achievement'], mobile: false},
  {id: 'haramain', label: 'من الحرمين الشريفين', labelEn: 'Haramain Live', shortLabel: 'الحرمين', shortLabelEn: 'Haramain', icon: MonitorPlay, section: 'haramain', activeOn: ['haramain'], mobile: true},
  {id: 'qibla', label: 'اتجاه القبلة', labelEn: 'Qibla Direction', shortLabel: 'القبلة', shortLabelEn: 'Qibla', icon: Compass, section: 'qibla', activeOn: ['qibla'], mobile: true},
  {id: 'mosques', label: 'المساجد القريبة', labelEn: 'Nearby Mosques', shortLabel: 'المساجد', shortLabelEn: 'Mosques', icon: MapPin, section: 'mosques', activeOn: ['mosques'], mobile: true},
  {id: 'reflect', label: 'حاسب نفسك', labelEn: 'Self-Reflection', shortLabel: 'المحاسبة', shortLabelEn: 'Reflect', icon: Heart, section: 'accountability', activeOn: ['reflect', 'wird'], mobile: false},
];

/** الأقسام التي تظهر في الشريط السفلي. */
export const MOBILE_SECTIONS: NavSection[] = NAV_SECTIONS.filter(item => item.mobile);

export const inDailySuite = (view: View) => DAILY_SUITE_VIEWS.includes(view);

export const isSectionActive = (section: NavSection, view: View) => section.activeOn.includes(view);

/** اسم القسم الكامل لأي وجه، مشتقًا من نفس المصدر. */
export const sectionLabel = (view: View, locale: 'ar' | 'en' = 'ar'): string | undefined => {
  const found = NAV_SECTIONS.find(item => item.activeOn.includes(view));
  if (!found) return undefined;
  return locale === 'en' ? found.labelEn : found.label;
};
