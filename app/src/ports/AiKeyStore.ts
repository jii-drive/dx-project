/**
 * 사용자의 OpenAI API 키를 두는 곳 (BYOK, CLAUDE.md "AI").
 * 키는 그 사용자의 브라우저에만 둡니다: 도서관(Library)에 넣지 않으므로 내보내기 · 소냐 폴더 · 서버 동기화 어디에도 실리지 않습니다.
 * 지금 구현은 브라우저 localStorage, 데스크탑 앱으로 옮기면 OS 키체인으로 갈아 끼웁니다.
 */
export interface AiKeyStore {
  read(): string | null;
  save(key: string): void;
  forget(): void;
}

/** 시험용 · 키를 남기지 않는 보관소 */
export class MemoryAiKeyStore implements AiKeyStore {
  constructor(private key: string | null = null) {}
  read() {
    return this.key;
  }
  save(key: string) {
    this.key = key;
  }
  forget() {
    this.key = null;
  }
}
