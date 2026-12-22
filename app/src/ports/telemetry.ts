/**
 * 사용 지표 경계. 동의한 사람만, 익명 번호와 하루 단위 숫자만 보냅니다.
 * 제목 · 링크 · 메모 · 서가 이름은 절대 넣지 않습니다 (docs/beta-plan.md 5절).
 */
export type MetricEvent = 'open' | 'capture' | 'task_done' | 'absorb' | 'release' | 'wiki' | 'export' | 'skip' | 'defer';

export interface Telemetry {
  count(e: MetricEvent): void;
  /** 하루치 숫자를 보냄. 동의하지 않았으면 아무것도 하지 않음 */
  flush(): Promise<void>;
}
