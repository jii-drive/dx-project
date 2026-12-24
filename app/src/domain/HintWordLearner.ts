import type { ShelfKind } from '../config';
import { HintWordMatcher } from './HintWordMatcher';
import { LibraryLookup } from './LibraryLookup';
import type { Item, Library, Shelf } from './model';

/**
 * 사서가 배우기 (12/24 기획자 결정): 사용자가 책의 꽂을 곳을 직접 고르면,
 * 그 책 제목에서 "다음에도 이 서가로 보낼 낱말" 후보를 골라 물어봅니다. 서가 미정이 쌓이는 원인을 줄이려는 것입니다.
 *
 * 스스로 외우지 않고 늘 사용자가 고르게 합니다. 제목의 낱말이 정말 그 서가의 낱말인지는 규칙으로 알 수 없어서요.
 * 한 번 "괜찮아요"라고 한 낱말은 다시 묻지 않습니다 (Library.shelfAsks.declinedWords).
 */
export class HintWordLearner {
  /** 어느 서가에나 나올 수 있어 배우면 오히려 헷갈리는 낱말 */
  private static readonly tooCommon = new Set(
    '추천 정리 방법 후기 모음 하기 최고 오늘 내일 이번 주말 가이드 완벽 초보 초보자 필수 총정리 소개 리뷰 영상 블로그 사이트 링크 메모 정보 이유 사람 우리 진짜 그냥 위한 있는 없는 하는 되는 좋은 원본 할일 the and for with how best top www com youtube instagram'.split(' '),
  );

  constructor(private readonly shelfKinds: Record<string, ShelfKind>) {}

  /** 서가가 지금 쓰는 낱말: 서가만의 낱말이 있으면 그것, 없으면 종류의 낱말 */
  wordsOf(shelf: Shelf): string[] {
    return shelf.hintWords ?? this.shelfKinds[shelf.kind]?.hintWords ?? [];
  }

  /** 배울 만한 낱말 (많아야 limit개). 이미 어느 서가든 아는 낱말 · 거절한 낱말은 빼고, 그 서가의 다른 책에도 나온 낱말을 앞에 */
  wordsToLearn(library: Library, item: Item, shelfId: string, limit = 2): string[] {
    const shelf = LibraryLookup.findShelf(library, shelfId);
    if (!shelf || item.unreadable) return [];
    const known = library.shelves.flatMap((s) => this.wordsOf(s));
    const declined = new Set(library.shelfAsks?.declinedWords ?? []);
    const siblings = library.items.filter((other) => other.id !== item.id && other.shelfId === shelfId);
    const seenInSiblings = (word: string) => siblings.filter((other) => HintWordMatcher.matches(other.title, word)).length;
    const words = [...new Set(HintWordLearner.splitWords(item.title))].filter(
      (word) => !HintWordLearner.tooCommon.has(word) && !declined.has(word) && !known.some((k) => HintWordMatcher.matches(word, k)),
    );
    return words
      .map((word) => ({ word, seen: seenInSiblings(word) }))
      .sort((a, b) => b.seen - a.seen || b.word.length - a.word.length)
      .slice(0, limit)
      .map((w) => w.word);
  }

  /** 제목 → 낱말. 숫자 · 한 글자는 빼고, 긴 낱말 끝의 조사를 떼어 냄 ("러닝화를" → "러닝화") */
  private static splitWords(title: string): string[] {
    return title
      .toLowerCase()
      .split(/[^가-힣a-z0-9]+/)
      .map((word) => (/^[가-힣]{3,}$/.test(word) ? word.replace(/(에서|으로|까지|부터|을|를|은|는|이|가|의|에|와|과|로)$/, '') : word))
      .filter((word) => (/^[가-힣]{2,10}$/.test(word) || /^[a-z][a-z0-9]{2,14}$/.test(word)) && !/(하기|하는|했다|해요|이란)$/.test(word));
  }
}
