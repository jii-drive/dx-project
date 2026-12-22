import type { Analysis } from '../domain/classify';
import type { Shelf } from '../domain/schema';

/**
 * AI 제공자 경계. 지금: 없음(규칙) · OpenAI(사용자 키, 브라우저에서 직접 또는 키를 저장하지 않는 중계).
 * 보내는 것은 제목 · 주소 · 짧은 요약과 서가 이름 목록뿐입니다 (01 8절).
 */
export interface AIProvider {
  readonly enabled: boolean;
  /** 링크를 분석. 실패하면 AIError를 throw하고, 부르는 쪽은 규칙으로 이어 갑니다 */
  analyzeLink(link: string, shelves: Shelf[]): Promise<Analysis>;
  /** 위키에 기록할 요약 3줄 */
  summarize(title: string, lines: string[]): Promise<string[]>;
  /** 사서에게 묻기: 후보 키 가운데 하나와 이유 */
  pick(question: string, candidates: { k: string; label: string }[]): Promise<{ k: string; why: string }>;
}

export type AIErrorCode = 'no-key' | 'bad-key' | 'quota' | 'network' | 'timeout' | 'bad-answer';

export class AIError extends Error {
  constructor(public code: AIErrorCode, message?: string) {
    super(message ?? code);
  }
}
