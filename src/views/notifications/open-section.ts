// src/views/notifications/open-section.ts
// مفاتيح ودوال «افتح قسم التنبيهات» — كانت معرّفة جوه NotificationSettings.tsx،
// وأي ملف بيعمل import لـrequestNotificationSection كان بيسحب شاشة الإعدادات وكل
// لوحات التنبيهات (~170 kB) للـentry chunk. الفصل هنا بيخلي الـimport خفيف.
export const OPEN_SECTION_KEY = 'rabbani-open-notif-section';
export const OPEN_SECTION_EVENT = 'rabbani:open-notif-section';
export type OpenSection = 'prayer' | 'reminders' | 'tasks';

export function requestNotificationSection(section: OpenSection): void {
  try {
    sessionStorage.setItem(OPEN_SECTION_KEY, section);
  } catch {/* تجاهل */}
  if (typeof window !== 'undefined') {
    window.dispatchEvent(new CustomEvent(OPEN_SECTION_EVENT, {detail: section}));
  }
}

/** يقرأ القسم المطلوب بدون استهلاكه — آمن لو اتركّب المكوّن أكتر من مرة (StrictMode/إعادة تركيب). */
export function peekOpenSection(): OpenSection | null {
  try {
    return sessionStorage.getItem(OPEN_SECTION_KEY) as OpenSection | null;
  } catch {
    return null;
  }
}

export function consumeOpenSection(): OpenSection | null {
  try {
    const value = sessionStorage.getItem(OPEN_SECTION_KEY) as OpenSection | null;
    if (value) sessionStorage.removeItem(OPEN_SECTION_KEY);
    return value;
  } catch {
    return null;
  }
}
