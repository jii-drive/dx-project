import type { Library } from '../domain/schema';

/**
 * 저장소 경계. 지금: IndexedDB. 다음: 내 폴더(File System Access) → 데스크톱 앱의 폴더 · SQLite → 서버.
 * 부르는 쪽은 이 인터페이스만 압니다.
 */
export interface Storage {
  /** 저장된 도서관. 없으면 null. 모르는 schemaVersion이면 SchemaError */
  load(): Promise<Library | null>;
  /** 실패하면 throw (화면은 저장 실패 창을 띄우고, 도장은 저장이 된 뒤에만 보여 줌) */
  save(lib: Library): Promise<void>;
  clear(): Promise<void>;
}
