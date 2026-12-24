import { SHELF_TOPICS, type ShelfTopic, type SoniaSettings } from '../config';
import { DateMath } from './DateMath';
import type { GrowthKeeper, ShelfLevelUp } from './GrowthKeeper';
import { HintWordMatcher } from './HintWordMatcher';
import { ItemClassifier } from './ItemClassifier';
import type { LibraryEditor } from './LibraryEditor';
import type { LibraryNews } from './LibraryNews';
import type { Clock, Item, Library, Shelf } from './model';
import type { ShelfRooms } from './ShelfRooms';

/** 같은 주제로 묶인 서가 미정 책들. AI가 묶었거나(이름 · 낱말도 AI가 지음) 규칙이 묶음 */
export interface TopicGroup {
  topic: ShelfTopic;
  itemIds: string[];
}

/** 사서의 제안 하나 */
export type ShelfSuggestion =
  /** 이미 있는 서가와 맞음 → 꽂을 곳만 정하기 */
  | { kind: 'useShelf'; topicKey: string; shelf: Shelf; itemIds: string[] }
  /** 창고에 맞는 서가가 있음 → 다시 배치하기 */
  | { kind: 'bringBack'; topicKey: string; shelf: Shelf; itemIds: string[]; room: RoomForShelf }
  /** 맞는 서가가 없음 → 새 서가 들이기 */
  | { kind: 'newShelf'; topicKey: string; topic: ShelfTopic; itemIds: string[]; room: RoomForShelf };

/**
 * 서가를 들일 자리.
 * empty = 빈 방이 있음 · grow = 다 찼지만 방을 늘릴 수 있음 · full = 가장 많은 방 수까지 참 (창고 보관만 됨).
 * shelfToStore: 대신 창고에 보관하면 좋을 서가 (불 꺼진 서가. 꽉 찼을 때는 가장 오래 조용한 서가)
 */
export interface RoomForShelf {
  state: 'empty' | 'grow' | 'full';
  shelfToStore?: Shelf;
}

/** 제안을 받아들일 때 사용자가 고른 것 */
export interface SuggestionAnswer {
  /** 옮길 책 (제안에서 뺀 책은 서가 미정 그대로) */
  itemIds: string[];
  /** 새 서가의 이름 · 소개 · 테마 (newShelf에서만) */
  shelf?: Pick<Shelf, 'name' | 'intro' | 'theme'>;
  /** 방을 늘리는 대신 창고에 보관할 서가 */
  storeShelfId?: string;
}

export interface AcceptedSuggestion {
  library: Library;
  shelfId: string;
  movedCount: number;
  /** 밀린 도장 (서가가 정해지기 전에 해낸 일) */
  newStampCount: number;
  shelfLevelUp?: ShelfLevelUp;
  roomGrew: boolean;
}

/**
 * 새 서가 제안 (12/24 기획자 결정, docs/beta-plan.md 부록 "새 서가 제안").
 *
 * - 서가 미정 책의 전체 수가 아니라 **같은 주제로 묶이는 책이 설정한 수(3권)** 모였을 때만 제안합니다.
 *   서로 다른 책으로 서가를 만들면 또 섞이기 때문입니다. 제목을 못 읽은 링크는 세지 않습니다.
 * - 이미 있는 서가 → 창고의 서가 → 새 서가 차례로 봅니다 (서가를 쓸데없이 늘리지 않게).
 * - 하루에 한 번까지만, 도서관 소식이 온 날은 쉽니다. "나중에"는 7일 뒤, "만들지 않을래요"는 새 책이 3권 더 모이면 다시 묻습니다.
 * - 서가를 만드는 일에는 도장을 주지 않습니다 (쌓아 두기만 부추기므로, 성장 규칙).
 */
export class ShelfSuggester {
  constructor(
    private readonly clock: Clock,
    private readonly classifier: ItemClassifier,
    private readonly rooms: ShelfRooms,
    private readonly growth: GrowthKeeper,
    private readonly news: LibraryNews,
    private readonly editor: LibraryEditor,
    private readonly settings: SoniaSettings,
    private readonly topics: ShelfTopic[] = SHELF_TOPICS,
  ) {}

  /** 주제를 묶어 볼 책: 새로운 도서에 있고, 서가 미정이고, 제목을 읽은 것 */
  unassignedBooks(library: Library): Item[] {
    return library.items.filter((item) => item.where === 'new' && !item.shelfId && !item.unreadable);
  }

  /** 오늘 말을 걸어도 되는가 (하루 한 번, 소식이 온 날은 쉼) */
  mayAskToday(library: Library): boolean {
    const today = this.clock.today();
    if (library.shelfAsks?.lastAskedOn === today) return false;
    return DateMath.weekdayOf(today) !== this.news.weekdayFor(library) || today === library.createdAt;
  }

  /** AI에게 묶어 달라고 할 만한가: 규칙으로는 못 찾았고, 책은 충분히 모였을 때 */
  worthAskingAi(library: Library): boolean {
    return this.mayAskToday(library) && this.unassignedBooks(library).length >= this.settings.booksBeforeSuggestingShelf && !this.suggest(library);
  }

  /** 지금 할 만한 제안 하나 (없으면 null). aiGroups를 주면 규칙이 못 찾았을 때 AI가 묶은 것을 봄 */
  suggest(library: Library, aiGroups: TopicGroup[] = []): ShelfSuggestion | null {
    const candidates = [...this.forShelvesUserHas(library), ...this.groupByTopic(library).map((g) => this.forNewShelf(library, g)), ...this.cleanAiGroups(library, aiGroups)];
    return candidates.find((s) => s.itemIds.length >= this.settings.booksBeforeSuggestingShelf && !this.wasDeclined(library, s)) ?? null;
  }

  /**
   * 제안을 받아들임: 자리를 마련하고(빈 방 → 창고 보관 → 방 늘리기) 서가를 정한 뒤, 책들의 꽂을 곳을 그 서가로 바꿉니다.
   * 책은 새로운 도서에 그대로 있습니다. 해내거나 습득해야 서가에 꽂힌다는 규칙은 같습니다. 이미 해낸 일의 밀린 도장만 찍습니다.
   */
  accept(library: Library, suggestion: ShelfSuggestion, answer: SuggestionAnswer): AcceptedSuggestion {
    let updated = library;
    let roomGrew = false;
    if (suggestion.kind !== 'useShelf' && !this.rooms.hasEmptyRoom(updated)) {
      if (answer.storeShelfId) updated = this.editor.setShelfStored(updated, answer.storeShelfId, true);
      else {
        updated = this.rooms.growRoom(updated);
        roomGrew = true;
      }
    }
    let shelfId: string;
    if (suggestion.kind === 'newShelf') {
      const { topic } = suggestion;
      const added = this.rooms.addTopicShelf(updated, topic, answer.shelf ?? { name: topic.name, intro: topic.intro, theme: { id: topic.theme } });
      updated = added.library;
      shelfId = added.shelfId;
    } else {
      shelfId = suggestion.shelf.id;
      if (suggestion.kind === 'bringBack') updated = this.rooms.bringShelfBack(updated, shelfId, this.editor);
    }
    const stampsBefore = this.growth.stampsOnShelf(updated, shelfId).length;
    const stillWaiting = new Set(this.unassignedBooks(updated).map((book) => book.id));
    const moving = answer.itemIds.filter((id) => stillWaiting.has(id));
    for (const itemId of moving) updated = this.growth.catchUpStampsAfterShelfChosen(this.editor.moveItemToShelf(updated, itemId, shelfId), itemId).library;
    const stampsAfter = this.growth.stampsOnShelf(updated, shelfId).length;
    const levelUp: ShelfLevelUp = {
      fromLevel: this.growth.shelfLevelFor(stampsBefore),
      toLevel: this.growth.shelfLevelFor(stampsAfter),
      fromSize: this.growth.shelfSizeFor(stampsBefore),
      toSize: this.growth.shelfSizeFor(stampsAfter),
    };
    return {
      library: updated,
      shelfId,
      movedCount: moving.length,
      newStampCount: stampsAfter - stampsBefore,
      shelfLevelUp: levelUp.toLevel > levelUp.fromLevel ? levelUp : undefined,
      roomGrew,
    };
  }

  // ── 답을 기억하기 ─────────────────────────────────────────

  /** 말을 건 날을 남김 (하루 한 번) */
  rememberAsked(library: Library): Library {
    return { ...library, shelfAsks: { ...library.shelfAsks, declined: library.shelfAsks?.declined ?? [], lastAskedOn: this.clock.today() } };
  }

  /** later = 며칠 뒤 다시, never = 같은 주제의 새 책이 더 모일 때까지 묻지 않음 */
  decline(library: Library, suggestion: ShelfSuggestion, how: 'later' | 'never'): Library {
    const asked = this.rememberAsked(library).shelfAsks!;
    const until = how === 'later' ? DateMath.addDays(this.clock.today(), this.settings.daysToPostponeShelfSuggestion) : undefined;
    const record = { topic: suggestion.topicKey, itemIds: [...suggestion.itemIds].sort(), ...(until ? { until } : {}) };
    return { ...library, shelfAsks: { ...asked, declined: [...asked.declined.filter((d) => d.topic !== suggestion.topicKey), record] } };
  }

  /** 이 낱말은 배우지 않겠다고 함 */
  declineWords(library: Library, words: string[]): Library {
    const declinedWords = [...new Set([...(library.shelfAsks?.declinedWords ?? []), ...words])].sort();
    return { ...library, shelfAsks: { ...library.shelfAsks, declined: library.shelfAsks?.declined ?? [], declinedWords } };
  }

  private wasDeclined(library: Library, suggestion: ShelfSuggestion): boolean {
    return (library.shelfAsks?.declined ?? []).some((d) => {
      const newBooks = suggestion.itemIds.filter((id) => !d.itemIds.includes(id)).length;
      // AI는 같은 책 묶음에 다른 이름을 붙일 수 있어, 책이 절반 넘게 겹치면 같은 주제로 봄
      const sameTopic = d.topic === suggestion.topicKey || newBooks * 2 < suggestion.itemIds.length;
      if (!sameTopic) return false;
      return d.until ? d.until > this.clock.today() : newBooks < this.settings.booksBeforeSuggestingShelf;
    });
  }

  // ── 주제로 묶기 ───────────────────────────────────────────

  private static textOf(item: Item): string {
    return [item.title, ...item.tasks.map((t) => t.text), ...item.summary, item.note].join(' ');
  }

  /** 이미 있는 서가와 맞는 미정 책 (낱말을 고쳤거나 서가를 나중에 들인 경우) */
  private forShelvesUserHas(library: Library): ShelfSuggestion[] {
    const byShelf = new Map<string, string[]>();
    for (const book of this.unassignedBooks(library)) {
      const shelfId = this.classifier.guessShelfFor(ShelfSuggester.textOf(book), library.shelves);
      if (shelfId) byShelf.set(shelfId, [...(byShelf.get(shelfId) ?? []), book.id]);
    }
    return library.shelves
      .filter((shelf) => byShelf.has(shelf.id))
      .sort((a, b) => Number(a.stored) - Number(b.stored))
      .map((shelf) => this.forExistingShelf(library, shelf, byShelf.get(shelf.id)!));
  }

  private forExistingShelf(library: Library, shelf: Shelf, itemIds: string[]): ShelfSuggestion {
    const base = { topicKey: `shelf:${shelf.id}`, shelf, itemIds };
    return shelf.stored ? { kind: 'bringBack', ...base, room: this.roomFor(library) } : { kind: 'useShelf', ...base };
  }

  /** 아직 없는 주제의 낱말로 묶음 (많이 모인 주제부터) */
  private groupByTopic(library: Library): TopicGroup[] {
    const missing = this.topics.filter((topic) => !library.shelves.some((shelf) => shelf.kind === topic.kind && (topic.kind !== 'custom' || shelf.name === topic.name)));
    const byTopic = new Map<ShelfTopic, string[]>();
    for (const book of this.unassignedBooks(library)) {
      const text = ShelfSuggester.textOf(book);
      if (this.classifier.guessShelves(text, library.shelves).length) continue;
      // 비기면 목록에서 앞에 있는(더 좁은) 주제로
      const [topic] = HintWordMatcher.best(text, missing.map((t) => ({ value: t, words: t.hintWords })));
      if (topic) byTopic.set(topic, [...(byTopic.get(topic) ?? []), book.id]);
    }
    return [...byTopic].map(([topic, itemIds]) => ({ topic, itemIds })).sort((a, b) => b.itemIds.length - a.itemIds.length);
  }

  /** AI의 답은 그대로 믿지 않음: 지금도 서가 미정인 책만 남기고, 이미 있는 이름이면 그 서가로 보냄 */
  private cleanAiGroups(library: Library, groups: TopicGroup[]): ShelfSuggestion[] {
    const waiting = new Set(this.unassignedBooks(library).map((book) => book.id));
    return groups.map((group) => {
      const itemIds = [...new Set(group.itemIds)].filter((id) => waiting.has(id));
      const sameName = library.shelves.find((shelf) => shelf.name === group.topic.name);
      return sameName ? this.forExistingShelf(library, sameName, itemIds) : this.forNewShelf(library, { topic: group.topic, itemIds });
    });
  }

  private forNewShelf(library: Library, group: TopicGroup): ShelfSuggestion {
    return { kind: 'newShelf', topicKey: group.topic.key, topic: group.topic, itemIds: group.itemIds, room: this.roomFor(library) };
  }

  /** 들일 자리가 있는지, 없으면 무엇을 창고에 보관하면 좋을지 */
  roomFor(library: Library): RoomForShelf {
    if (this.rooms.hasEmptyRoom(library)) return { state: 'empty' };
    const quietest = [...this.rooms.shelvesOnMap(library)].sort((a, b) => this.growth.lastActiveDay(library, a.id).localeCompare(this.growth.lastActiveDay(library, b.id)))[0];
    if (!this.rooms.canGrow(library)) return { state: 'full', shelfToStore: quietest };
    return { state: 'grow', shelfToStore: quietest && !this.growth.isShelfLit(library, quietest.id) ? quietest : undefined };
  }
}
