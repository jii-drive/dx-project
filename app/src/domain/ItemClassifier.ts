import { SHELF_KINDS, TODO_HINT_WORDS, type ShelfKind } from '../config';
import { HintWordMatcher } from './HintWordMatcher';
import type { Branch, ItemType, ReadFrom, Shelf, Task } from './model';

/** 사서가 자료를 읽고 낸 결과 (아직 도서관에 넣기 전) */
export interface ItemAnalysis {
  title: string;
  type: ItemType;
  src?: string;
  via?: string;
  branch: Branch;
  shelfId: string | null;
  tasks: Task[];
  summary: string[];
  unreadable?: boolean;
  /** 링크 읽기 (12/23): 링크 종류 · 사서가 확신이 없어 물어볼지 · 어디까지 읽었나 · 사서가 든 이유 한 문장 */
  linkKind?: string;
  needsBranchChoice?: boolean;
  /** 낱말이 똑같이 맞은 서가가 여럿이라 사용자에게 물어볼 후보 (12/24). 이때 shelfId는 null */
  shelfCandidates?: string[];
  readFrom?: ReadFrom;
  why?: string;
  /** 메모 읽기 (12/23): 사서가 정리했을 때 사용자의 원문을 "내 메모"로 남겨 둠 (사서가 말을 다듬어도 원문은 잃지 않게) */
  note?: string;
  /** 메모 읽기: 할 일 하나를 사서가 단계로 나눠 보완했는가 */
  tasksSplitByLibrarian?: boolean;
}

/** 메모를 맡길 때 사용자가 직접 고른 것 (고르지 않으면 사서가 정함) */
export interface MemoChoices {
  branch?: Branch;
  /** undefined = 사서가 정하기, null = 서가 미정 */
  shelfId?: string | null;
}

/**
 * AI 없이 규칙으로 자료를 분류하는 사서의 눈.
 * AI 도움이 꺼져 있거나 실패했을 때도 모든 흐름이 되도록 하는 기본값입니다.
 * 낱말 목록은 생성자로 받으므로 시험이나 다른 언어에서 바꿔 끼울 수 있습니다.
 */
export class ItemClassifier {
  constructor(
    private readonly shelfKinds: Record<string, ShelfKind> = SHELF_KINDS,
    private readonly todoHintWords: string[] = TODO_HINT_WORDS,
  ) {}

  /** %EC%9D%B4 같은 주소 글자를 읽을 수 있는 글자로. 망가진 주소면 그대로 */
  static decodeSafely(text: string): string {
    try {
      return decodeURIComponent(text);
    } catch {
      return text;
    }
  }

  /** 링크처럼 생겼는가 (https:// 가 없어도 example.com/… 모양이면 링크) */
  isLinkLike(text: string): boolean {
    return /^(https?:\/\/)?[\w.-]+\.[a-z]{2,}(\/|$)/i.test(ItemClassifier.decodeSafely(text).trim());
  }

  /**
   * 낱말이 가장 많이 맞는 서가들 (12/24: 예전에는 먼저 만든 서가로 갔음). 비기면 여럿이고, 부르는 쪽이 사용자에게 묻습니다.
   * 창고에 있는 서가도 후보이지만(다시 배치할지 물으려고), 지도에 나와 있는 서가와 비기면 지도에 있는 쪽을 봅니다.
   */
  guessShelves(text: string, shelves: Shelf[]): string[] {
    // 서가만의 낱말(개인화)이 있으면 그것을, 없으면 종류의 낱말을 봅니다
    const best = HintWordMatcher.best(text, shelves.map((shelf) => ({ value: shelf, words: shelf.hintWords ?? this.shelfKinds[shelf.kind]?.hintWords ?? [] })));
    const onMap = best.filter((shelf) => !shelf.stored);
    return (onMap.length ? onMap : best).map((shelf) => shelf.id);
  }

  /** 꽂을 곳 하나를 짐작. 맞는 서가가 없거나 여럿이 비기면 null (서가 미정) */
  guessShelfFor(text: string, shelves: Shelf[]): string | null {
    const best = this.guessShelves(text, shelves);
    return best.length === 1 ? best[0] : null;
  }

  /** 분석 결과에 넣을 꽂을 곳: 하나면 그 서가, 비기면 후보만 */
  private shelfGuess(text: string, shelves: Shelf[]): Pick<ItemAnalysis, 'shelfId' | 'shelfCandidates'> {
    const best = this.guessShelves(text, shelves);
    return best.length > 1 ? { shelfId: null, shelfCandidates: best } : { shelfId: best[0] ?? null };
  }

  /**
   * 링크 주소에서 읽을 수 있는 제목을 뽑습니다.
   * 주소 끝 조각(또는 유튜브 v=)에 한글이 있거나 낱말이 셋 이상이면 제목으로 씁니다. 못 읽으면 title=null.
   */
  titleFromLink(link: string): { title: string | null; host: string } {
    const withoutScheme = ItemClassifier.decodeSafely(link).replace(/^https?:\/\//, '').replace(/^www\./, '');
    const host = withoutScheme.split(/[/?#]/)[0];
    const youtubeId = (withoutScheme.match(/[?&]v=([^&#]+)/) || [])[1];
    const lastPathPart = youtubeId || withoutScheme.split(/[?#]/)[0].split('/').filter(Boolean).slice(1).pop() || '';
    const candidate = lastPathPart.replace(/[-_+]/g, ' ').trim();
    const looksReadable = /[가-힣]/.test(candidate) || candidate.split(' ').length >= 3;
    return { title: looksReadable ? candidate : null, host };
  }

  /** 링크를 규칙으로 분석합니다 */
  analyzeLink(link: string, shelves: Shelf[], pageTitle?: string): ItemAnalysis {
    const src = link.trim();
    // 중계가 페이지 제목을 읽어 왔으면(12/23) 주소 끝 낱말보다 그 제목을 믿음
    const fromLink = this.titleFromLink(src);
    const host = fromLink.host;
    const title = pageTitle?.trim() || fromLink.title;
    if (!title) {
      // 제목을 못 읽으면 서가 미정 + "못 읽음" 표시. 사용자가 한 줄 적어 주면 다시 분류합니다
      return { title: `${host}/…`, type: 'link', src, via: host, branch: 'know', shelfId: null, tasks: [], summary: [], unreadable: true };
    }
    const looksLikeTodo = this.hasTodoHint(title);
    return {
      title,
      type: 'link',
      src,
      via: host,
      branch: looksLikeTodo ? 'todo' : 'know',
      ...this.shelfGuess(title, shelves),
      // 링크 하나에서 할 일 두 개를 만들어 둡니다 (사용자가 "할 일 고치기"로 바꿈)
      tasks: looksLikeTodo
        ? [{ text: '원본 보며 할 일 정리하기', done: false }, { text: `${title} 해 보기`, done: false }]
        : [],
      summary: [],
    };
  }

  /** 메모를 분석합니다. 여러 줄 할 일 메모는 줄마다 할 일 하나 */
  analyzeMemo(text: string, shelves: Shelf[], choices: MemoChoices = {}): ItemAnalysis {
    const lines = text
      .split('\n')
      .map((line) => line.replace(/^\s*([-*•]|\d+[.)])\s*/, '').trim())
      .filter(Boolean);
    const firstLine = lines[0] ?? '';
    // 할 일로 보는 때: 할 일 낱말이 있거나, 글머리표 목록이거나, 어느 줄이 "~기"(이력서 고치기)로 끝남
    const isBulletedList = /^\s*([-*•]|\d+[.)]|\[ ?\])\s+/m.test(text);
    const endsLikeAnAction = lines.some((line) => /기$/.test(line));
    const branch: Branch = choices.branch ?? (this.hasTodoHint(text) || isBulletedList || endsLikeAnAction ? 'todo' : 'know');
    const place = choices.shelfId !== undefined ? { shelfId: choices.shelfId } : this.shelfGuess(text, shelves);
    if (branch === 'todo') {
      const tasks = lines.map((line) => ({ text: line, done: false }));
      return { title: ItemClassifier.memoTitleFor(tasks), type: 'memo', branch, ...place, tasks, summary: [] };
    }
    return { title: firstLine.slice(0, 40), type: 'memo', branch, ...place, tasks: [], summary: lines.length > 1 ? lines.slice(1) : [firstLine] };
  }

  /** 메모 할 일의 자동 제목: "첫 할 일 외 n개" (할 일을 고치면 LibraryEditor가 다시 만듦) */
  static memoTitleFor(tasks: Task[]): string {
    const first = (tasks[0]?.text ?? '').slice(0, 30);
    return tasks.length > 1 ? `${first} 외 ${tasks.length - 1}개` : first;
  }

  /** 여러 줄 붙여 넣기(이사하기)에서 링크 줄만 고릅니다 */
  splitPastedLines(text: string): { links: string[]; skippedLineCount: number } {
    const lines = text.split('\n').map((line) => line.trim()).filter(Boolean);
    const links = lines.filter((line) => this.isLinkLike(line));
    return { links, skippedLineCount: lines.length - links.length };
  }

  private hasTodoHint(text: string): boolean {
    return this.todoHintWords.some((word) => text.includes(word));
  }
}
