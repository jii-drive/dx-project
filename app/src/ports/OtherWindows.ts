/**
 * 같은 저장소를 함께 쓰는 다른 창과의 경계 (12/24, 작은 창 /mini 때문에 더함).
 * 도서관은 한 덩어리로 저장하므로, 작은 창과 큰 창이 서로 모르고 저장하면 나중에 저장한 쪽이 앞의 고침을 덮어씁니다.
 * 지금: 브라우저 창끼리(BroadcastChannel). 다음: 데스크탑 앱의 창끼리도 같은 약속으로.
 */
export interface OtherWindows {
  /** "방금 저장소가 바뀌었어요"를 다른 창에 알림 */
  tellStorageChanged(): void;
  /** 다른 창이 저장소를 바꿨을 때 들음. 돌려받은 함수로 그만 듣기 */
  onStorageChanged(listener: () => void): () => void;
  /** "읽고 → 합치고 → 저장"을 한 번에 한 창만 하게 */
  oneWindowAtATime<T>(job: () => Promise<T>): Promise<T>;
}

/** 다른 창이 없는 곳(시험 · 창 하나짜리 앱) */
export class NoOtherWindows implements OtherWindows {
  tellStorageChanged(): void {}
  onStorageChanged(): () => void {
    return () => undefined;
  }
  oneWindowAtATime<T>(job: () => Promise<T>): Promise<T> {
    return job();
  }
}
