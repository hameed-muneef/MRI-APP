// English labels for the app's own seeded items (default tasks and wirds).
// Keyed by the stable built-in id, never by the Arabic text, so user-created items that
// happen to share a title are left exactly as the user wrote them.
const BUILTIN_TITLES: Readonly<Record<string, string>> = {
  d1: 'Recite what is easy from the Quran',
  d2: 'Morning Adhkar',
  d3: 'Family time',
  w1: 'Visit or call a relative',
  m1: 'Review this month\u2019s goals',
  z1: 'Istighfar',
  z2: 'Salawat on the Prophet \u{FDFA}',
};

export function builtinTitle(id: string | undefined, title: string, isEn: boolean): string {
  if (!isEn || !id) return title;
  return BUILTIN_TITLES[id] ?? title;
}
