import type { ItemAnalysis } from '../domain/ItemClassifier';
import type { Shelf } from '../domain/model';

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
  analyzeLink(link: string, shelves: Shelf[]): Promise<ItemAnalysis>;
  /** 위키에 기록할 요약 3줄 */
  summarize(title: string, lines: string[]): Promise<string[]>;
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
