import type { Item, Library, Shelf } from './model';

/**
 * 도서관에서 찾기만 하는 도우미 (아무것도 바꾸지 않음).
 * 여러 클래스와 화면이 함께 쓰므로 한곳에 둡니다.
 */
export class LibraryLookup {
  static findItem(library: Library, itemId: string): Item | undefined {
    return library.items.find((item) => item.id === itemId);
  }

  static findShelf(library: Library, shelfId: string | null): Shelf | undefined {
    return shelfId ? library.shelves.find((shelf) => shelf.id === shelfId) : undefined;
  }

  /** 새로운 도서: 아직 해내거나 습득하지 않은 자료 */
  static itemsWaitingInNewBooks(library: Library): Item[] {
    return library.items.filter((item) => item.where === 'new');
  }

  /** 서가에 꽂힌 자료 (창고에 치워 둔 책은 빼고) */
  static itemsOnShelf(library: Library, shelfId: string): Item[] {
    return library.items.filter((item) => item.where === 'shelf' && item.shelfId === shelfId && !item.storedAt);
  }

  /** 창고에 치워 둔 책 한 권들 (서가째 보관한 서가의 책은 여기에 들지 않음: 그 책은 서가와 함께 창고에 있음) */
  static booksInStorage(library: Library): Item[] {
    return library.items.filter((item) => item.where === 'shelf' && !!item.storedAt);
  }

  /** 같은 링크를 이미 맡겼는지 (http · www · 끝 슬래시는 무시하고 비교) */
  static findItemWithSameLink(library: Library, link: string): Item | undefined {
    const normalize = (url: string) => url.trim().replace(/^https?:\/\//, '').replace(/^www\./, '').replace(/\/$/, '');
    return library.items.find((item) => item.src && normalize(item.src) === normalize(link));
  }
}
