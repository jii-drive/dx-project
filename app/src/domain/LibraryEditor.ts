import { ItemFile } from './ItemFile';
import { MarkdownExporter } from './MarkdownExporter';
import { ItemClassifier, type ItemAnalysis } from './ItemClassifier';
import { ShelfWiki } from './ShelfWiki';
import { WhenToDo } from './WhenToDo';
import { LibraryLookup } from './LibraryLookup';
import type { Clock, IdGenerator, Item, Library, Shelf, Task } from './model';

/** 할 일을 모두 지우려 할 때처럼, 사용자에게 이유를 보여 줄 수 있는 막힘 */
export class EditRefusedError extends Error {}

/**
 * 도서관을 고치는 일 (자료 넣기 · 지우기 · 옮기기 · 고치기 · 서가 · 위키).
 *
 * 모든 메서드는 도서관을 직접 바꾸지 않고 **새 도서관을 돌려줍니다**(불변).
 * 화면은 돌려받은 도서관을 저장한 뒤에야 바꿉니다 → 저장에 실패하면 화면도 그대로라 헷갈리지 않음.
 *
 * 고친 자료 · 서가에는 updatedAt(지금 시각)을 찍습니다. 두 기기에서 따로 고쳤을 때
 * LibraryMerger가 "더 나중에 고친 쪽"을 고르는 근거입니다. 시각은 Clock에게 묻습니다.
 * 도장은 여기서 주지 않습니다 (GrowthKeeper가 맡음): 맡기기 · 할 일 만들기 · 위키 기록은 도장이 없다는 성장 규칙.
 */
export class LibraryEditor {
  constructor(
    private readonly clock: Clock,
    private readonly ids: IdGenerator,
  ) {}

  // ── 자료 넣기 · 지우기 ────────────────────────────────────

  /** 사서가 분석한 자료를 새로운 도서에 꽂습니다 */
  addAnalyzedItem(library: Library, analysis: ItemAnalysis, analyzedByRulesOnly: boolean): { library: Library; item: Item } {
    const item: Item = {
      id: this.ids.nextId(),
      title: analysis.title,
      type: analysis.type,
      src: analysis.src,
      via: analysis.via,
      branch: analysis.branch,
      shelfId: analysis.shelfId,
      where: 'new',
      tasks: analysis.tasks.map((task) => ({ ...task })),
      summary: [...analysis.summary],
      note: analysis.note ?? '',
      addedAt: this.clock.today(),
      inWiki: false,
      unreadable: analysis.unreadable,
      ruleOnly: analyzedByRulesOnly,
      // 링크 읽기 (12/23): 확신이 없으면 "확인 필요"(branchCheck 'ask')로 두고 사용자에게 물음
      ...(analysis.linkKind ? { linkKind: analysis.linkKind } : {}),
      ...(analysis.needsBranchChoice ? { branchCheck: 'ask' as const } : {}),
      ...(analysis.readFrom ? { readFrom: analysis.readFrom } : {}),
      updatedAt: this.clock.now(),
    };
    return { library: { ...library, items: [...library.items, item] }, item };
  }

  /**
   * 방출: 자료를 지웁니다 (되돌릴 수 없음). 새로운 도서의 자료도, 서가에 꽂힌 책도(12/23 V2) 방출할 수 있어요.
   * 도장 · 서가 단계는 그대로이고(도장은 해냈던 기록), 서가 위키에 적힌 글도 그대로 둡니다(사용자의 글이라서).
   * 오늘 추천 · 넘긴 횟수에서도 뺍니다.
   * 지운 기록을 removedItems에 남겨, 다른 기기에 남은 사본도 동기화 때 지워지게 합니다.
   */
  releaseItem(library: Library, itemId: string): Library {
    const pointsAtThisItem = (key: string) => key === itemId || key.startsWith(itemId + ':');
    const { [itemId]: _forgottenCount, ...otherSkipCounts } = library.recommendations.skipCounts;
    const recs = library.recommendations;
    return {
      ...library,
      items: library.items.filter((item) => item.id !== itemId),
      removedItems: [...library.removedItems.filter((r) => r.id !== itemId), { id: itemId, removedAt: this.clock.now() }],
      recommendations: {
        ...recs,
        picks: recs.picks.filter((key) => !pointsAtThisItem(key)),
        skippedToday: recs.skippedToday.filter((key) => !pointsAtThisItem(key)),
        postponed: recs.postponed.filter((p) => !pointsAtThisItem(p.key)),
        skipCounts: otherSkipCounts,
        updatedAt: this.clock.now(),
      },
    };
  }

  // ── 자료 고치기 (자료 펼치기 화면) ─────────────────────────

  /** 꽂을 곳 바꾸기. 새로운 도서에 있는 자료만. 사용자가 서가를 고르면 "못 읽음"에서 벗어나 추천 후보가 됨 */
  moveItemToShelf(library: Library, itemId: string, shelfId: string | null): Library {
    const item = LibraryLookup.findItem(library, itemId);
    if (!item || item.where !== 'new') return library;
    if (shelfId && !LibraryLookup.findShelf(library, shelfId)) return library;
    return this.replaceItem(library, { ...item, shelfId, ...(shelfId && item.unreadable ? { unreadable: false } : {}) });
  }

  /**
   * 할 일 고치기 (한 줄에 하나).
   * - 글이 그대로인 할 일은 해낸 상태 · 할 때를 지킵니다.
   * - 빈 줄은 뺍니다. 하나도 안 남으면 EditRefusedError ("필요 없으면 방출해 주세요").
   * - 메모의 자동 제목("첫 할 일 외 n개")은 따라 바뀌고, 사용자가 고친 제목은 그대로 둡니다.
   */
  rewriteTasks(library: Library, itemId: string, taskLines: string[]): Library {
    const item = LibraryLookup.findItem(library, itemId);
    if (!item || item.branch !== 'todo') return library;
    const cleanLines = taskLines.map((line) => line.trim()).filter(Boolean);
    if (!cleanLines.length) throw new EditRefusedError('할 일이 하나는 있어야 해요. 필요 없으면 방출해 주세요.');
    // 줄 수가 그대로면 글만 고친 것이라, 그 자리 할 일의 설명을 이어받음
    const detailAt = (index: number) => {
      const old = item.tasks[index];
      return cleanLines.length === item.tasks.length && old?.detail && !cleanLines.includes(old.text) ? { detail: old.detail } : {};
    };
    const unusedOldTasks = [...item.tasks];
    const tasks: Task[] = cleanLines.map((text, index) => {
      const sameTextIndex = unusedOldTasks.findIndex((old) => old.text === text);
      return sameTextIndex >= 0 ? unusedOldTasks.splice(sameTextIndex, 1)[0] : { text, done: false, ...detailAt(index) };
    });
    const titleWasAutomatic = item.type === 'memo' && item.title === ItemClassifier.memoTitleFor(item.tasks);
    return this.replaceItem(library, { ...item, tasks, title: titleWasAutomatic ? ItemClassifier.memoTitleFor(tasks) : item.title });
  }

  /**
   * 폴더 PC에서 고친 자료 파일의 본문을 자료에 옮깁니다 (12/24 기획자 요청).
   * 새로 체크한 할 일은 여기서 해낸 것으로 하지 않고 번호만 돌려줍니다 (도장은 GrowthKeeper의 일).
   * 제목을 바꾸면 위키의 [[옛 이름]]도 새 이름으로 바꿔, 엮어 둔 것이 끊기지 않게 합니다.
   */
  rewriteItemFromFile(library: Library, itemId: string, body: string): { library: Library; newlyChecked: number[]; keptDone: boolean; movedToNote: boolean } {
    const item = LibraryLookup.findItem(library, itemId);
    if (!item) throw new EditRefusedError('이 자료를 찾지 못했어요. 다른 창에서 방출했을 수 있어요.');
    const isTodo = item.branch === 'todo';
    const content = ItemFile.read(body, isTodo);
    if (!content.title) throw new EditRefusedError('첫 줄에 "# 제목"이 있어야 해요.');
    const { tasks, newlyChecked, keptDone, addedCount } = isTodo ? ItemFile.matchTasks(item.tasks, content.taskLines) : { tasks: item.tasks, newlyChecked: [], keptDone: false, addedCount: 0 };
    if (isTodo && !tasks.length) throw new EditRefusedError('할 일이 하나는 있어야 해요. 필요 없으면 방출해 주세요.');
    // 꽂힌 책은 "다 해낸 자료"라서, 할 일을 더하면 다 해냄 도장이 거듭 찍히거나 꽂힌 채 할 일이 남음
    if (item.where === 'shelf' && (addedCount || newlyChecked.length)) throw new EditRefusedError('서가에 꽂힌 책에는 할 일을 더할 수 없어요. 새 할 일은 맡기기로 주세요.');
    const titleEdited = content.title !== item.title;
    const titleWasAutomatic = item.type === 'memo' && isTodo && item.title === ItemClassifier.memoTitleFor(item.tasks);
    const title = (!titleEdited && titleWasAutomatic ? ItemClassifier.memoTitleFor(tasks) : content.title).slice(0, 80);
    const updated: Item = { ...item, title, tasks, summary: content.summary, note: content.note, ...(titleEdited && item.unreadable ? { unreadable: false } : {}) };
    return { library: this.renameWikiLinks(this.replaceItem(library, updated), item, title), newlyChecked, keptDone, movedToNote: content.movedToNote };
  }

  /** 위키의 [[옛 이름]] → [[새 이름]]. 옛 이름이 같은 다른 자료가 있으면 누구 것인지 몰라 그대로 둠 */
  private renameWikiLinks(library: Library, before: Item, newTitle: string): Library {
    const [oldLink, newLink] = [before.title, newTitle].map((title) => `[[${MarkdownExporter.safeFileName(title)}]]`);
    const isShared = library.items.some((other) => other.id !== before.id && `[[${MarkdownExporter.safeFileName(other.title)}]]` === oldLink);
    if (oldLink === newLink || isShared) return library;
    return library.shelves
      .filter((shelf) => shelf.wiki.includes(oldLink))
      .reduce((current, shelf) => this.replaceShelf(current, { ...shelf, wiki: shelf.wiki.replaceAll(oldLink, () => newLink) }), library);
  }

  /** "언제 할까요?" 정하기. 빈 값이면 지움. 고른 때를 날짜(dueOn)로 바꿔 두면 그날부터 오늘 추천 맨 앞에 올라옴 */
  setWhenToDoTask(library: Library, itemId: string, taskIndex: number, when: string): Library {
    const item = LibraryLookup.findItem(library, itemId);
    if (!item?.tasks[taskIndex]) return library;
    const chosen = when.trim();
    const dueOn = chosen ? WhenToDo.dueDayFor(chosen, this.clock.today()) : undefined;
    const tasks = item.tasks.map((task, i) => {
      if (i !== taskIndex) return task;
      const { when: _oldWhen, dueOn: _oldDue, ...rest } = task;
      return { ...rest, ...(chosen ? { when: chosen } : {}), ...(dueOn ? { dueOn } : {}) };
    });
    return this.replaceItem(library, { ...item, tasks });
  }

  /**
   * 서가 미정 다시 분류: 사용자가 적은 한 줄로 서가를 다시 짐작합니다.
   * 제목을 못 읽었던 링크면 그 한 줄을 제목으로 씁니다. 그래도 모르면 서가 미정 그대로.
   */
  reclassifyWithHint(library: Library, itemId: string, hint: string, classifier: ItemClassifier): { library: Library; shelfId: string | null } {
    const item = LibraryLookup.findItem(library, itemId);
    const trimmedHint = hint.trim();
    if (!item || !trimmedHint) return { library, shelfId: item?.shelfId ?? null };
    const guessedShelfId = classifier.guessShelfFor(`${trimmedHint} ${item.unreadable ? '' : item.title}`, library.shelves);
    const updated: Item = {
      ...item,
      shelfId: guessedShelfId ?? item.shelfId,
      ...(item.unreadable ? { title: trimmedHint.slice(0, 40), unreadable: false } : {}),
      note: item.note || trimmedHint,
    };
    return { library: this.replaceItem(library, updated), shelfId: updated.shelfId };
  }

  // ── 서가 위키 ─────────────────────────────────────────────

  /** 위키에 기록: 서가 위키 끝에 한 절을 더하고 자료에 "위키에 있음" 표시 (도장 없음) */
  appendToShelfWiki(library: Library, shelfId: string, itemId: string, wikiSection: string): Library {
    const shelf = LibraryLookup.findShelf(library, shelfId);
    const item = LibraryLookup.findItem(library, itemId);
    if (!shelf || !item) return library;
    return this.replaceShelf(this.replaceItem(library, { ...item, inWiki: true }), { ...shelf, wiki: LibraryEditor.wikiWith(shelf, wikiSection) });
  }

  private static wikiWith(shelf: Shelf, section: string): string {
    return (shelf.wiki.trim() ? shelf.wiki.trimEnd() + '\n\n' : `# ${shelf.name}\n\n`) + section;
  }

  /** 위키를 사용자가 직접 고침 */
  replaceShelfWiki(library: Library, shelfId: string, wikiText: string): Library {
    const shelf = LibraryLookup.findShelf(library, shelfId);
    return shelf ? this.replaceShelf(library, { ...shelf, wiki: wikiText }) : library;
  }

  // ── 서가 ──────────────────────────────────────────────────

  /**
   * 서가의 성격 고치기 (12/24 기획자 결정): 이름 · 한 줄 소개 · 짐작 낱말 · 테마를 따로따로.
   * 도장 · LV · 책은 건드리지 않습니다. 이미 꽂을 곳이 정해진 자료도 옮기지 않습니다 (다음에 맡기는 자료부터).
   */
  personalizeShelf(library: Library, shelfId: string, changes: Partial<Pick<Shelf, 'name' | 'intro' | 'hintWords' | 'theme' | 'madeTheme'>>): Library {
    const shelf = LibraryLookup.findShelf(library, shelfId);
    if (!shelf) return library;
    const { name, hintWords, intro, ...others } = changes;
    return this.replaceShelf(library, {
      ...shelf,
      ...others,
      ...(name?.trim() ? { name: name.trim() } : {}),
      ...(intro !== undefined ? { intro: intro.trim() } : {}),
      ...(hintWords ? { hintWords: [...new Set(hintWords.map((word) => word.trim()).filter(Boolean))] } : {}),
    });
  }

  /**
   * 꽂힌 책 한 권을 창고에 치워 두기 / 서가에 다시 꽂기 (12/23 V2).
   * 서가에 꽂힌 책만 치울 수 있어요(새로운 도서의 자료는 습득 · 해내기 · 방출 중 하나로 정함).
   * 도장은 해냈던 기록이라 그대로 두고, 그 서가의 LV도 줄지 않습니다.
   */
  setBookStored(library: Library, itemId: string, stored: boolean): Library {
    const item = LibraryLookup.findItem(library, itemId);
    if (!item || item.where !== 'shelf') return library;
    if (stored) return this.replaceItem(library, { ...item, storedAt: this.clock.today() });
    const { storedAt: _wasStoredOn, ...backOnShelf } = item;
    return this.replaceItem(library, backOnShelf);
  }

  /**
   * 서가에 꽂힌 책을 다른 서가로 옮깁니다 (12/24 기획자 결정).
   * - 도장은 원래 서가에 그대로: 옮기면 원래 서가의 LV이 내려가고, 새로 찍으면 옮기기만 해도 LV이 오르므로.
   * - 위키에 적은 그 책의 글은 새 서가 위키 끝으로 함께 옮김. 떼어 낼 글을 찾지 못하면 "위키에 있음"을 풀어 다시 기록할 수 있게 함.
   */
  moveShelvedBook(library: Library, itemId: string, toShelfId: string): { library: Library; movedWiki: boolean } {
    const item = LibraryLookup.findItem(library, itemId);
    const to = LibraryLookup.findShelf(library, toShelfId);
    if (!item || item.where !== 'shelf' || !to || to.stored || item.shelfId === to.id) return { library, movedWiki: false };
    const from = LibraryLookup.findShelf(library, item.shelfId);
    // 같은 이름의 책이 그 서가 위키에 또 있으면 누구 글인지 알 수 없어 떼지 않음
    const nameIsShared = library.items.some((other) => other.id !== item.id && other.shelfId === item.shelfId && other.inWiki && ShelfWiki.linkNameOf(other) === ShelfWiki.linkNameOf(item));
    const { rest, taken } = from && item.inWiki && !nameIsShared ? ShelfWiki.takeOut(from.wiki, item) : { rest: '', taken: '' };
    let moved = this.replaceItem(library, { ...item, shelfId: to.id, inWiki: !!taken });
    if (from && taken) {
      moved = this.replaceShelf(moved, { ...from, wiki: rest });
      moved = this.replaceShelf(moved, { ...to, wiki: LibraryEditor.wikiWith(to, taken) });
    }
    return { library: moved, movedWiki: !!taken };
  }

  /** 창고에 보관하기 / 다시 배치하기. 도장 · 단계 · 책은 그대로 (다시 배치할 빈 방이 있는지는 ShelfRooms가 봄) */
  setShelfStored(library: Library, shelfId: string, stored: boolean): Library {
    const shelf = LibraryLookup.findShelf(library, shelfId);
    return shelf ? this.replaceShelf(library, { ...shelf, stored }) : library;
  }

  // ── 도서관 설정 ───────────────────────────────────────────

  updateLibrarySettings(library: Library, changes: Partial<Pick<Library, 'libName' | 'librarianName' | 'telemetryConsent' | 'calmerEffects' | 'newsWeekday' | 'newsReadForWeekOf'>>): Library {
    return { ...library, ...changes, settingsUpdatedAt: this.clock.now() };
  }

  // ── 안에서만 쓰는 도우미 ──────────────────────────────────

  /** 자료 하나를 바꿔 끼우고 "고친 시각"을 찍습니다 */
  replaceItem(library: Library, updated: Item): Library {
    const stamped = { ...updated, updatedAt: this.clock.now() };
    return { ...library, items: library.items.map((item) => (item.id === stamped.id ? stamped : item)) };
  }

  private replaceShelf(library: Library, updated: Shelf): Library {
    const stamped = { ...updated, updatedAt: this.clock.now() };
    return { ...library, shelves: library.shelves.map((shelf) => (shelf.id === stamped.id ? stamped : shelf)) };
  }
}
