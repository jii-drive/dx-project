import { WHEN_CHOICES } from '../config';
import { DateMath } from './DateMath';
import type { Day } from './model';

/**
 * "언제 할까요?" 규칙 (순수 코드, 12/23 기획자 결정, docs/grip T7).
 *
 * 브라우저 알림은 두지 않습니다. 대신 고른 때가 되면 사서가 그 할 일을 오늘 추천의 맨 앞에 올립니다.
 * 그래서 보기마다 "언제부터 오늘 추천에 올릴지(dueOn)"를 고를 때 한 번 계산해 할 일에 적어 둡니다.
 * - 날짜로 바꿀 수 없는 보기(마감 전)는 적어 두기만 하고 추천 순서는 바꾸지 않습니다.
 * - 장소 보기("그 근처에 갈 때")는 위치 기능이 없어 지킬 수 없는 약속이라 보기에서 뺐습니다.
 *   예전에 고른 값은 그대로 보이고, 적어 두기만 합니다.
 */
export class WhenToDo {
  /** 고를 수 있는 보기 (화면 문구는 config의 WHEN_CHOICES에서 바꿈) */
  static readonly choices = WHEN_CHOICES;

  /** 이 보기를 오늘(today) 골랐다면, 언제부터 오늘 추천에 올릴지. 날짜로 바꿀 수 없으면 undefined */
  static dueDayFor(when: string, today: Day): Day | undefined {
    const weekday = WhenToDo.weekdayOf(today); // 0 일요일 ~ 6 토요일
    switch (when) {
      case '오늘 저녁':
        return today;
      case '내일':
        return DateMath.addDays(today, 1);
      case '이번 주말':
        // 토 · 일에 고르면 그날, 평일이면 다가오는 토요일
        return weekday === 0 || weekday === 6 ? today : DateMath.addDays(today, 6 - weekday);
      case '평일 아침':
        // 평일에 고르면 다음 날 아침(다음 평일), 주말이면 월요일
        if (weekday === 5) return DateMath.addDays(today, 3);
        if (weekday === 6) return DateMath.addDays(today, 2);
        return DateMath.addDays(today, 1);
      default:
        return undefined;
    }
  }

  /** 오늘 추천에 올릴 때가 되었는지 (지났어도 해내기 전까지는 계속 앞에 둠) */
  static isDue(dueOn: Day | undefined, today: Day): boolean {
    return !!dueOn && dueOn <= today;
  }

  /** 할 때를 고른 뒤 보여 줄 말 */
  static confirmationFor(when: string, dueOn: Day | undefined, today: Day): string {
    if (!when) return '할 때를 비워 두었어요.';
    if (!dueOn) return `${when}에 할게요. 적어 둘게요.`;
    return dueOn <= today ? `${when}에 할게요. 오늘의 추천 맨 앞에 올려 둘게요.` : `${when}에 할게요. ${DateMath.shortLabel(dueOn)}에 오늘의 추천에 올려 드릴게요.`;
  }

  private static weekdayOf(day: Day): number {
    const [year, month, date] = day.split('-').map(Number);
    return new Date(Date.UTC(year, month - 1, date)).getUTCDay();
  }
}
