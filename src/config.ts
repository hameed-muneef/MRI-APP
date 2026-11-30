// Full local-storage mobile app mode: all user data, preferences, reminders,
// notifications, Quran progress, and offline packs live strictly on-device.
export const LOCAL_ONLY = true;
// الاشتراك على أندرويد (Google Play Billing). مغلق افتراضيًا: لا يُقفل شيء حتى يُبنى التطبيق بـ
// VITE_SUBSCRIPTIONS_ENABLED=true بعد إنشاء المنتجات في Play Console ومراجعة التراخيص.
export const SUBSCRIPTIONS_ENABLED = import.meta.env.VITE_SUBSCRIPTIONS_ENABLED === 'true';
