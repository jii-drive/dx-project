import { openDB, type IDBPDatabase } from 'idb';
import { migrate, type Library } from '../domain/schema';
import type { Storage } from '../ports/storage';

const DB = 'sonia';
const STORE = 'kv';
const KEY = 'library';

/** IndexedDB 저장소: 도서관 전체를 한 덩어리로 둡니다 (베타 규모에서 충분) */
export class IdbStorage implements Storage {
  private db: Promise<IDBPDatabase>;
  constructor(name = DB) {
    this.db = openDB(name, 1, {
      upgrade(db) {
        db.createObjectStore(STORE);
      },
    });
  }
  async load(): Promise<Library | null> {
    const raw = await (await this.db).get(STORE, KEY);
    return raw == null ? null : migrate(raw);
  }
  async save(lib: Library): Promise<void> {
    await (await this.db).put(STORE, structuredClone(lib), KEY);
  }
  async clear(): Promise<void> {
    await (await this.db).delete(STORE, KEY);
  }
}
