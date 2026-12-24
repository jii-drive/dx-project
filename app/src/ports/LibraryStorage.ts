import type { Library, Timestamp } from '../domain/model';

/**
 * 이 브라우저(기기) 안의 저장소 경계.
 * 지금: IndexedDB. 다음: 내 폴더(File System Access) → 데스크톱 앱의 폴더 · SQLite.
 * 부르는 쪽(LibraryKeeper)은 이 인터페이스만 압니다.
 */
export interface LibraryStorage {
  /** 저장된 도서관. 없으면 null. 옛 버전이면 LibraryMigrator로 옮겨서, 모르는 버전이면 UnreadableLibraryError */
  loadLibrary(): Promise<Library | null>;
  /** 실패하면 throw (화면은 저장 실패를 알리고, 도장 · 꽂기는 저장된 뒤에만 보여 줌) */
  saveLibrary(library: Library): Promise<void>;
  clearLibrary(): Promise<void>;
  /** 동기화 장부 (아래) */
  loadSyncLedger(): Promise<SyncLedger | null>;
  saveSyncLedger(ledger: SyncLedger): Promise<void>;
  clearSyncLedger(): Promise<void>;
}

/**
 * 동기화 장부: 이 브라우저가 서버와 어디까지 맞췄는지 적어 두는 작은 기록.
 * 도서관 안에 넣지 않는 이유: 내보내기 파일이나 다른 기기로 가면 안 되는 "이 기기만의" 정보라서.
 */
export interface SyncLedger {
  /** 이 브라우저를 구분하는 무작위 이름 (서버에 "어느 기기가 마지막으로 고쳤나"로 남김) */
  deviceId: string;
  /** 이 브라우저의 도서관과 이어진 계정. 다른 계정으로 로그인하면 먼저 물어봄 */
  linkedAccountId: string | null;
  /** 마지막으로 서버와 맞췄을 때 서버 도서관의 revision */
  knownCloudRevision: number;
  lastSyncedAt: Timestamp | null;
  /**
   * 마지막으로 맞췄을 때 도서관의 지문 (12/24). 지금 도서관의 지문과 같으면 아직 못 올린 고침이 없는 것이라 서버 것을 그대로 따름.
   * 없으면(옛 장부) 고친 것이 있다고 보고 합침
   */
  syncedFingerprint?: string | null;
}
