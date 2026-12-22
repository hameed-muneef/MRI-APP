// تصفية صفوف لوحة الإشعارات كما تُعرض على الشاشة.
// المسار السحابي يصفّي غير المقروء على الخادم عند التحميل فقط، فكان الصف يبقى
// ظاهرًا بعد تعليمه مقروءًا. تُطبَّق التصفية نفسها على ما في اليد.

export function filterUnread<T extends {read_at?: string | null}>(rows: T[], unreadOnly: boolean): T[] {
  return unreadOnly ? rows.filter(row => !row.read_at) : rows;
}
