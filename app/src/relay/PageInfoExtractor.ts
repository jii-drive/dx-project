import type { PageInfo } from '../ports/PageReader';

/**
 * HTML에서 사서에게 줄 것만 뽑는 순수 코드 (브라우저 · Worker · 시험 어디서나 같음).
 * 페이지를 그대로 보여 줄 일은 없어서, HTML을 다 해석하지 않고 글자 찾기로 가볍게 읽습니다.
 *
 * 본문 고르기 (12/24 고침): 전에는 페이지 맨 앞부터 3,000자를 잘라서 메뉴 · 광고가 자리를 차지했습니다.
 * 이제 "진짜 글이 든 상자"를 먼저 찾고, 없을 때만 페이지 전체에서 메뉴 줄을 걷어 냅니다.
 *   1. 검색엔진용 요리법 정보(재료 · 순서)가 있으면 맨 앞에 둠
 *   2. 본문 상자: 블로그 · 매체가 흔히 쓰는 이름 → <article> → <main>
 *   3. 못 찾으면 페이지 전체에서 링크만 줄줄이 이어진 곳(메뉴)을 뺌
 */
export class PageInfoExtractor {
  /** 본문 상자에 흔히 붙는 이름 (네이버 블로그 · 브런치 · 티스토리 · 위키백과 · 워드프레스 · 언론사) */
  private static readonly bodyBoxNames =
    /(?:^|\s)(?:se-main-container|post_ct|wrap_body|tt_article_useless_p_margin|contents_style|mw-parser-output|entry-content|post-content|article-body|article_body|articleBody|article-content|article_view|newsct_article|dic_area|articeBody|article-detail-server)(?:\s|$)/;
  /** 이보다 짧으면 본문 상자를 잘못 짚은 것으로 보고 다음 방법으로 */
  private static readonly shortestBody = 200;
  /** 링크만 있는 줄이 이만큼 이어지면 메뉴로 봄 */
  private static readonly menuRunLength = 4;
  /** 태그를 지울 때 "링크 글"을 표시해 두는 글자 (페이지 글에는 나오지 않는 제어 문자) */
  private static readonly linkStart = '\u0001';
  private static readonly linkEnd = '\u0002';

  constructor(private readonly maxTextChars = 12_000) {}

  extract(html: string): PageInfo {
    const head = html.slice(0, 200_000);
    const title = PageInfoExtractor.meta(head, 'og:title') || PageInfoExtractor.tagText(head, 'title');
    const description = PageInfoExtractor.meta(head, 'og:description') || PageInfoExtractor.meta(head, 'description');
    return {
      title: PageInfoExtractor.clean(title).slice(0, 200),
      description: PageInfoExtractor.clean(description).slice(0, 500),
      text: this.bodyText(html).slice(0, this.maxTextChars),
    };
  }

  private bodyText(html: string): string {
    const structured = PageInfoExtractor.structuredData(html);
    const recipe = PageInfoExtractor.recipeText(structured);
    const bodyStart = html.search(/<body\b/i);
    const body = (bodyStart < 0 ? html : html.slice(bodyStart))
      .replace(/<!--[\s\S]*?-->/g, ' ')
      .replace(/<(script|style|noscript|svg|template|iframe)\b[\s\S]*?<\/\1\s*>/gi, ' ');

    const box = PageInfoExtractor.bodyBoxText(body);
    // 요리법 정보가 있으면 상자를 찾은 때에만 글을 덧붙임 (전체 페이지에는 추천 요리 · 광고가 섞이므로)
    if (recipe) return box ? `${recipe}\n\n${box}` : recipe;
    if (box) return box;
    // 화면은 나중에 그려도 검색엔진용 정보에는 글을 넣어 두는 매체가 있음
    const article = PageInfoExtractor.clean(PageInfoExtractor.withoutTags(String(PageInfoExtractor.find(structured, 'articleBody') ?? '')));
    if (article.length >= PageInfoExtractor.shortestBody) return article;
    return PageInfoExtractor.withoutMenus(PageInfoExtractor.toText(body, true));
  }

  // ── 본문 상자 찾기 ─────────────────────────────────────

  /** 이름이 맞는 상자 → <article> → <main> 차례로, 충분히 긴 글이 나오는 첫 번째. 없으면 빈 글 */
  private static bodyBoxText(body: string): string {
    const boxes: { named: number[]; article: number[]; main: number[] } = { named: [], article: [], main: [] };
    for (const tag of body.matchAll(/<(div|section|article|main|td)\b([^>]*)>/gi)) {
      const kind = tag[1].toLowerCase();
      const names = [...tag[2].matchAll(/\b(?:id|class)\s*=\s*["']([^"']*)["']/gi)].map((name) => name[1]);
      if (names.some((name) => PageInfoExtractor.bodyBoxNames.test(name))) boxes.named.push(tag.index);
      else if (kind === 'article') boxes.article.push(tag.index);
      else if (kind === 'main' || /\brole\s*=\s*["']main["']/i.test(tag[2])) boxes.main.push(tag.index);
    }
    for (const starts of [boxes.named, boxes.article, boxes.main]) {
      // 추천 글 카드에도 같은 이름이 붙곤 해서, 앞의 몇 개 가운데 가장 긴 것을 고름
      const longest = starts
        .slice(0, 8)
        .map((start) => PageInfoExtractor.boxFrom(body, start))
        .reduce((best, box) => (box.length > best.length ? box : best), '');
      const text = longest && PageInfoExtractor.toText(longest);
      if (text.length >= PageInfoExtractor.shortestBody) return text;
    }
    return '';
  }

  /** start에서 열린 상자를 짝이 맞는 닫는 태그까지 잘라 냄 (안에 같은 태그가 겹쳐 있어도) */
  private static boxFrom(html: string, start: number): string {
    const kind = (html.slice(start, start + 20).match(/^<([a-z]+)/i) ?? [])[1];
    if (!kind) return '';
    const tags = new RegExp(`<(/?)${kind}\\b`, 'gi');
    tags.lastIndex = start;
    let depth = 0;
    for (let tag = tags.exec(html); tag; tag = tags.exec(html)) {
      depth += tag[1] ? -1 : 1;
      if (depth === 0) return html.slice(start, tag.index);
    }
    return html.slice(start);
  }

  // ── 태그를 걷어 내고 글로 ──────────────────────────────

  private static toText(html: string, markLinks = false): string {
    const { linkStart, linkEnd } = PageInfoExtractor;
    const withoutChrome = html.replace(/<(nav|header|footer|aside|button|select|textarea)\b[\s\S]*?<\/\1\s*>/gi, ' ');
    const marked = markLinks ? withoutChrome.replace(/<a\b[^>]*>/gi, linkStart).replace(/<\/a\s*>/gi, linkEnd) : withoutChrome;
    return PageInfoExtractor.clean(PageInfoExtractor.withoutTags(marked.replace(/<br\b[^>]*>|<\/(?:p|div|li|h[1-6]|tr|dt|dd|section|blockquote|figcaption)\s*>/gi, '\n')));
  }

  /** 속성 값 안에 ">"가 든 태그도 통째로 지움 (브런치에서 속성 글자가 본문에 섞이던 것) */
  private static withoutTags(html: string): string {
    return html.replace(/<\/?[a-z](?:"[^"]*"|'[^']*'|[^'">])*>/gi, ' ').replace(/<\/?[a-z!][^>]*>/gi, ' ');
  }

  /** 링크만 있는 줄이 이어진 곳(메뉴 · 추천 목록)을 뺌. 다 빼고 남는 글이 없으면 빼지 않음 */
  private static withoutMenus(text: string): string {
    const { linkStart, linkEnd, menuRunLength, shortestBody } = PageInfoExtractor;
    const plain = (line: string) => line.replaceAll(linkStart, '').replaceAll(linkEnd, '').replace(/ +/g, ' ').trim();
    const linkPart = new RegExp(`${linkStart}[^${linkEnd}]*${linkEnd}?`, 'g');
    const lines = text.split('\n').filter((line) => plain(line));
    const isLinkOnly = lines.map((line) => line.includes(linkStart) && !/[\p{L}\p{N}]/u.test(line.replace(linkPart, '')));
    const kept: string[] = [];
    for (let i = 0; i < lines.length; ) {
      let end = i;
      while (end < lines.length && isLinkOnly[end]) end += 1;
      if (end - i < menuRunLength) kept.push(...lines.slice(i, Math.max(end, i + 1)));
      i = Math.max(end, i + 1);
    }
    const body = kept.map(plain).join('\n');
    return body.length >= shortestBody ? body : lines.map(plain).join('\n');
  }

  // ── 검색엔진용 정보 (JSON-LD) ─────────────────────────

  private static structuredData(html: string): unknown[] {
    return [...html.matchAll(/<script\b[^>]*ld\+json[^>]*>([\s\S]*?)<\/script>/gi)].flatMap((script) => {
      try {
        return [JSON.parse(script[1])];
      } catch {
        return []; // 모양이 깨진 정보는 없는 셈 침
      }
    });
  }

  /** 어느 깊이에 있든 이름이 key인 첫 값 */
  private static find(data: unknown, key: string, depth = 0): unknown {
    if (!data || typeof data !== 'object' || depth > 6) return undefined;
    if (!Array.isArray(data) && key in data) return (data as Record<string, unknown>)[key];
    for (const value of Object.values(data)) {
      const found = PageInfoExtractor.find(value, key, depth + 1);
      if (found !== undefined) return found;
    }
    return undefined;
  }

  /** 요리법: "재료"와 번호 붙은 "만드는 순서". 없으면 빈 글 */
  private static recipeText(data: unknown[]): string {
    const ingredients = PageInfoExtractor.texts(PageInfoExtractor.find(data, 'recipeIngredient'));
    const steps = PageInfoExtractor.texts(PageInfoExtractor.find(data, 'recipeInstructions'));
    if (!steps.length) return '';
    return [...(ingredients.length ? ['재료', ...ingredients.map((one) => `- ${one}`)] : []), '만드는 순서', ...steps.map((step, n) => `${n + 1}. ${step}`)].join('\n');
  }

  /** 글 · 글 목록 · { text } · 묶음({ itemListElement })을 모두 글 목록으로 */
  private static texts(value: unknown): string[] {
    if (typeof value === 'string') return [PageInfoExtractor.clean(PageInfoExtractor.withoutTags(value)).replace(/\n/g, ' ')].filter(Boolean);
    if (Array.isArray(value)) return value.flatMap((one) => PageInfoExtractor.texts(one));
    if (!value || typeof value !== 'object') return [];
    const one = value as Record<string, unknown>;
    return PageInfoExtractor.texts(one.itemListElement ?? one.text ?? one.name);
  }

  // ── 머리 정보와 글자 다듬기 ────────────────────────────

  /** <meta property="og:title" content="…"> 와 <meta content="…" name="description"> 둘 다 읽음 (따옴표 안의 다른 따옴표도) */
  private static meta(html: string, name: string): string {
    const escaped = name.replace(/[.:]/g, '\\$&');
    const isWanted = new RegExp(`\\b(?:property|name)\\s*=\\s*["']${escaped}["']`, 'i');
    for (const [tag] of html.matchAll(/<meta\b(?:"[^"]*"|'[^']*'|[^'">])*>/gi)) {
      if (!isWanted.test(tag)) continue;
      const content = tag.match(/\bcontent\s*=\s*(?:"([^"]*)"|'([^']*)')/i);
      if (content) return content[1] ?? content[2] ?? '';
    }
    return '';
  }

  private static tagText(html: string, tag: string): string {
    return (html.match(new RegExp(`<${tag}[^>]*>([\\s\\S]*?)</${tag}>`, 'i')) ?? [])[1] ?? '';
  }

  private static readonly namedCharacters: Record<string, string> = {
    nbsp: ' ', lt: '<', gt: '>', quot: '"', apos: "'", middot: '·', hellip: '…', ndash: '–', mdash: '—',
    lsquo: '‘', rsquo: '’', ldquo: '“', rdquo: '”', bull: '•', copy: '©', times: '×', deg: '°', frac12: '½', frac14: '¼',
  };

  /** HTML 글자 표시(&amp; 등)를 풀고 빈칸을 줄임 */
  static clean(text: string): string {
    return text
      .replace(/&#x([0-9a-f]{1,6});/gi, (_, code) => PageInfoExtractor.character(parseInt(code, 16)))
      .replace(/&#(\d{1,7});/g, (_, code) => PageInfoExtractor.character(Number(code)))
      .replace(/&([a-z]+\d*);/gi, (whole, name) => PageInfoExtractor.namedCharacters[name.toLowerCase()] ?? whole)
      .replace(/&amp;/g, '&')
      .replace(/[ \t\r\f\v\u00a0\u200b\ufeff]+/g, ' ')
      .replace(/\s*\n\s*/g, '\n')
      .trim();
  }

  /** 있을 수 없는 번호가 적힌 페이지 때문에 읽기가 멈추지 않게 */
  private static character(code: number): string {
    return code > 0 && code <= 0x10ffff ? String.fromCodePoint(code) : ' ';
  }
}
