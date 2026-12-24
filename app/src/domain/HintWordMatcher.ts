/**
 * 글에서 짐작 낱말을 찾습니다 (순수 코드). 서가 짐작(ItemClassifier) · 주제 묶기(ShelfSuggester) · 낱말 배우기가 함께 씁니다.
 *
 * - 한글 낱말은 글 안 어디에 있어도 맞는 것으로 봅니다 ("여행" → "여행지").
 * - 영어 낱말은 낱말의 시작에서만 봅니다. 'ai'가 email에, 'rc'가 search에 걸리지 않게 하려고요.
 *   세 글자 이하의 짧은 낱말은 끝도 맞아야 합니다 ('lc'가 lcd에 걸리지 않게).
 */
export class HintWordMatcher {
  static matches(text: string, word: string): boolean {
    const lowerText = text.toLowerCase();
    const lowerWord = word.trim().toLowerCase();
    if (!lowerWord) return false;
    if (!/^[a-z0-9 ]+$/.test(lowerWord)) return lowerText.includes(lowerWord);
    const end = lowerWord.length <= 3 ? '(?![a-z0-9])' : '';
    return new RegExp(`(?<![a-z0-9])${lowerWord}${end}`).test(lowerText);
  }

  /**
   * 후보마다 맞은 낱말 수를 세어, 가장 많이 맞은 후보들을 돌려줍니다 (비기면 여럿, 하나도 안 맞으면 빈 목록).
   * 다른 후보의 더 긴 낱말 안에 든 짧은 낱말은 세지 않습니다: "머신러닝"은 "러닝"이 아니므로.
   */
  static best<T>(text: string, candidates: { value: T; words: string[] }[]): T[] {
    const matched = candidates.map((c) => ({
      value: c.value,
      words: [...new Set(c.words.map((w) => w.trim().toLowerCase()))].filter((w) => HintWordMatcher.matches(text, w)),
    }));
    const everyWord = matched.flatMap((m) => m.words);
    const isInsideLongerWord = (word: string) => {
      const longer = everyWord.filter((other) => other !== word && other.includes(word));
      if (!longer.length) return false;
      // 긴 낱말을 지운 글에도 짧은 낱말이 따로 있으면 그대로 셈 ("러닝하며 듣는 머신러닝 강의")
      const rest = longer.reduce((left, other) => left.split(other).join(' '), text.toLowerCase());
      return !HintWordMatcher.matches(rest, word);
    };
    const scored = matched.map((m) => ({ value: m.value, score: m.words.filter((w) => !isInsideLongerWord(w)).length }));
    const top = Math.max(0, ...scored.map((s) => s.score));
    return top ? scored.filter((s) => s.score === top).map((s) => s.value) : [];
  }
}
