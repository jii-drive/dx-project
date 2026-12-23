import type { AiKeyStore } from '../ports/AiKeyStore';

/**
 * 키를 이 브라우저의 localStorage에 둡니다.
 * IndexedDB의 도서관과 따로 두는 까닭: 도서관은 내보내기 · 동기화되지만 키는 절대 나가면 안 되기 때문입니다.
 * 같은 컴퓨터를 쓰는 사람이 개발자 도구로 볼 수는 있으므로, 설정 창에서 "함께 쓰는 컴퓨터면 다 쓴 뒤 지우기"를 안내합니다.
 */
export class BrowserAiKeyStore implements AiKeyStore {
  private static readonly storageKey = 'sonia.openai-key';

  read(): string | null {
    try {
      return localStorage.getItem(BrowserAiKeyStore.storageKey);
    } catch {
      return null; // 저장소를 막아 둔 브라우저면 키 없이 (규칙으로) 동작
    }
  }

  save(key: string): void {
    localStorage.setItem(BrowserAiKeyStore.storageKey, key);
  }

  forget(): void {
    localStorage.removeItem(BrowserAiKeyStore.storageKey);
  }
}
