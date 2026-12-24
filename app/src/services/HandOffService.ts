import type { DailyRecommender } from '../domain/DailyRecommender';
import type { ItemAnalysis, ItemClassifier, MemoChoices } from '../domain/ItemClassifier';
import type { LibraryEditor } from '../domain/LibraryEditor';
import { LibraryLookup } from '../domain/LibraryLookup';
import { BranchHabits } from '../domain/BranchHabits';
import type { Branch, Clock, Item, Library } from '../domain/model';
import { AiHelperError, type AiHelper } from '../ports/AiHelper';
import { NoPageReader, type PageReader } from '../ports/PageReader';

/** AI 도움이 어땠는지: 꺼져 있음 · 실패해서 규칙으로 함 · (null) AI로 분석함 또는 메모라 필요 없음 */
export type AiNote = 'off' | 'failed' | null;

/** 맡기기 한 번의 결과. 화면은 이것을 받아 사서의 말로 보여 줍니다 */
export type HandOffOutcome =
  | { kind: 'alreadyHandedOff'; existingItem: Item }
  /** 꽂을 곳 서가가 창고에 있음 → 사용자에게 다시 배치할지 물은 뒤 placeInNewBooks()로 마무리 */
  | { kind: 'shelfIsInStorage'; analysis: ItemAnalysis; storedShelfName: string; aiNote: AiNote; aiError?: AiHelperError }
  /** shelfCandidates: 낱말이 똑같이 맞은 서가가 여럿이면 사용자에게 고르게 함 (12/24) */
  | { kind: 'placed'; library: Library; item: Item; aiNote: AiNote; aiError?: AiHelperError; shelfCandidates?: string[] };

/** "할 일로 구분해 줘 / 지식으로 정리해 줘"를 고른 결과 */
export interface BranchChoiceResult {
  library: Library;
  item: Item;
  /** AI로 다시 정리하지 못해 갈래만 바꿨는가 (꺼져 있거나 실패) */
  aiFailed: boolean;
}

export interface PastedLinksResult {
  library: Library;
  addedItems: Item[];
  alreadyHandedOffCount: number;
  notALinkLineCount: number;
}

/** 링크 칸에 넣은 글이 무엇인지 */
export type LinkBoxInput = { kind: 'empty' } | { kind: 'manyLines' } | { kind: 'oneLink'; link: string } | { kind: 'notALink' };

/**
 * 맡기기 (07 R1 · R2 · R20): 사서의 눈(ItemClassifier) · AI 도움 · 도서관 고치기 · 오늘 추천을 엮습니다.
 * 도서관은 바꾸지 않고 새 도서관을 돌려줍니다. 저장은 부르는 쪽(LibraryKeeper)이 합니다.
 */
export class HandOffService {
  constructor(
    private readonly classifier: ItemClassifier,
    private readonly editor: LibraryEditor,
    private readonly recommender: DailyRecommender,
    private readonly aiHelper: AiHelper,
    /** 링크 페이지 읽기 (12/23). AI 도움이 켜져 있을 때만 읽습니다 (링크 주소가 소냐 중계로 가므로) */
    private readonly pageReader: PageReader = new NoPageReader(),
    private readonly habits: BranchHabits = new BranchHabits(2),
    /** 오늘 날짜: 메모의 "12/30"처럼 연도 없는 날짜를 사서가 읽을 때 줌 (12/23 메모 읽기) */
    private readonly clock: Pick<Clock, 'today'> = { today: () => new Date().toISOString().slice(0, 10) },
  ) {}

  private today(): string {
    return this.clock.today();
  }

  /** 링크 칸의 글을 판단: 여러 줄이면 이사하기(여러 링크), 링크가 하나도 없으면 "링크 아님" */
  understandLinkBox(text: string): LinkBoxInput {
    const lines = text.split('\n').map((line) => line.trim()).filter(Boolean);
    if (!lines.length) return { kind: 'empty' };
    if (lines.length > 1) return lines.some((line) => this.classifier.isLinkLike(line)) ? { kind: 'manyLines' } : { kind: 'notALink' };
    return this.classifier.isLinkLike(lines[0]) ? { kind: 'oneLink', link: lines[0] } : { kind: 'notALink' };
  }

  /**
   * 작은 창의 칸 하나에 넣은 글을 판단 (12/24): 링크 칸과 메모 칸을 나누지 않으므로 사서가 가려냄.
   * 모든 줄이 링크일 때만 링크로 봅니다. 링크와 글이 섞였으면 글을 잃지 않도록 메모로 둡니다.
   */
  understandAnything(text: string): 'empty' | 'oneLink' | 'manyLinks' | 'memo' {
    const lines = text.split('\n').map((line) => line.trim()).filter(Boolean);
    if (!lines.length) return 'empty';
    if (!lines.every((line) => this.classifier.isLinkLike(line))) return 'memo';
    return lines.length === 1 ? 'oneLink' : 'manyLinks';
  }

  async handOffLink(library: Library, link: string): Promise<HandOffOutcome> {
    const existingItem = LibraryLookup.findItemWithSameLink(library, link);
    if (existingItem) return { kind: 'alreadyHandedOff', existingItem };
    const { analysis, aiNote, aiError } = await this.analyzeLink(library, link);
    return this.placeUnlessShelfIsStored(library, analysis, aiNote, aiError);
  }

  /**
   * 메모 맡기기 (12/23 메모 읽기, src/ai/memo-reading-skill.md).
   * - 갈래나 꽂을 곳을 "사서가 정하기"로 두었고 AI 도움이 켜져 있으면: 사서가 메모를 읽고 갈래 · 서가를 정하며,
   *   할 일이면 큰 할 일을 단계로 나눠 보완하고, 지식이면 다듬어 요약합니다. 원문은 "내 메모"로 남김. 헷갈리면 링크처럼 한 번 묻기
   * - 사용자가 둘 다 직접 골랐으면: 메모를 보내지 않고 규칙대로 (사용자가 이미 정했으니 사서가 다시 정할 일이 없음)
   * - AI가 꺼져 있거나 실패하면: 규칙대로 (키 없이도 핵심 흐름은 됨)
   * 사용자가 직접 고른 갈래 · 서가는 사서의 짐작보다 늘 앞섭니다.
   */
  async handOffMemo(library: Library, text: string, choices: MemoChoices = {}): Promise<HandOffOutcome> {
    const librarianDecides = choices.branch === undefined || choices.shelfId === undefined;
    const byRules = () => this.classifier.analyzeMemo(text, library.shelves, choices);
    if (!librarianDecides) return this.placeUnlessShelfIsStored(library, byRules(), null);
    if (!this.aiHelper.isEnabled) return this.placeUnlessShelfIsStored(library, byRules(), 'off');
    try {
      const habits = this.habits.describeFor(library);
      const context = { habits, chosenBranch: choices.branch, shelfChosen: choices.shelfId !== undefined, today: this.today() };
      let analysis = await this.aiHelper.analyzeMemo(text, library.shelves, context);
      // 같은 종류를 같은 갈래로 여러 번 골랐으면 묻지 않고 그 갈래로 (링크 읽기와 같은 습관 규칙)
      const settled = choices.branch ? undefined : this.habits.settledBranchFor(library, analysis.linkKind);
      if (settled && settled !== analysis.branch) analysis = await this.aiHelper.analyzeMemo(text, library.shelves, { ...context, chosenBranch: settled });
      if (settled) analysis = { ...analysis, needsBranchChoice: false };
      if (choices.shelfId !== undefined) analysis = { ...analysis, shelfId: choices.shelfId };
      return this.placeUnlessShelfIsStored(library, analysis, null);
    } catch (error) {
      const aiError = error instanceof AiHelperError ? error : new AiHelperError('network');
      return this.placeUnlessShelfIsStored(library, byRules(), 'failed', aiError);
    }
  }

  /** 이사하기: 여러 링크를 한꺼번에. 창고 서가의 자료는 다시 배치하지 않고 새로운 도서에만 둠 */
  async handOffPastedLinks(library: Library, text: string): Promise<PastedLinksResult> {
    const { links, skippedLineCount } = this.classifier.splitPastedLines(text);
    let updated = library;
    const addedItems: Item[] = [];
    let alreadyHandedOffCount = 0;
    for (const link of links) {
      if (LibraryLookup.findItemWithSameLink(updated, link)) {
        alreadyHandedOffCount++;
        continue;
      }
      // 이사하기는 링크마다 묻지 않습니다: 확신이 낮은 자료는 "확인 필요"만 붙여 두고 나중에 펼쳐 보며 고름
      const { analysis, aiNote } = await this.analyzeLink(updated, link);
      const placed = this.placeInNewBooks(updated, analysis, aiNote, false);
      updated = placed.library;
      addedItems.push(placed.item);
    }
    return { library: updated, addedItems, alreadyHandedOffCount, notALinkLineCount: skippedLineCount };
  }

  /** 분석 결과를 새로운 도서에 꽂고 오늘 추천을 채웁니다. bringShelfBack이면 창고의 서가를 다시 배치 */
  placeInNewBooks(library: Library, analysis: ItemAnalysis, aiNote: AiNote, bringShelfBack: boolean): { library: Library; item: Item } {
    const targetShelf = LibraryLookup.findShelf(library, analysis.shelfId);
    const withShelf = targetShelf?.stored && bringShelfBack ? this.editor.setShelfStored(library, targetShelf.id, false) : library;
    const added = this.editor.addAnalyzedItem(withShelf, analysis, aiNote !== null);
    return { library: this.recommender.refreshForToday(added.library).library, item: added.item };
  }

  private placeUnlessShelfIsStored(library: Library, analysis: ItemAnalysis, aiNote: AiNote, aiError?: AiHelperError): HandOffOutcome {
    const targetShelf = LibraryLookup.findShelf(library, analysis.shelfId);
    if (targetShelf?.stored) return { kind: 'shelfIsInStorage', analysis, storedShelfName: targetShelf.name, aiNote, aiError };
    const placed = this.placeInNewBooks(library, analysis, aiNote, false);
    return { kind: 'placed', library: placed.library, item: placed.item, aiNote, aiError, shelfCandidates: analysis.shelfCandidates };
  }

  /**
   * "할 일로 구분해 줘 / 지식으로 정리해 줘" (12/23, link-reading-skill.md 5 · 6절).
   * 사서가 확신이 없어 물었거나, 사용자가 펼쳐 보기에서 갈래를 바꾸고 싶을 때 부릅니다.
   * AI 도움이 켜져 있으면 페이지를 다시 읽고 그 갈래로 자세히 정리(할 일이면 단계, 지식이면 요약)하고,
   * 꺼져 있거나 실패하면 갈래만 바꿉니다. 고른 갈래는 습관으로 세어 다음에 같은 종류는 묻지 않습니다.
   * 아직 새로운 도서에 있고 해낸 할 일이 없는 링크만 바꿉니다 (해낸 일은 줄이지 않는 성장 규칙).
   */
  async chooseBranch(library: Library, itemId: string, branch: Branch): Promise<BranchChoiceResult | null> {
    const item = LibraryLookup.findItem(library, itemId);
    if (!item || item.where !== 'new' || item.tasks.some((task) => task.done)) return null;
    let rewritten: Item = { ...item, branch, branchCheck: 'user' };
    let aiFailed = true;
    // 다시 읽을 재료: 링크는 페이지, 메모는 남겨 둔 원문("내 메모", 12/23 메모 읽기)
    const memoText = item.type === 'memo' ? item.note.trim() : '';
    if ((item.src || memoText) && this.aiHelper.isEnabled) {
      try {
        const habits = this.habits.describeFor(library);
        const analysis = item.src
          ? await this.aiHelper.analyzeLink(item.src, library.shelves, { page: await this.pageReader.read(item.src), habits, chosenBranch: branch })
          : await this.aiHelper.analyzeMemo(memoText, library.shelves, { habits, chosenBranch: branch, shelfChosen: !!item.shelfId, today: this.today() });
        rewritten = {
          ...rewritten,
          tasks: analysis.tasks.map((task) => ({ ...task })),
          summary: analysis.summary,
          readFrom: analysis.readFrom,
          linkKind: item.linkKind ?? analysis.linkKind,
          // 사용자가 이미 정한 서가는 그대로, 서가 미정이었으면 사서의 짐작을 씀
          shelfId: item.shelfId ?? analysis.shelfId,
        };
        aiFailed = false;
      } catch {
        aiFailed = true;
      }
    }
    if (aiFailed) {
      // 갈래만 바꿈: 할 일로 바꾸면 할 일 하나를 두고(빈 할 일 자료는 해낼 수 없으니), 지식으로 바꾸면 할 일을 비움
      rewritten = { ...rewritten, tasks: branch === 'todo' ? (item.tasks.length ? item.tasks : [{ text: '원본 열어 할 일 정리하기', done: false }]) : [] };
    }
    const changed = this.editor.replaceItem(library, rewritten);
    return { library: this.recommender.refreshForToday(changed).library, item: LibraryLookup.findItem(changed, itemId)!, aiFailed };
  }

  /**
   * AI 도움이 켜져 있으면 페이지를 읽어 함께 묻고(12/23), 꺼져 있거나 실패하면 규칙으로.
   * 사용자가 같은 종류를 같은 갈래로 여러 번 골랐으면, 사서가 확신이 없어도 묻지 않고 그 갈래로 정합니다.
   */
  private async analyzeLink(library: Library, link: string): Promise<{ analysis: ItemAnalysis; aiNote: AiNote; aiError?: AiHelperError }> {
    if (!this.aiHelper.isEnabled) return { analysis: this.classifier.analyzeLink(link, library.shelves), aiNote: 'off' };
    const page = await this.pageReader.read(link).catch(() => null);
    try {
      const habits = this.habits.describeFor(library);
      let analysis = await this.aiHelper.analyzeLink(link, library.shelves, { page, habits });
      const settled = this.habits.settledBranchFor(library, analysis.linkKind);
      if (settled && settled !== analysis.branch) analysis = await this.aiHelper.analyzeLink(link, library.shelves, { page, habits, chosenBranch: settled });
      if (settled) analysis = { ...analysis, needsBranchChoice: false };
      return { analysis, aiNote: null };
    } catch (error) {
      const aiError = error instanceof AiHelperError ? error : new AiHelperError('network');
      // AI가 실패해도 중계가 읽어 온 페이지 제목이 있으면 규칙이 그 제목으로 판단 (주소 끝 낱말보다 정확)
      return { analysis: this.classifier.analyzeLink(link, library.shelves, page?.title), aiNote: 'failed', aiError };
    }
  }
}
