import { NoOtherWindows, type OtherWindows } from '../ports/OtherWindows';

/**
 * 같은 브라우저 · 같은 주소의 소냐 창끼리 알리기.
 * 알림에는 도서관 내용을 싣지 않습니다: 듣는 쪽이 저장소를 다시 읽는 편이 늘 최신이고 간단해서.
 */
export class BrowserOtherWindows implements OtherWindows {
  private readonly channel = new BroadcastChannel('sonia-library');

  /** 이 기능이 없는 옛 브라우저에서는 창 하나만 쓰는 것으로 봄 */
  static create(): OtherWindows {
    return typeof BroadcastChannel === 'function' ? new BrowserOtherWindows() : new NoOtherWindows();
  }

  tellStorageChanged(): void {
    this.channel.postMessage('storageChanged');
  }

  onStorageChanged(listener: () => void): () => void {
    this.channel.addEventListener('message', listener);
    return () => this.channel.removeEventListener('message', listener);
  }

  async oneWindowAtATime<T>(job: () => Promise<T>): Promise<T> {
    // Web Locks는 https와 localhost에서만 있음. 없으면 알림만으로 (아주 짧은 틈의 겹침만 남음)
    if (!navigator.locks) return job();
    return (await navigator.locks.request('sonia-library', job)) as T;
  }
}
