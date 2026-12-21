/** Default slot for a new reminder: the next full hour (rolls to tomorrow after 23:00). */
export function nextHourSlot(now: Date = new Date()): {date: string; time: string} {
  const t = new Date(now.getFullYear(), now.getMonth(), now.getDate(), now.getHours() + 1, 0, 0, 0);
  const p = (n: number) => String(n).padStart(2, '0');
  return {
    date: `${t.getFullYear()}-${p(t.getMonth() + 1)}-${p(t.getDate())}`,
    time: `${p(t.getHours())}:00`,
  };
}
