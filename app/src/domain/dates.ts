import type { Day } from './schema';

/** Date를 사용자 기준 날짜 'YYYY-MM-DD'로. (지금 시각은 부르는 쪽이 넘겨줍니다) */
export function toDay(d: Date): Day {
  const p = (n: number) => String(n).padStart(2, '0');
  return `${d.getFullYear()}-${p(d.getMonth() + 1)}-${p(d.getDate())}`;
}

export function addDays(day: Day, n: number): Day {
  const [y, m, d] = day.split('-').map(Number);
  const t = new Date(y, m - 1, d + n);
  return toDay(t);
}

/** b - a (날 수) */
export function daysBetween(a: Day, b: Day): number {
  const [y1, m1, d1] = a.split('-').map(Number);
  const [y2, m2, d2] = b.split('-').map(Number);
  return Math.round((Date.UTC(y2, m2 - 1, d2) - Date.UTC(y1, m1 - 1, d1)) / 86400000);
}

/** '12/25' 모양 */
export function dayLabel(day: Day): string {
  const [, m, d] = day.split('-').map(Number);
  return `${m}/${d}`;
}
