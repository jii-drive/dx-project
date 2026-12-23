import { SCREEN_TEXT } from '../config';
import { LibraryLookup } from '../domain/LibraryLookup';
import type { Item, Library } from '../domain/model';

/** 화면 문구를 자연스러운 한국어로 만드는 도구 (조사 · 따옴표 · 서가 꼬리표) */
export class KoreanText {
  /** 받침에 따라 을/를 · 이/가 · 은/는 … 을 붙여 돌려줍니다. 예: withParticle('서가', '이', '가') → '서가가' */
  static withParticle(word: string, afterBatchim: string, afterVowel: string): string {
    const lastChar = word.charCodeAt(word.length - 1);
    const isHangulSyllable = lastChar >= 0xac00 && lastChar <= 0xd7a3;
    if (!isHangulSyllable) return word + afterVowel;
    return word + ((lastChar - 0xac00) % 28 ? afterBatchim : afterVowel);
  }

  /** 「제목」을 · 「제목」를 */
  static quotedWithObjectParticle(title: string): string {
    return KoreanText.withParticle(`「${title}`, '」을', '」를');
  }

  /** '일 서가' → '#일' */
  static shelfTagFromName(shelfName: string): string {
    return '#' + shelfName.replace(/\s*서가$/, '');
  }

  /** 자료의 꽂을 곳 꼬리표. 서가가 없으면 '서가 미정' */
  static shelfTagOf(library: Library, item: Item): string {
    const shelf = LibraryLookup.findShelf(library, item.shelfId);
    return shelf ? KoreanText.shelfTagFromName(shelf.name) : SCREEN_TEXT.unassignedShelf;
  }

  /** 폴더 이름: "{도서관 이름} 폴더" (12/23 기획자 요청). 도서관 이름이 비면 설정의 기본 이름 */
  static folderNameOf(library: Library): string {
    return library.libName.trim() ? `${library.libName.trim()} 폴더` : SCREEN_TEXT.soniaFolder;
  }

  static branchNameOf(item: Item): string {
    return SCREEN_TEXT.branchNames[item.branch];
  }
}
