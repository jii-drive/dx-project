import { openDB, type IDBPDatabase } from 'idb';
import { LibraryMigrator } from '../domain/LibraryMigrator';
import type { Library } from '../domain/model';
import type { LibraryStorage, SyncLedger } from '../ports/LibraryStorage';

/**
 * IndexedDB 저장소. 도서관 전체를 한 덩어리로 둡니다 (베타 규모에서 충분하고, 서버 저장 모양과도 같음).
 * 데이터베이스 이름 'sonia', 저장 칸 'kv'에 키 'library'(도서관) · 'syncLedger'(동기화 장부).
 */
export class IndexedDbLibraryStorage implements LibraryStorage {
  private static readonly storeName = 'kv';
  private readonly database: Promise<IDBPDatabase>;

  constructor(databaseName = 'sonia') {
    this.database = openDB(databaseName, 1, {
      upgrade(db) {
        db.createObjectStore(IndexedDbLibraryStorage.storeName);
      },
    });
  }

  async loadLibrary(): Promise<Library | null> {
    const raw = await this.read('library');
    return raw == null ? null : LibraryMigrator.migrate(raw);
  }

  async saveLibrary(library: Library): Promise<void> {
    await this.write('library', library);
  }

  async clearLibrary(): Promise<void> {
    await (await this.database).delete(IndexedDbLibraryStorage.storeName, 'library');
  }

  async loadSyncLedger(): Promise<SyncLedger | null> {
    return ((await this.read('syncLedger')) as SyncLedger | undefined) ?? null;
  }

  async saveSyncLedger(ledger: SyncLedger): Promise<void> {
    await this.write('syncLedger', ledger);
  }

  async clearSyncLedger(): Promise<void> {
    await (await this.database).delete(IndexedDbLibraryStorage.storeName, 'syncLedger');
  }

  private async read(key: string): Promise<unknown> {
    return (await this.database).get(IndexedDbLibraryStorage.storeName, key);
  }

  /** structuredClone: 화면이 들고 있는 객체와 저장본이 서로 엉키지 않게 복사해서 넣음 */
  private async write(key: string, value: unknown): Promise<void> {
    await (await this.database).put(IndexedDbLibraryStorage.storeName, structuredClone(value), key);
  }
}
