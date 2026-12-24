import type { Item, Library, RemovedItem, Shelf, ShelfAsks, Stamp } from './model';

/** 합친 결과와, 사서가 알려 줄 수 있는 요약 */
export interface MergeResult {
  library: Library;
  /** 한쪽에만 있던 자료가 다른 쪽으로 들어온 수 */
  itemsOnlyInOther: number;
  /** 다른 기기에서 방출해 이쪽에서도 지운 수 */
  itemsRemovedByOther: number;
}

/**
 * 두 기기(또는 브라우저와 서버)의 도서관을 자동으로 합칩니다 (docs/sync-design.md 3절).
 *
 * | 대상 | 규칙 |
 * | 자료 · 서가 | 같은 id끼리는 updatedAt이 더 늦은 쪽. 한쪽에만 있으면 그대로 |
 * | 방출 기록 | 양쪽 모두 합침. 지운 시각이 자료의 마지막 고침보다 늦으면 그 자료를 지움 |
 * | 도장 | id로 모두 합침 (도장은 줄지 않는다는 성장 규칙) |
 * | 오늘 추천 | updatedAt이 늦은 쪽. 지금 없는 자료를 가리키는 추천은 뺌 |
 * | 도서관 설정 | settingsUpdatedAt이 늦은 쪽. 마지막 백업일은 더 늦은 날 |
 *
 * 순수 코드라 브라우저 · 서버 어디서나 같은 결과가 나옵니다.
 * 같은 두 도서관을 어느 순서로 넣어도 내용이 같도록(교환법칙) 만들어, 기기마다 결과가 갈리지 않게 합니다.
 */
export class LibraryMerger {
  /**
   * 두 도서관의 내용이 같은가. 객체의 키 순서가 달라도 같게 보도록 키를 정렬해 비교합니다.
   * (합친 결과가 서버 것과 같으면 다시 올리지 않으려고 씀)
   */
  static sameContent(a: Library | null, b: Library | null): boolean {
    return LibraryMerger.stableJson(a) === LibraryMerger.stableJson(b);
  }

  /** 내용의 지문. "마지막으로 서버와 맞춘 뒤 고친 것이 있는가"를 도서관 전체를 두 벌 두지 않고 알기 위해 씀 (12/24) */
  static fingerprintOf(library: Library): string {
    const text = LibraryMerger.stableJson(library);
    let a = 0xdeadbeef;
    let b = 0x41c6ce57;
    for (let i = 0; i < text.length; i++) {
      const code = text.charCodeAt(i);
      a = Math.imul(a ^ code, 2654435761);
      b = Math.imul(b ^ code, 1597334677);
    }
    return `${text.length}-${(a >>> 0).toString(36)}-${(b >>> 0).toString(36)}`;
  }

  private static stableJson(value: unknown): string {
    if (Array.isArray(value)) return `[${value.map((v) => LibraryMerger.stableJson(v)).join(',')}]`;
    if (value && typeof value === 'object') {
      const entries = Object.entries(value as Record<string, unknown>)
        .filter(([, v]) => v !== undefined)
        .sort(([a], [b]) => (a < b ? -1 : a > b ? 1 : 0));
      return `{${entries.map(([k, v]) => `${JSON.stringify(k)}:${LibraryMerger.stableJson(v)}`).join(',')}}`;
    }
    return JSON.stringify(value) ?? 'null';
  }

  merge(mine: Library, theirs: Library): MergeResult {
    const removedItems = this.mergeRemovedItems(mine.removedItems, theirs.removedItems);
    const removedAt = new Map(removedItems.map((r) => [r.id, r.removedAt]));

    const mergedItems = this.keepProgressFromBothSides(this.mergeByNewestUpdate(mine.items, theirs.items), mine.items, theirs.items);
    const items = mergedItems.filter((item) => !(removedAt.has(item.id) && removedAt.get(item.id)! >= item.updatedAt));
    const shelves = this.mergeByNewestUpdate(mine.shelves, theirs.shelves);
    const stamps = this.mergeStamps(mine.stamps, theirs.stamps);

    const newerSettings = this.isTheirsNewer(mine.settingsUpdatedAt, theirs.settingsUpdatedAt, mine.libName, theirs.libName) ? theirs : mine;
    const newerRecs = this.isTheirsNewer(mine.recommendations.updatedAt, theirs.recommendations.updatedAt, JSON.stringify(mine.recommendations), JSON.stringify(theirs.recommendations))
      ? theirs.recommendations
      : mine.recommendations;
    const itemIds = new Set(items.map((item) => item.id));
    const pointsAtExistingItem = (key: string) => itemIds.has(key.split(':')[0]);

    const library: Library = {
      schemaVersion: mine.schemaVersion,
      // 번호가 다른 도서관은 부르는 쪽(LibrarySync · LibraryKeeper)이 합치지 않음. 한쪽이 옛 도서관이라 번호가 없으면 있는 쪽 (12/24)
      ...(mine.libraryId || theirs.libraryId ? { libraryId: [mine.libraryId, theirs.libraryId].filter((id): id is string => !!id).sort()[0] } : {}),
      // 한쪽에서라도 온보딩을 마쳤으면 마친 것
      ...(mine.awaitingSetup && theirs.awaitingSetup ? { awaitingSetup: true as const } : {}),
      libName: newerSettings.libName,
      librarianName: newerSettings.librarianName,
      telemetryConsent: newerSettings.telemetryConsent,
      settingsUpdatedAt: newerSettings.settingsUpdatedAt,
      // 12/23 더한 설정: 값이 있을 때만 옮김 (옛 도서관과 합쳐도 필드가 undefined로 생기지 않게)
      ...(newerSettings.calmerEffects !== undefined ? { calmerEffects: newerSettings.calmerEffects } : {}),
      ...(newerSettings.newsWeekday !== undefined ? { newsWeekday: newerSettings.newsWeekday } : {}),
      // 읽은 소식은 어느 쪽에서든 더 늦은 주를 남김 (한 기기에서 읽었으면 다른 기기에서도 다시 알리지 않게)
      ...(mine.newsReadForWeekOf || theirs.newsReadForWeekOf
        ? { newsReadForWeekOf: [mine.newsReadForWeekOf, theirs.newsReadForWeekOf].filter((d): d is string => !!d).sort().at(-1) }
        : {}),
      // 늘린 방은 줄지 않음: 더 많이 늘린 쪽 (12/24)
      ...(mine.extraRooms || theirs.extraRooms ? { extraRooms: Math.max(mine.extraRooms ?? 0, theirs.extraRooms ?? 0) } : {}),
      ...(mine.shelfAsks || theirs.shelfAsks ? { shelfAsks: this.mergeShelfAsks(mine.shelfAsks, theirs.shelfAsks) } : {}),
      createdAt: [mine.createdAt, theirs.createdAt].sort()[0],
      lastBackupAt: [mine.lastBackupAt, theirs.lastBackupAt].filter((d): d is string => !!d).sort().at(-1) ?? null,
      shelves,
      items,
      stamps,
      removedItems,
      recommendations: {
        ...newerRecs,
        picks: newerRecs.picks.filter(pointsAtExistingItem),
        skippedToday: newerRecs.skippedToday.filter(pointsAtExistingItem),
        postponed: newerRecs.postponed.filter((p) => pointsAtExistingItem(p.key)),
      },
    };

    const mineIds = new Set(mine.items.map((item) => item.id));
    return {
      library,
      itemsOnlyInOther: items.filter((item) => !mineIds.has(item.id)).length,
      itemsRemovedByOther: mine.items.filter((item) => !itemIds.has(item.id)).length,
    };
  }

  /**
   * 같은 id끼리 updatedAt이 더 늦은 쪽을 남깁니다.
   * 시각까지 같으면 내용(JSON)이 큰 쪽을 골라, 어느 기기에서 합쳐도 같은 결과가 나오게 합니다.
   * 순서는 "내 쪽 순서 + 다른 쪽에만 있던 것은 뒤에"로, 그다음 id로 정렬하지 않고 처음 본 순서를 지킵니다.
   */
  private mergeByNewestUpdate<T extends Item | Shelf>(mine: T[], theirs: T[]): T[] {
    const theirsById = new Map(theirs.map((record) => [record.id, record]));
    const result: T[] = mine.map((record) => {
      const other = theirsById.get(record.id);
      return other && this.isTheirsNewer(record.updatedAt, other.updatedAt, JSON.stringify(record), JSON.stringify(other)) ? other : record;
    });
    const mineIds = new Set(mine.map((record) => record.id));
    return [...result, ...theirs.filter((record) => !mineIds.has(record.id))];
  }

  /**
   * 해낸 일은 줄지 않는다 (12/23 기획자 결정, docs/grip T1).
   * 자료는 나중에 고친 쪽을 남기지만, 할 일의 체크는 할 일마다 합칩니다:
   * 같은 글의 할 일을 어느 한쪽에서라도 해냈으면 해낸 것으로 남기고, 한쪽에서 서가에 꽂혔으면 꽂힌 채로 둡니다.
   * 이렇게 해야 도장(양쪽 모두 남김)과 체크 상태가 어긋나지 않습니다.
   */
  private keepProgressFromBothSides(merged: Item[], mine: Item[], theirs: Item[]): Item[] {
    const copiesById = new Map<string, Item[]>();
    for (const item of [...mine, ...theirs]) copiesById.set(item.id, [...(copiesById.get(item.id) ?? []), item]);
    return merged.map((item) => {
      const copies = copiesById.get(item.id) ?? [];
      if (copies.length < 2) return item;
      const doneOnSomeSide = (text: string) =>
        copies.flatMap((copy) => copy.tasks).filter((task) => task.text === text && task.done);
      const tasks = item.tasks.map((task) => {
        if (task.done) return task;
        const doneElsewhere = doneOnSomeSide(task.text);
        if (!doneElsewhere.length) return task;
        const earliestDoneAt = doneElsewhere.map((t) => t.doneAt).filter((d): d is string => !!d).sort()[0];
        return { ...task, done: true, ...(earliestDoneAt ? { doneAt: earliestDoneAt } : {}) };
      });
      const shelvedCopy = copies.find((copy) => copy.where === 'shelf');
      const shelving = item.where !== 'shelf' && shelvedCopy ? { where: 'shelf' as const, shelvedAt: shelvedCopy.shelvedAt } : {};
      return { ...item, tasks, ...shelving };
    });
  }

  /** 새 서가 제안에 답한 기록: 양쪽에서 거절한 것을 모두 남겨, 한 기기에서 거절한 것을 다른 기기가 다시 묻지 않게 (12/24) */
  private mergeShelfAsks(mine?: ShelfAsks, theirs?: ShelfAsks): ShelfAsks {
    const byTopic = new Map<string, ShelfAsks['declined'][number]>();
    for (const record of [...(mine?.declined ?? []), ...(theirs?.declined ?? [])]) {
      const known = byTopic.get(record.topic);
      if (!known) {
        byTopic.set(record.topic, record);
        continue;
      }
      // "만들지 않을래요"(until 없음)가 "나중에"보다 앞서고, 둘 다 나중에면 더 늦은 날
      const until = known.until && record.until ? [known.until, record.until].sort()[1] : undefined;
      byTopic.set(record.topic, { topic: record.topic, itemIds: [...new Set([...known.itemIds, ...record.itemIds])].sort(), ...(until ? { until } : {}) });
    }
    const lastAskedOn = [mine?.lastAskedOn, theirs?.lastAskedOn].filter((d): d is string => !!d).sort().at(-1);
    const declinedWords = [...new Set([...(mine?.declinedWords ?? []), ...(theirs?.declinedWords ?? [])])].sort();
    return {
      declined: [...byTopic.values()].sort((a, b) => a.topic.localeCompare(b.topic)),
      ...(lastAskedOn ? { lastAskedOn } : {}),
      ...(declinedWords.length ? { declinedWords } : {}),
    };
  }

  /** 지운 기록: 같은 자료면 더 늦게 지운 시각을 남김 */
  private mergeRemovedItems(mine: RemovedItem[], theirs: RemovedItem[]): RemovedItem[] {
    const latest = new Map<string, number>();
    for (const record of [...mine, ...theirs]) latest.set(record.id, Math.max(latest.get(record.id) ?? 0, record.removedAt));
    return [...latest].map(([id, removedAt]) => ({ id, removedAt })).sort((a, b) => a.id.localeCompare(b.id));
  }

  /** 도장은 id로 모두 합칩니다 (찍은 날 순서) */
  private mergeStamps(mine: Stamp[], theirs: Stamp[]): Stamp[] {
    const byId = new Map<string, Stamp>();
    for (const stamp of [...mine, ...theirs]) if (!byId.has(stamp.id)) byId.set(stamp.id, stamp);
    return [...byId.values()].sort((a, b) => a.at.localeCompare(b.at) || a.id.localeCompare(b.id));
  }

  /** 다른 쪽이 더 나중에 고쳤는가. 시각이 같으면 내용으로 정해 결과가 기기마다 같게 */
  private isTheirsNewer(mineTime: number, theirsTime: number, mineTieBreaker: string, theirsTieBreaker: string): boolean {
    if (theirsTime !== mineTime) return theirsTime > mineTime;
    return theirsTieBreaker > mineTieBreaker;
  }
}
