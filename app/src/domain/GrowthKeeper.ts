import { SONIA_SETTINGS, type SoniaSettings } from '../config';
import { DateMath } from './DateMath';
import type { LibraryEditor } from './LibraryEditor';
import { LibraryLookup } from './LibraryLookup';
import { MarkdownExporter } from './MarkdownExporter';
import type { Clock, Day, IdGenerator, Item, Library, Stamp, StampKind } from './model';

/** 서가 LV이 오른 순간 (평수가 함께 커졌으면 toSize > fromSize) */
export interface ShelfLevelUp {
  fromLevel: number;
  toLevel: number;
  fromSize: number;
  toSize: number;
}

/** 할 일을 해내거나 지식을 습득한 결과 */
export interface GrowthResult {
  library: Library;
  /** 이번에 찍힌 도장 (서가 미정이면 비어 있음) */
  newStamps: Stamp[];
  /** 서가 LV이 올랐으면 이전 · 새 LV과 평수 (평수는 0부터: 0 = 1평) */
  shelfLevelUp?: ShelfLevelUp;
  /** 자료가 서가에 꽂혔는가 */
  wasShelved: boolean;
  /** 습득하며 사서의 요약을 서가 위키에 넣었는가 (12/23) */
  wroteToWiki?: boolean;
}

/**
 * 성장 규칙 (CLAUDE.md "성장 규칙").
 * - 도장은 해낸 일과 습득한 지식에만. 링크 할 일 = 큰 도장, 메모 할 일 = 작은 도장,
 *   자료의 할 일을 모두 해내면 다 해냄 도장, 지식을 습득하면 습득 도장.
 * - 서가 단계는 도장으로만 오르고 내려가지 않습니다.
 * - 한동안 쓰지 않은 서가는 "불 꺼진 서가"로만 표시합니다 (책 · 단계 · 도장은 그대로).
 */
export class GrowthKeeper {
  constructor(
    private readonly clock: Clock,
    private readonly ids: IdGenerator,
    private readonly editor: LibraryEditor,
    private readonly settings: SoniaSettings = SONIA_SETTINGS,
    private readonly exporter: MarkdownExporter = new MarkdownExporter(),
  ) {}

  // ── 읽기 ──────────────────────────────────────────────────

  /** 도장 수 → 서가 LV (1부터, 끝이 없음). 도장 stampsPerShelfLevel개마다 하나씩 오름 */
  shelfLevelFor(stampCount: number): number {
    return 1 + Math.floor(stampCount / this.settings.stampsPerShelfLevel);
  }

  /** 도장 수 → 서가 평수 (0부터: 0 = 1평). LV이 shelfLevelsForSize 구간을 넘을 때만 커짐 */
  shelfSizeFor(stampCount: number): number {
    const level = this.shelfLevelFor(stampCount);
    return this.settings.shelfLevelsForSize.reduce((size, fromLevel, i) => (level >= fromLevel ? i : size), 0);
  }

  /** 다음 LV까지 남은 도장 수 */
  stampsToNextShelfLevel(stampCount: number): number {
    return this.settings.stampsPerShelfLevel - (stampCount % this.settings.stampsPerShelfLevel);
  }

  /** 다음 평수: 몇 LV에 넓어지고 도장이 몇 개 더 필요한지 (가장 큰 평수면 null) */
  nextShelfSize(stampCount: number): { size: number; atLevel: number; stampsLeft: number } | null {
    const size = this.shelfSizeFor(stampCount);
    const atLevel = this.settings.shelfLevelsForSize[size + 1];
    if (atLevel === undefined) return null;
    return { size: size + 1, atLevel, stampsLeft: (atLevel - 1) * this.settings.stampsPerShelfLevel - stampCount };
  }

  /** 평수 → 지도에서 방의 무게 (다른 서가와 비교해 얼마나 넓게 쓸지) */
  roomWeightForSize(size: number): number {
    const weights = this.settings.shelfRoomWeightBySize;
    return weights[Math.min(size, weights.length - 1)];
  }

  /** 전체 도장 수 → 도서관 LV (0부터) */
  libraryLevelFor(totalStamps: number): number {
    return this.settings.stampsForLibraryLevel.reduce((level, needed, i) => (totalStamps >= needed ? i : level), 0);
  }

  /** 다음 도서관 LV까지 필요한 전체 도장 수 (끝이면 undefined) */
  stampsNeededForNextLibraryLevel(totalStamps: number): number | undefined {
    return this.settings.stampsForLibraryLevel[this.libraryLevelFor(totalStamps) + 1];
  }

  stampsOnShelf(library: Library, shelfId: string): Stamp[] {
    return library.stamps.filter((stamp) => stamp.shelfId === shelfId);
  }

  /** 서가의 마지막 활동일: 도장 · 맡긴 자료 가운데 가장 최근. 없으면 서가를 만든 날 */
  lastActiveDay(library: Library, shelfId: string): Day {
    const days = [
      LibraryLookup.findShelf(library, shelfId)?.createdAt ?? '0000-01-01',
      ...this.stampsOnShelf(library, shelfId).map((stamp) => stamp.at),
      ...library.items.filter((item) => item.shelfId === shelfId).map((item) => item.addedAt),
    ];
    return days.sort().at(-1)!;
  }

  /** 그 서가가 조용했던 날 수 (불 꺼진 서가를 누르면 사서가 "n일째 조용해서"라고 말할 때 씀) */
  daysSinceShelfActive(library: Library, shelfId: string): number {
    return DateMath.daysBetween(this.lastActiveDay(library, shelfId), this.clock.today());
  }

  /** 불이 켜져 있는가 (자료 하나를 맡기거나 할 일 하나를 해내면 다시 켜짐) */
  isShelfLit(library: Library, shelfId: string): boolean {
    return DateMath.daysBetween(this.lastActiveDay(library, shelfId), this.clock.today()) < this.settings.daysUntilLightsOff;
  }

  // ── 해내기 · 습득하기 ─────────────────────────────────────

  /**
   * 할 일 하나를 해냅니다. 모두 해내면 다 해냄 도장과 함께 서가에 꽂힙니다.
   * 꽂을 곳이 정해지지 않았으면(서가 미정) 해낸 것은 기록하되 도장은 아직 찍지 않습니다.
   * 나중에 서가를 정하면 catchUpStampsAfterShelfChosen이 밀린 도장을 찍어 줍니다 (12/23, docs/grip T8).
   */
  completeTask(library: Library, itemId: string, taskIndex: number): GrowthResult {
    const item = LibraryLookup.findItem(library, itemId);
    const task = item?.tasks[taskIndex];
    if (!item || item.branch !== 'todo' || !task || task.done) return { library, newStamps: [], wasShelved: false };
    const today = this.clock.today();
    const tasks = item.tasks.map((t, i) => (i === taskIndex ? { ...t, done: true, doneAt: today } : t));
    const allTasksDone = tasks.every((t) => t.done);
    const goesOnShelf = allTasksDone && !!item.shelfId;
    const updatedItem: Item = { ...item, tasks, ...(goesOnShelf ? { where: 'shelf' as const, shelvedAt: today } : {}) };
    const stampKinds: StampKind[] = [item.type === 'memo' ? 'small' : 'big', ...(allTasksDone ? (['done'] as StampKind[]) : [])];
    const stamped = this.giveStamps(this.editor.replaceItem(library, updatedItem), updatedItem, stampKinds);
    return { ...stamped, wasShelved: goesOnShelf };
  }

  /**
   * 폴더 PC에서 할 일을 고친 뒤 (12/24): 새로 체크한 것들을 하나씩 해낸 것으로 하고 도장을 모아 돌려줍니다.
   * 체크한 것이 없어도, 남은 할 일을 지워 모두 해낸 자료가 되었으면 서가에 꽂습니다.
   */
  completeTasksCheckedInFile(library: Library, itemId: string, taskIndexes: number[]): GrowthResult {
    let total: GrowthResult = { library, newStamps: [], wasShelved: false };
    const add = (next: GrowthResult) => {
      const [first, last] = [total.shelfLevelUp, next.shelfLevelUp];
      const shelfLevelUp = first && last ? { ...last, fromLevel: first.fromLevel, fromSize: first.fromSize } : (last ?? first);
      total = { library: next.library, newStamps: [...total.newStamps, ...next.newStamps], wasShelved: total.wasShelved || next.wasShelved, shelfLevelUp };
    };
    for (const index of taskIndexes) add(this.completeTask(total.library, itemId, index));
    add(this.catchUpStampsAfterShelfChosen(total.library, itemId));
    return total;
  }

  /**
   * 지식을 습득합니다: 서가에 꽂고 습득 도장 (꽂을 서가가 있어야 함).
   * 사서가 정리해 둔 요약이 있으면 이때 서가 위키에도 넣습니다 (12/23 기획자 결정, docs/beta-plan.md 부록 "링크 읽기").
   * 습득할 때 넣는 까닭: 아직 습득하지 않은(방출할 수도 있는) 자료가 위키에 섞이지 않게, 그리고 서가에 들이는 순간과 위키가 함께 자라게.
   * 위키에 넣는 일 자체에는 도장을 주지 않습니다 (도장은 습득 도장 하나).
   */
  absorbKnowledge(library: Library, itemId: string): GrowthResult {
    const item = LibraryLookup.findItem(library, itemId);
    if (!item || item.branch !== 'know' || item.where !== 'new' || !item.shelfId) return { library, newStamps: [], wasShelved: false };
    const updatedItem: Item = { ...item, where: 'shelf', shelvedAt: this.clock.today() };
    const stamped = this.giveStamps(this.editor.replaceItem(library, updatedItem), updatedItem, ['absorb']);
    const writesWiki = item.summary.length > 0 && !item.inWiki;
    if (!writesWiki) return { ...stamped, wasShelved: true, wroteToWiki: false };
    const withWiki = this.editor.appendToShelfWiki(stamped.library, item.shelfId, item.id, this.exporter.wikiSectionFor(item, item.summary));
    return { ...stamped, library: withWiki, wasShelved: true, wroteToWiki: true };
  }

  /**
   * 서가 미정이던 자료에 꽂을 서가가 정해진 뒤 부릅니다 (12/23 기획자 결정, docs/grip T8).
   * 서가 미정일 때 해낸 할 일의 도장을 그제야 찍고, 할 일을 모두 해냈으면 다 해냄 도장과 함께 서가에 꽂습니다.
   * 해낸 일에는 도장이 찍히고 줄지 않는다는 성장 규칙을 지키려는 것입니다.
   * 이미 찍힌 도장 수를 세어 모자란 만큼만 찍으므로 여러 번 불러도 겹치지 않습니다.
   */
  catchUpStampsAfterShelfChosen(library: Library, itemId: string): GrowthResult {
    const item = LibraryLookup.findItem(library, itemId);
    if (!item || item.branch !== 'todo' || item.where !== 'new' || !item.shelfId) return { library, newStamps: [], wasShelved: false };
    const stampsOfItem = library.stamps.filter((stamp) => stamp.itemId === item.id);
    const taskStampKind: StampKind = item.type === 'memo' ? 'small' : 'big';
    const doneTasks = item.tasks.filter((task) => task.done).length;
    const owedTaskStamps = Math.max(0, doneTasks - stampsOfItem.filter((stamp) => stamp.kind === 'big' || stamp.kind === 'small').length);
    const allTasksDone = item.tasks.length > 0 && item.tasks.every((task) => task.done);
    const owesDoneStamp = allTasksDone && !stampsOfItem.some((stamp) => stamp.kind === 'done');
    const kinds: StampKind[] = [...Array.from({ length: owedTaskStamps }, () => taskStampKind), ...(owesDoneStamp ? (['done'] as StampKind[]) : [])];
    if (!kinds.length && !allTasksDone) return { library, newStamps: [], wasShelved: false };
    const updatedItem: Item = allTasksDone ? { ...item, where: 'shelf', shelvedAt: this.clock.today() } : item;
    const stamped = this.giveStamps(this.editor.replaceItem(library, updatedItem), updatedItem, kinds);
    return { ...stamped, wasShelved: allTasksDone };
  }

  /** 도장을 찍고, 서가 LV · 평수가 올랐는지 알려 줍니다 */
  private giveStamps(library: Library, item: Item, kinds: StampKind[]): Omit<GrowthResult, 'wasShelved'> {
    if (!item.shelfId || !kinds.length) return { library, newStamps: [] };
    const shelfId = item.shelfId;
    const before = this.stampsOnShelf(library, shelfId).length;
    const newStamps: Stamp[] = kinds.map((kind) => ({ id: this.ids.nextId(), shelfId, kind, itemId: item.id, at: this.clock.today() }));
    const updated = { ...library, stamps: [...library.stamps, ...newStamps] };
    const after = this.stampsOnShelf(updated, shelfId).length;
    const levelUp: ShelfLevelUp = { fromLevel: this.shelfLevelFor(before), toLevel: this.shelfLevelFor(after), fromSize: this.shelfSizeFor(before), toSize: this.shelfSizeFor(after) };
    return { library: updated, newStamps, shelfLevelUp: levelUp.toLevel > levelUp.fromLevel ? levelUp : undefined };
  }
}
