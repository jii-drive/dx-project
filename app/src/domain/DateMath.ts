import type { Day } from './model';

/**
 * 날짜 계산 ('YYYY-MM-DD' 문자열끼리).
 * "지금"은 여기서 구하지 않고 Clock이 알려 준 날을 받습니다 → 시험에서 날짜를 마음대로 정할 수 있음.
 */
export class DateMath {
  /** Date를 사용자 시간대 기준 'YYYY-MM-DD'로 */
  static toDay(date: Date): Day {
    const twoDigits = (n: number) => String(n).padStart(2, '0');
    return `${date.getFullYear()}-${twoDigits(date.getMonth() + 1)}-${twoDigits(date.getDate())}`;
  }

  static addDays(day: Day, days: number): Day {
    const [year, month, date] = day.split('-').map(Number);
    return DateMath.toDay(new Date(year, month - 1, date + days));
  }

  /** 그날의 요일 (0 = 일요일 ~ 6 = 토요일) */
  static weekdayOf(day: Day): number {
    const [year, month, date] = day.split('-').map(Number);
    return new Date(year, month - 1, date).getDay();
  }

  /** later - earlier 가 며칠인지 */
  static daysBetween(earlier: Day, later: Day): number {
    const [y1, m1, d1] = earlier.split('-').map(Number);
    const [y2, m2, d2] = later.split('-').map(Number);
    const oneDayMs = 86_400_000;
    return Math.round((Date.UTC(y2, m2 - 1, d2) - Date.UTC(y1, m1 - 1, d1)) / oneDayMs);
  }

  /** 화면에 보일 '12/25' 모양 */
  static shortLabel(day: Day): string {
    const [, month, date] = day.split('-').map(Number);
    return `${month}/${date}`;
  }
}
