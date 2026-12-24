import type { Library } from '../domain/model';
import { LibraryIdentity } from '../domain/LibraryIdentity';
import type { LibraryMerger } from '../domain/LibraryMerger';
import type { LibraryStorage } from '../ports/LibraryStorage';
import { NoOtherWindows, type OtherWindows } from '../ports/OtherWindows';

/** 도서관이 바뀐 까닭: 이 창에서 고침 · 서버에서 받아 합침 · 백업을 불러옴(통째로 바꿈) · 다른 창(작은 창 등)에서 고침 */
export type LibraryChangeOrigin = 'thisDevice' | 'cloud' | 'import' | 'otherWindow';

export type LibraryListener = (library: Library, origin: LibraryChangeOrigin) => void;

/**
 * 지금 도서관을 들고 있는 단 한 곳 (Single source of truth).
 *
 * - 화면은 도서관을 직접 들고 있지 않고, 여기에 "바꿔 주세요"(replace)를 부탁한 뒤 알림을 받아 그립니다.
 * - replace는 **저장이 된 뒤에만** 알립니다. 저장에 실패하면 false를 돌려주고 화면은 그대로입니다.
 * - 작은 창(/mini)과 큰 창을 함께 열어도 서로 덮어쓰지 않게, 다른 창이 저장하면 다시 읽고,
 *   그 뒤로 이 창에서 저장할 때는 저장된 것과 합칩니다 (AI가 읽는 몇 초 사이에 다른 창에서 고친 것도 남도록, 12/24).
 * - LibrarySync도 여기를 구독해 "이 기기에서 고침"이면 서버에 올리고, 서버에서 받은 것은 여기에 넣습니다.
 */
export class LibraryKeeper {
  private currentLibrary: Library | null = null;
  private readonly listeners = new Set<LibraryListener>();

  private readonly forgottenListeners = new Set<() => void>();
  /** 다른 창이 한 번이라도 저장했는가. 창이 하나뿐이면 합칠 것이 없으므로 그냥 저장 */
  private anotherWindowHasSaved = false;

  constructor(
    private readonly storage: LibraryStorage,
    private readonly merger: LibraryMerger,
    private readonly otherWindows: OtherWindows = new NoOtherWindows(),
  ) {
    this.otherWindows.onStorageChanged(() => void this.readWhatAnotherWindowSaved());
  }

  get current(): Library | null {
    return this.currentLibrary;
  }

  /** 앱을 열 때 한 번: 이 브라우저에 저장된 도서관을 읽음 (없으면 null) */
  async loadFromThisDevice(): Promise<Library | null> {
    this.currentLibrary = await this.storage.loadLibrary();
    return this.currentLibrary;
  }

  /**
   * 새 도서관으로 바꿉니다. 저장에 성공하면 true를 돌려주고 구독자에게 알림.
   * 백업 불러오기('import')와 서버에서 받은 것('cloud')은 이미 정해진 도서관이라 여기서 다시 합치지 않습니다.
   */
  async replace(library: Library, origin: LibraryChangeOrigin = 'thisDevice'): Promise<boolean> {
    // 백업을 불러와도 "이 계정의 도서관"이라는 번호는 그대로. 번호까지 바뀌면 동기화가 다른 도서관으로 보고 서버 것으로 되돌림
    let saved = origin === 'import' && this.currentLibrary ? LibraryIdentity.keep(library, this.currentLibrary) : library;
    try {
      await this.otherWindows.oneWindowAtATime(async () => {
        if (origin === 'thisDevice' && this.anotherWindowHasSaved) {
          const inStorage = await this.storage.loadLibrary();
          // 다른 창에서 도서관을 비웠거나 처음부터 다시 시작했으면, 이 창이 들고 있던 옛 책을 되살리지 않음 (12/24)
          if (inStorage ? !LibraryIdentity.isSame(library, inStorage) : this.currentLibrary) throw new Error('다른 창에서 도서관이 바뀌었어요');
          if (inStorage) saved = this.merger.merge(library, inStorage).library;
        }
        await this.storage.saveLibrary(saved);
      });
    } catch {
      return false;
    }
    this.currentLibrary = saved;
    this.otherWindows.tellStorageChanged();
    this.tellListeners(saved, origin);
    return true;
  }

  /** 이 브라우저의 도서관을 지움 (로그아웃할 때 "지우기"를 고른 경우) */
  async forgetOnThisDevice(): Promise<void> {
    await this.storage.clearLibrary();
    this.currentLibrary = null;
    this.otherWindows.tellStorageChanged();
  }

  /** 다른 창에서 도서관을 지웠을 때. 이 창이 들고 있던 것을 다시 저장해 되살리지 않도록 화면이 처음부터 다시 엶 */
  onForgottenInAnotherWindow(listener: () => void): () => void {
    this.forgottenListeners.add(listener);
    return () => this.forgottenListeners.delete(listener);
  }

  subscribe(listener: LibraryListener): () => void {
    this.listeners.add(listener);
    return () => this.listeners.delete(listener);
  }

  private async readWhatAnotherWindowSaved(): Promise<void> {
    this.anotherWindowHasSaved = true;
    let inStorage: Library | null;
    try {
      inStorage = await this.storage.loadLibrary();
    } catch {
      return; // 읽지 못하면 보던 것을 그대로 둠. 이 창에서 저장할 때 다시 읽어 합침
    }
    if (inStorage) {
      this.currentLibrary = inStorage;
      this.tellListeners(inStorage, 'otherWindow');
    } else if (this.currentLibrary) {
      this.currentLibrary = null;
      for (const listener of this.forgottenListeners) listener();
    }
  }

  private tellListeners(library: Library, origin: LibraryChangeOrigin): void {
    for (const listener of this.listeners) listener(library, origin);
  }
}
