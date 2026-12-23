import { SONIA_SETTINGS, type SoniaSettings } from '../config';
import { DateMath } from './DateMath';
import type { GrowthKeeper } from './GrowthKeeper';
import type { Clock, Day, Library } from './model';

/** 서가 하나의 한 주 변화 */
export interface ShelfNews {
  shelfId: string;
  name: string;
  levelBefore: number;
  levelAfter: number;
  sizeBefore: number;
  sizeAfter: number;
  stampsThisWeek: number;
  /** 이 기간에 새로 들인 서가 */
  isNew: boolean;
}

/** 도서관 소식 한 장 (S11) */
export interface LibraryNewsReport {
  /** 'week' = 지난 한 주(요일마다 오는 소식) · 'soFar' = 이번 주 지금까지(첫 소식 전에 열어 볼 때) */
  span: 'week' | 'soFar';
  /** 소식이 온 주가 시작한 날 (읽음 표시에 씀) */
  weekOf: Day;
  from: Day;
  to: Day;
  tasksDone: number;
  itemsFinished: number;
  absorbed: number;
  stamps: number;
  /** 도장이 하나도 없던 주 ("조용한 한 주였어요"라고 담담하게) */
  quietWeek: boolean;
  shelves: ShelfNews[];
  darkShelves: { shelfId: string; name: string; daysQuiet: number }[];
  longWaiting: { itemId: string; title: string; skips: number; addedAt: Day; shelfName: string | null }[];
  /** 지도 비교용: 기간이 시작하기 전의 도서관 · 끝난 때의 도서관 */
  libraryBefore: Library;
  libraryAfter: Library;
}

/**
 * 도서관 소식 (S11, R23, 12/23 V2): 일주일 요약. 해야 하는 과정이 아니라 읽기만 해도 되는 소식입니다.
 *
 * - 소식은 정해진 요일마다 옵니다. 요일은 설정(Library.newsWeekday)이고, 없으면 도서관을 처음 연 날의 요일입니다.
 * - 그 요일이 되면 "지난 7일"의 소식이 오고, 사서가 한 번 알립니다(읽으면 그 주에는 다시 알리지 않음).
 * - 첫 소식이 오기 전에도 열어 볼 수 있게 "이번 주 지금까지"를 만들 수 있습니다 (테스트에서 바로 보려고).
 * - 지난주 지도는 따로 저장하지 않고, 도장마다 붙은 날짜로 "그때의 도서관"을 되살려 만듭니다.
 * - 줄어든 것을 탓하지 않습니다: 숫자는 해낸 것만 세고, 아무것도 없던 주는 quietWeek로만 알립니다.
 */
export class LibraryNews {
  constructor(
    private readonly clock: Pick<Clock, 'today'>,
    private readonly growth: GrowthKeeper,
    private readonly settings: SoniaSettings = SONIA_SETTINGS,
  ) {}

  /** 소식이 오는 요일 (0 = 일요일) */
  weekdayFor(library: Library): number {
    return library.newsWeekday ?? DateMath.weekdayOf(library.createdAt);
  }

  /** 오늘이 속한 소식 주가 시작한 날 (소식 요일 중 오늘이거나 가장 가까운 지난날) */
  weekStartOn(library: Library, day: Day): Day {
    const back = (DateMath.weekdayOf(day) - this.weekdayFor(library) + 7) % 7;
    return DateMath.addDays(day, -back);
  }

  /** 사서가 "이번 주 소식이 왔어요"라고 알릴 때인지: 도서관을 연 뒤 소식 요일이 한 번 지났고, 그 주 소식을 아직 읽지 않음 */
  isNewsWaiting(library: Library): boolean {
    const weekOf = this.weekStartOn(library, this.clock.today());
    return weekOf > library.createdAt && library.newsReadForWeekOf !== weekOf;
  }

  /** 지금 열어 볼 소식: 한 주가 지났으면 지난 한 주, 아직이면 이번 주 지금까지 */
  latest(library: Library): LibraryNewsReport {
    const today = this.clock.today();
    const weekOf = this.weekStartOn(library, today);
    if (weekOf > library.createdAt) {
      const from = [DateMath.addDays(weekOf, -7), library.createdAt].sort().at(-1)!;
      return this.report(library, 'week', weekOf, from, DateMath.addDays(weekOf, -1));
    }
    return this.report(library, 'soFar', weekOf, library.createdAt, today);
  }

  /** 다음 소식이 오는 날 */
  nextNewsDay(library: Library): Day {
    return DateMath.addDays(this.weekStartOn(library, this.clock.today()), 7);
  }

  /** day가 끝난 때의 도서관 (그날까지 찍힌 도장 · 들인 서가 · 꽂힌 책만) */
  libraryAsOf(library: Library, day: Day): Library {
    return {
      ...library,
      shelves: library.shelves.filter((shelf) => shelf.createdAt <= day),
      stamps: library.stamps.filter((stamp) => stamp.at <= day),
      items: library.items.map((item) => (item.where === 'shelf' && item.shelvedAt && item.shelvedAt > day ? { ...item, where: 'new' as const } : item)),
    };
  }

  private report(library: Library, span: LibraryNewsReport['span'], weekOf: Day, from: Day, to: Day): LibraryNewsReport {
    const inPeriod = library.stamps.filter((stamp) => stamp.at >= from && stamp.at <= to);
    // 시작 전 지도: 도장은 시작 전날까지, 서가는 시작한 날에 있던 것까지 (첫 주에 처음 고른 서가도 보이게)
    const libraryBefore = { ...this.libraryAsOf(library, DateMath.addDays(from, -1)), shelves: library.shelves.filter((shelf) => shelf.createdAt <= from) };
    const libraryAfter = this.libraryAsOf(library, to);
    const shelves: ShelfNews[] = libraryAfter.shelves
      .filter((shelf) => !shelf.stored)
      .map((shelf) => {
        const before = library.stamps.filter((stamp) => stamp.shelfId === shelf.id && stamp.at < from).length;
        const thisWeek = inPeriod.filter((stamp) => stamp.shelfId === shelf.id).length;
        return {
          shelfId: shelf.id,
          name: shelf.name,
          levelBefore: this.growth.shelfLevelFor(before),
          levelAfter: this.growth.shelfLevelFor(before + thisWeek),
          sizeBefore: this.growth.shelfSizeFor(before),
          sizeAfter: this.growth.shelfSizeFor(before + thisWeek),
          stampsThisWeek: thisWeek,
          // 처음 만들 때 고른 서가는 "새로 들임"이 아님 (도서관을 연 날 뒤에 들인 서가만)
          isNew: shelf.createdAt >= from && shelf.createdAt > library.createdAt,
        };
      })
      // 많이 자란 서가부터
      .sort((a, b) => b.stampsThisWeek - a.stampsThisWeek);
    const darkShelves = library.shelves
      .filter((shelf) => !shelf.stored && !this.growth.isShelfLit(library, shelf.id))
      .map((shelf) => ({ shelfId: shelf.id, name: shelf.name, daysQuiet: this.growth.daysSinceShelfActive(library, shelf.id) }));
    const today = this.clock.today();
    const longWaiting = library.items
      .filter((item) => item.where === 'new')
      .map((item) => ({ item, skips: library.recommendations.skipCounts[item.id] ?? 0 }))
      .filter(({ item, skips }) => skips > 0 || DateMath.daysBetween(item.addedAt, today) >= this.settings.newsLongWaitingDays)
      // 많이 넘긴 것부터, 같으면 오래 남은 것부터
      .sort((a, b) => b.skips - a.skips || a.item.addedAt.localeCompare(b.item.addedAt))
      .slice(0, this.settings.newsLongWaitingCount)
      .map(({ item, skips }) => ({
        itemId: item.id,
        title: item.title,
        skips,
        addedAt: item.addedAt,
        shelfName: library.shelves.find((shelf) => shelf.id === item.shelfId)?.name ?? null,
      }));
    return {
      span,
      weekOf,
      from,
      to,
      tasksDone: inPeriod.filter((stamp) => stamp.kind === 'big' || stamp.kind === 'small').length,
      itemsFinished: inPeriod.filter((stamp) => stamp.kind === 'done').length,
      absorbed: inPeriod.filter((stamp) => stamp.kind === 'absorb').length,
      stamps: inPeriod.length,
      quietWeek: inPeriod.length === 0,
      shelves,
      darkShelves,
      longWaiting,
      libraryBefore,
      libraryAfter,
    };
  }
}
