import type { Library } from './model';

/**
 * "같은 도서관인가"를 가리는 번호 (12/24, 서버가 원본인 동기화).
 *
 * 왜 필요한가: 한 기기에서 "처음부터 다시 시작"을 하면, 다른 창 · 메뉴바 앱에는 옛 도서관 사본이 남아 있습니다.
 * 두 도서관을 그냥 합치면 지운 책이 되살아나므로, 번호가 다르면 합치지 않고 서버의 것을 따릅니다.
 *
 * 번호가 없는 옛 도서관(12/24 이전)은 처음 연 날로 번호를 대신합니다. 같은 계정의 사본끼리는 처음 연 날이 같습니다.
 */
export class LibraryIdentity {
  static of(library: Library): string {
    return library.libraryId ?? `opened-${library.createdAt}`;
  }

  static isSame(a: Library, b: Library): boolean {
    return LibraryIdentity.of(a) === LibraryIdentity.of(b);
  }

  /** 내용은 library, 번호는 known의 것. 백업을 불러오거나 온보딩을 마쳤을 때 "이 계정의 도서관"으로 이어지게 함 */
  static keep(library: Library, known: Library): Library {
    return { ...library, libraryId: LibraryIdentity.of(known) };
  }
}
