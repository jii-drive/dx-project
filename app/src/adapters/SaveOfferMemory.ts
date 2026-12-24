/**
 * "계정에 저장할까요?" 권유를 나중으로 미뤘는지 이 브라우저에 기억합니다.
 * 도서관 설정에 넣지 않는 까닭: 로그인하지 않은 이 브라우저에서만 뜻이 있는 값이라서.
 */
export class SaveOfferMemory {
  private static readonly storageKey = 'sonia.save-offer-later';

  static wasPostponed(): boolean {
    try {
      return localStorage.getItem(SaveOfferMemory.storageKey) === 'yes';
    } catch {
      return false;
    }
  }

  static postpone(): void {
    try {
      localStorage.setItem(SaveOfferMemory.storageKey, 'yes');
    } catch {
      // 저장소를 막아 둔 브라우저면 다음에 열 때 다시 권함
    }
  }

  /** 처음부터 다시 시작하면 권유도 처음부터 */
  static forget(): void {
    try {
      localStorage.removeItem(SaveOfferMemory.storageKey);
    } catch {
      // 위와 같음
    }
  }
}
