import type { DailyRecommender } from '../domain/DailyRecommender';
import type { ItemAnalysis, ItemClassifier, MemoChoices } from '../domain/ItemClassifier';
import type { LibraryEditor } from '../domain/LibraryEditor';
import { LibraryLookup } from '../domain/LibraryLookup';
import type { Item, Library } from '../domain/model';
import { AiHelperError, type AiHelper } from '../ports/AiHelper';

/** AI 도움이 어땠는지: 꺼져 있음 · 실패해서 규칙으로 함 · (null) AI로 분석함 또는 메모라 필요 없음 */
export type AiNote = 'off' | 'failed' | null;

/** 맡기기 한 번의 결과. 화면은 이것을 받아 사서의 말로 보여 줍니다 */
export type HandOffOutcome =
  | { kind: 'alreadyHandedOff'; existingItem: Item }
  /** 꽂을 곳 서가가 창고에 있음 → 사용자에게 다시 배치할지 물은 뒤 placeInNewBooks()로 마무리 */
  | { kind: 'shelfIsInStorage'; analysis: ItemAnalysis; storedShelfName: string; aiNote: AiNote; aiError?: AiHelperError }
  | { kind: 'placed'; library: Library; item: Item; aiNote: AiNote; aiError?: AiHelperError };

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
  ) {}

  /** 링크 칸의 글을 판단: 여러 줄이면 이사하기(여러 링크), 링크가 하나도 없으면 "링크 아님" */
  understandLinkBox(text: string): LinkBoxInput {
    const lines = text.split('\n').map((line) => line.trim()).filter(Boolean);
    if (!lines.length) return { kind: 'empty' };
    if (lines.length > 1) return lines.some((line) => this.classifier.isLinkLike(line)) ? { kind: 'manyLines' } : { kind: 'notALink' };
    return this.classifier.isLinkLike(lines[0]) ? { kind: 'oneLink', link: lines[0] } : { kind: 'notALink' };
  }

  async handOffLink(library: Library, link: string): Promise<HandOffOutcome> {
    const existingItem = LibraryLookup.findItemWithSameLink(library, link);
    if (existingItem) return { kind: 'alreadyHandedOff', existingItem };
    const { analysis, aiNote, aiError } = await this.analyzeLink(library, link);
    return this.placeUnlessShelfIsStored(library, analysis, aiNote, aiError);
  }

  handOffMemo(library: Library, text: string, choices: MemoChoices = {}): HandOffOutcome {
    return this.placeUnlessShelfIsStored(library, this.classifier.analyzeMemo(text, library.shelves, choices), null);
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
    return { kind: 'placed', library: placed.library, item: placed.item, aiNote, aiError };
  }

  /** AI 도움이 켜져 있으면 먼저 묻고, 꺼져 있거나 실패하면 규칙으로 */
  private async analyzeLink(library: Library, link: string): Promise<{ analysis: ItemAnalysis; aiNote: AiNote; aiError?: AiHelperError }> {
    if (!this.aiHelper.isEnabled) return { analysis: this.classifier.analyzeLink(link, library.shelves), aiNote: 'off' };
    try {
      return { analysis: await this.aiHelper.analyzeLink(link, library.shelves), aiNote: null };
    } catch (error) {
      const aiError = error instanceof AiHelperError ? error : new AiHelperError('network');
      return { analysis: this.classifier.analyzeLink(link, library.shelves), aiNote: 'failed', aiError };
    }
  }
}
