/**
 * 사용 지표 경계 (아직 구현 없음). 동의한 사람만, 익명 번호와 하루 단위 숫자만 보냅니다.
 * 제목 · 링크 · 메모 · 서가 이름은 절대 넣지 않습니다 (docs/beta-plan.md 5절).
 */
export type UsageEvent = 'open' | 'capture' | 'task_done' | 'absorb' | 'release' | 'wiki' | 'export' | 'skip' | 'defer';

export interface UsageMetrics {
  count(event: UsageEvent): void;
  /** 하루치 숫자를 보냄. 동의하지 않았으면 아무것도 하지 않음 */
  sendDailyCounts(): Promise<void>;
}
