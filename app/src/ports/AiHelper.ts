import type { ItemAnalysis } from '../domain/ItemClassifier';
import type { Branch, Shelf } from '../domain/model';
import type { TopicGroup } from '../domain/ShelfSuggester';
import type { PropCatalog } from '../domain/ThemeDesign';
import type { PageInfo } from './PageReader';

/** 링크를 읽을 때 사서에게 함께 주는 것 (12/23, src/ai/link-reading-skill.md 2절) */
export interface LinkContext {
  /** 중계가 읽어 온 페이지 (못 읽었으면 null) */
  page?: PageInfo | null;
  /** 사용자가 전에 고른 갈래 습관 (예: "맛집·카페·여행지 → 할 일 2번") */
  habits?: string[];
  /** 사용자가 "할 일로 구분해 줘 / 지식으로 정리해 줘"를 골랐으면 그 갈래 (사서는 이 갈래로 자세히 정리) */
  chosenBranch?: Branch;
}

/**
 * 메모를 읽을 때 사서에게 함께 주는 것 (12/23, src/ai/memo-reading-skill.md 2절).
 * 메모 본문은 사용자가 갈래나 꽂을 곳을 "사서가 정하기"로 두었을 때만 보냅니다 (12/23 기획자 결정).
 */
export interface MemoContext {
  habits?: string[];
  /** 사용자가 갈래를 직접 골랐으면 그 갈래 (사서는 그 갈래로 정리만) */
  chosenBranch?: Branch;
  /** 사용자가 꽂을 곳을 직접 골랐는가 (골랐으면 사서의 짐작 대신 그 서가를 씀) */
  shelfChosen?: boolean;
  /** 오늘 날짜: 연도 없는 날짜("12/30")를 읽으려고 */
  today: string;
}

/** 주제로 묶을 책 한 권 */
export interface BookToGroup {
  id: string;
  title: string;
  summary: string[];
}

/**
 * AI 도움 경계. 키가 없으면 규칙(NoAiHelper처럼 isEnabled false), 키가 있으면 OpenAI(OpenAiHelper, 사용자 키로 브라우저에서 직접).
 * 다음에는 브라우저 안 모델 · 로컬 모델 · 서버가 대신 부르기로 갈아 끼울 수 있습니다.
 * 보내는 것은 제목 · 주소 · 짧은 요약과 서가 이름 목록뿐입니다 (01 8절). 키는 그 브라우저에만.
 */
export interface AiHelper {
  readonly isEnabled: boolean;
  /** 설정 창의 "연결 확인" */
  checkConnection(): Promise<void>;
  /** 링크를 분석. 실패하면 AiHelperError를 던지고, 부르는 쪽은 규칙으로 이어 갑니다 */
  analyzeLink(link: string, shelves: Shelf[], context?: LinkContext): Promise<ItemAnalysis>;
  /** 메모를 분석 (12/23). 실패하면 AiHelperError를 던지고, 부르는 쪽은 규칙으로 이어 갑니다 */
  analyzeMemo(memo: string, shelves: Shelf[], context: MemoContext): Promise<ItemAnalysis>;
  /** 위키에 기록할 요약 3줄 */
  summarize(title: string, lines: string[]): Promise<string[]>;
  /** 서가 미정 책을 주제로 묶기 (12/24, src/ai/shelf-topic-skill.md). 제목과 요약만 보냄. 묶이지 않으면 빈 목록 */
  groupTopics(books: BookToGroup[], shelves: Shelf[], themes: { key: string; label: string }[], atLeast: number): Promise<TopicGroup[]>;
  /** 서가 테마 만들기 (12/24, src/ai/theme-design-skill.md). 답은 ThemeDesign.check로 다시 검사해야 함 */
  designTheme(wish: string, shelfName: string, catalog: PropCatalog): Promise<Record<string, unknown>>;
  /** 사서에게 묻기: 후보 가운데 하나와 이유 */
  pickOne(question: string, candidates: { key: string; label: string }[]): Promise<{ key: string; why: string }>;
}

export type AiHelperErrorCode = 'no-key' | 'bad-key' | 'quota' | 'network' | 'refused' | 'timeout' | 'bad-answer';

export class AiHelperError extends Error {
  constructor(
    readonly code: AiHelperErrorCode,
    message?: string,
  ) {
    super(message ?? code);
  }
}
