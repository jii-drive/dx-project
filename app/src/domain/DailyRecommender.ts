import { SONIA_SETTINGS, type SoniaSettings } from '../config';
import { DateMath } from './DateMath';
import { LibraryLookup } from './LibraryLookup';
import { WhenToDo } from './WhenToDo';
import type { Clock, Day, Library, RecommendationState } from './model';

/**
 * 오늘 추천 (07 R3 · R12): 새로운 도서에서 하루 몇 개만 골라 "다시 고르는 피로"를 덜어 줍니다.
 *
 * 추천 하나를 가리키는 key: 지식이면 자료 id, 할 일이면 '자료 id:남은 첫 할 일 번호'.
 * - 다른 거: 오늘만 넘김. 다음 날부터 다시 후보. 넘긴 횟수 +1
 * - 나중에: daysToPostpone 뒤까지 고르지 않음. 그날이 되면 맨 먼저 다시 고름
 * - 넘긴 횟수가 skipsBeforeAsking에 닿으면 "아직 볼 거예요?"를 물음 (벌칙 없음)
 * - "언제 할까요?"에서 고른 때가 된 할 일은 다른 후보보다 앞에 고름 (12/23, docs/grip T7 · WhenToDo)
 */
export class DailyRecommender {
  constructor(
    private readonly clock: Clock,
    private readonly settings: SoniaSettings = SONIA_SETTINGS,
  ) {}

  static itemIdOf(key: string): string {
    return key.split(':')[0];
  }

  /** key가 할 일을 가리키면 할 일 번호, 지식이면 -1 */
  static taskIndexOf(key: string): number {
    const [, index] = key.split(':');
    return index === undefined ? -1 : Number(index);
  }

  /** 추천할 수 있는 모든 것 (못 읽은 링크는 빼고) */
  allCandidates(library: Library): string[] {
    const keys: string[] = [];
    for (const item of LibraryLookup.itemsWaitingInNewBooks(library)) {
      if (item.unreadable) continue;
      if (item.branch === 'know') keys.push(item.id);
      else {
        // 자료마다 할 일 하나만 후보로: 할 때가 된 할 일이 있으면 그것, 없으면 남은 첫 할 일
        const today = this.clock.today();
        const dueTask = item.tasks.findIndex((task) => !task.done && WhenToDo.isDue(task.dueOn, today));
        const nextTask = dueTask >= 0 ? dueTask : item.tasks.findIndex((task) => !task.done);
        if (nextTask >= 0) keys.push(`${item.id}:${nextTask}`);
      }
    }
    // 할 때가 된 할 일을 앞으로 (같은 무리 안에서는 원래 순서 유지)
    return [...keys.filter((key) => this.isDueToday(library, key)), ...keys.filter((key) => !this.isDueToday(library, key))];
  }

  /** 이 추천이 아직 유효한가 (자료가 남아 있고, 할 일이면 아직 안 해냈는지) */
  isStillRecommendable(library: Library, key: string): boolean {
    const item = LibraryLookup.findItem(library, DailyRecommender.itemIdOf(key));
    if (!item || item.where !== 'new' || item.unreadable) return false;
    const taskIndex = DailyRecommender.taskIndexOf(key);
    return taskIndex < 0 ? item.branch === 'know' : !!item.tasks[taskIndex] && !item.tasks[taskIndex].done;
  }

  /** 오늘 새로 고를 수 있는 후보 (이미 고른 것 · 오늘 넘긴 것 · 미룬 것 빼고) */
  freshCandidates(library: Library): string[] {
    const recs = library.recommendations;
    return this.allCandidates(library).filter((key) => !recs.picks.includes(key) && !recs.skippedToday.includes(key) && !this.isPostponed(recs, key));
  }

  /**
   * 열 때마다 · 무언가 바뀔 때마다 부릅니다.
   * 날이 바뀌었으면 어제의 추천과 "오늘 넘긴 것"을 비우고, 미룬 날이 된 것을 맨 먼저 고른 뒤 나머지를 채웁니다.
   * 같은 날이면 유효하지 않은 추천만 빼고 빈자리를 채웁니다.
   */
  refreshForToday(library: Library): { library: Library; returnedFromPostponed: string[] } {
    const today = this.clock.today();
    if (library.recommendations.day === today) return { library: this.fillEmptySlots(library), returnedFromPostponed: [] };
    const recs = library.recommendations;
    const dueToday = recs.postponed.filter((p) => p.until <= today && this.isStillRecommendable(library, p.key)).map((p) => p.key);
    const startOfDay: RecommendationState = {
      ...recs,
      day: today,
      skippedToday: [],
      postponed: recs.postponed.filter((p) => p.until > today),
      picks: dueToday.slice(0, this.settings.recommendationsPerDay),
      updatedAt: this.clock.now(),
    };
    return { library: this.fillEmptySlots({ ...library, recommendations: startOfDay }), returnedFromPostponed: startOfDay.picks };
  }

  /** 다른 거: 오늘만 넘기고 다른 후보로 바꿉니다 */
  skipForToday(library: Library, key: string): { library: Library; replacement: string | null; shouldAskIfStillWanted: boolean } {
    const itemId = DailyRecommender.itemIdOf(key);
    const recs = library.recommendations;
    const skipCounts = { ...recs.skipCounts, [itemId]: (recs.skipCounts[itemId] ?? 0) + 1 };
    const withSkip: Library = { ...library, recommendations: { ...recs, skipCounts, skippedToday: [...recs.skippedToday, key] } };
    const replacement = this.freshCandidates(withSkip)[0] ?? null;
    const picks = replacement ? withSkip.recommendations.picks.map((k) => (k === key ? replacement : k)) : withSkip.recommendations.picks.filter((k) => k !== key);
    return {
      library: this.withRecommendations(withSkip, { picks }),
      replacement,
      shouldAskIfStillWanted: skipCounts[itemId] >= this.settings.skipsBeforeAsking,
    };
  }

  /** 나중에: 며칠 뒤까지 추천하지 않습니다 */
  postpone(library: Library, key: string): { library: Library; until: Day } {
    const until = DateMath.addDays(this.clock.today(), this.settings.daysToPostpone);
    const recs = library.recommendations;
    return {
      library: this.withRecommendations(library, {
        picks: recs.picks.filter((k) => k !== key),
        postponed: [...recs.postponed.filter((p) => p.key !== key), { key, until }],
      }),
      until,
    };
  }

  /** "아직 볼게요": 넘긴 횟수를 0으로 */
  keepWatching(library: Library, itemId: string): Library {
    return this.withRecommendations(library, { skipCounts: { ...library.recommendations.skipCounts, [itemId]: 0 } });
  }

  /** 하나 더 골라 줘요: 새 후보가 없으면 오늘 넘긴 것도 다시 후보 */
  pickOneMore(library: Library): { library: Library; picked: string | null } {
    const recs = library.recommendations;
    const picked =
      this.freshCandidates(library)[0] ??
      this.allCandidates(library).find((key) => !recs.picks.includes(key) && !this.isPostponed(recs, key)) ??
      null;
    if (!picked) return { library, picked: null };
    return {
      library: this.withRecommendations(library, { picks: [...recs.picks, picked], skippedToday: recs.skippedToday.filter((k) => k !== picked) }),
      picked,
    };
  }

  /** 자료가 미뤄져 있다면 다시 추천할 날 */
  postponedUntil(library: Library, itemId: string): Day | undefined {
    const today = this.clock.today();
    return library.recommendations.postponed
      .filter((p) => DailyRecommender.itemIdOf(p.key) === itemId && p.until > today)
      .map((p) => p.until)
      .sort()[0];
  }

  // ── 안에서만 쓰는 도우미 ──────────────────────────────────

  /** 이 추천이 "언제 할까요?"에서 고른 때가 된 할 일인지 */
  isDueToday(library: Library, key: string): boolean {
    const taskIndex = DailyRecommender.taskIndexOf(key);
    if (taskIndex < 0) return false;
    const task = LibraryLookup.findItem(library, DailyRecommender.itemIdOf(key))?.tasks[taskIndex];
    return !!task && !task.done && WhenToDo.isDue(task.dueOn, this.clock.today());
  }

  private isPostponed(recs: RecommendationState, key: string): boolean {
    const today = this.clock.today();
    return recs.postponed.some((p) => p.key === key && p.until > today);
  }

  /** 유효하지 않은 추천을 빼고, 하루 개수까지 새 후보로 채웁니다 */
  private fillEmptySlots(library: Library): Library {
    const stillValid = library.recommendations.picks.filter((key) => this.isStillRecommendable(library, key));
    // 할 때가 된 할 일은 오늘 넘기거나 미루지 않은 한, 자리가 차 있어도 맨 앞에 끼워 넣음 (하루 개수는 지킴)
    const dueNotPicked = this.freshCandidates({ ...library, recommendations: { ...library.recommendations, picks: stillValid } }).filter((key) => this.isDueToday(library, key));
    const withDueFirst = [...dueNotPicked, ...stillValid].slice(0, Math.max(this.settings.recommendationsPerDay, dueNotPicked.length));
    let updated = { ...library, recommendations: { ...library.recommendations, picks: withDueFirst } };
    for (const key of this.freshCandidates(updated)) {
      if (updated.recommendations.picks.length >= this.settings.recommendationsPerDay) break;
      updated = { ...updated, recommendations: { ...updated.recommendations, picks: [...updated.recommendations.picks, key] } };
    }
    const changed = updated.recommendations.picks.join() !== library.recommendations.picks.join();
    return changed ? this.withRecommendations(updated, {}) : updated;
  }

  /** 추천 상태를 바꾸고 "고친 시각"을 찍습니다 */
  private withRecommendations(library: Library, changes: Partial<RecommendationState>): Library {
    return { ...library, recommendations: { ...library.recommendations, ...changes, updatedAt: this.clock.now() } };
  }
}
