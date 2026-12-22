/**
 * 수집 경로 경계. 지금: 지도 위 끌어 놓기 · 링크 붙여 넣기 · 메모.
 * 다음: 크롬 확장 프로그램 → 데스크톱 앱 연결(native messaging, localhost).
 */
export type Captured = { kind: 'link'; text: string } | { kind: 'bulk'; text: string } | { kind: 'memo'; text: string };

export interface CaptureSource {
  /** 새로 들어온 것을 알려 줍니다. 돌려받은 함수로 그만 듣기 */
  listen(onCapture: (c: Captured) => void): () => void;
}
