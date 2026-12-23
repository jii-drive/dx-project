import type { Library } from '../domain/model';
import type { LibraryStorage } from '../ports/LibraryStorage';

/** 도서관이 바뀐 까닭: 이 기기에서 고침 · 서버에서 받아 합침 · 백업을 불러옴 */
export type LibraryChangeOrigin = 'thisDevice' | 'cloud' | 'import';

export type LibraryListener = (library: Library, origin: LibraryChangeOrigin) => void;

/**
 * 지금 도서관을 들고 있는 단 한 곳 (Single source of truth).
 *
 * - 화면은 도서관을 직접 들고 있지 않고, 여기에 "바꿔 주세요"(replace)를 부탁한 뒤 알림을 받아 그립니다.
 * - replace는 **저장이 된 뒤에만** 알립니다. 저장에 실패하면 false를 돌려주고 화면은 그대로입니다.
 * - LibrarySync도 여기를 구독해 "이 기기에서 고침"이면 서버에 올리고, 서버에서 받은 것은 여기에 넣습니다.
 */
export class LibraryKeeper {
  private currentLibrary: Library | null = null;
  private readonly listeners = new Set<LibraryListener>();

  constructor(private readonly storage: LibraryStorage) {}

  get current(): Library | null {
    return this.currentLibrary;
  }

  /** 앱을 열 때 한 번: 이 브라우저에 저장된 도서관을 읽음 (없으면 null) */
  async loadFromThisDevice(): Promise<Library | null> {
    this.currentLibrary = await this.storage.loadLibrary();
    return this.currentLibrary;
  }

  /** 새 도서관으로 바꿉니다. 저장에 성공하면 true를 돌려주고 구독자에게 알림 */
  async replace(library: Library, origin: LibraryChangeOrigin = 'thisDevice'): Promise<boolean> {
    try {
      await this.storage.saveLibrary(library);
    } catch {
      return false;
    }
    this.currentLibrary = library;
    for (const listener of this.listeners) listener(library, origin);
    return true;
  }

  /** 이 브라우저의 도서관을 지움 (로그아웃할 때 "지우기"를 고른 경우) */
  async forgetOnThisDevice(): Promise<void> {
    await this.storage.clearLibrary();
    this.currentLibrary = null;
  }

  subscribe(listener: LibraryListener): () => void {
    this.listeners.add(listener);
    return () => this.listeners.delete(listener);
  }
}
