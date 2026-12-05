// مصدر واحد للتنقل (PR-14): كل قسم يُعرَّف هنا مرة واحدة — اسمه الكامل، اسمه
// القصير الثابت للشريط، أيقونته، والوجوه التي تُعدّه نشطًا. الشريط الجانبي
// والشريط السفلي كلاهما عرض لهذه القائمة، فلا يمكن أن يختلفا بعد اليوم.
import {
  BookMarked, CalendarDays, Compass, Heart, Home, MapPin, MonitorPlay, Trophy,
  type LucideIcon,
} from 'lucide-react';
import type {View} from '../app-state';

export type NavSection = {
  /** الوجهة عند الضغط. */
  id: View;
  /** الاسم الكامل: الشريط الجانبي والعنوان. */
  label: string;
  /** الاسم القصير الثابت: الشريط السفلي. */
  shortLabel: string;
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
  {id: 'home', label: 'الرئيسية', shortLabel: 'الرئيسية', icon: Home, section: 'home', activeOn: ['home'], mobile: true},
  {id: 'day', label: 'حياتي مع الله', shortLabel: 'حياتي', icon: CalendarDays, section: 'daily', activeOn: DAILY_SUITE_VIEWS, mobile: false},
  {id: 'quran', label: 'القرآن والسنة', shortLabel: 'القرآن', icon: BookMarked, section: 'quran', activeOn: ['quran'], mobile: true},
  {id: 'achievement', label: 'الإنجاز', shortLabel: 'الإنجاز', icon: Trophy, section: 'journey', activeOn: ['achievement'], mobile: false},
  {id: 'haramain', label: 'من الحرمين الشريفين', shortLabel: 'الحرمين', icon: MonitorPlay, section: 'haramain', activeOn: ['haramain'], mobile: true},
  {id: 'qibla', label: 'اتجاه القبلة', shortLabel: 'القبلة', icon: Compass, section: 'qibla', activeOn: ['qibla'], mobile: true},
  {id: 'mosques', label: 'المساجد القريبة', shortLabel: 'المساجد', icon: MapPin, section: 'mosques', activeOn: ['mosques'], mobile: true},
  {id: 'reflect', label: 'حاسب نفسك', shortLabel: 'المحاسبة', icon: Heart, section: 'accountability', activeOn: ['reflect', 'wird'], mobile: false},
];

/** الأقسام التي تظهر في الشريط السفلي. */
export const MOBILE_SECTIONS: NavSection[] = NAV_SECTIONS.filter(item => item.mobile);

export const inDailySuite = (view: View) => DAILY_SUITE_VIEWS.includes(view);

export const isSectionActive = (section: NavSection, view: View) => section.activeOn.includes(view);

/** اسم القسم الكامل لأي وجه، مشتقًا من نفس المصدر. */
export const sectionLabel = (view: View): string | undefined =>
  NAV_SECTIONS.find(item => item.activeOn.includes(view))?.label;
