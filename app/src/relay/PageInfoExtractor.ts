import type { PageInfo } from '../ports/PageReader';

/**
 * HTML에서 사서에게 줄 것만 뽑는 순수 코드 (브라우저 · Worker · 시험 어디서나 같음).
 * 정규식으로 가볍게 읽습니다: 제목 · 설명 · 본문 앞부분만 필요하고, 페이지를 그대로 보여 줄 일은 없어서입니다.
 */
export class PageInfoExtractor {
  constructor(private readonly maxTextChars = 3000) {}

  extract(html: string): PageInfo {
    const head = html.slice(0, 200_000);
    const title = PageInfoExtractor.meta(head, 'og:title') || PageInfoExtractor.tagText(head, 'title');
    const description = PageInfoExtractor.meta(head, 'og:description') || PageInfoExtractor.meta(head, 'description');
    return {
      title: PageInfoExtractor.clean(title).slice(0, 200),
      description: PageInfoExtractor.clean(description).slice(0, 500),
      text: this.bodyText(html),
    };
  }

  /** 본문 글: 스크립트 · 스타일 · 메뉴처럼 내용이 아닌 부분을 걷어 내고 앞부분만 */
  private bodyText(html: string): string {
    const body = (html.match(/<body[\s\S]*$/i) ?? [html])[0]
      .replace(/<(script|style|noscript|svg|nav|header|footer|form|iframe)[\s\S]*?<\/\1>/gi, ' ')
      .replace(/<br\s*\/?>|<\/(p|div|li|h[1-6])>/gi, '\n')
      .replace(/<[^>]+>/g, ' ');
    return PageInfoExtractor.clean(body).slice(0, this.maxTextChars);
  }

  /** <meta property="og:title" content="…"> 와 <meta content="…" name="description"> 둘 다 읽음 */
  private static meta(html: string, name: string): string {
    const escaped = name.replace(/[.:]/g, '\\$&');
    const nameFirst = new RegExp(`<meta[^>]+(?:property|name)=["']${escaped}["'][^>]*content=["']([^"']*)["']`, 'i');
    const contentFirst = new RegExp(`<meta[^>]+content=["']([^"']*)["'][^>]*(?:property|name)=["']${escaped}["']`, 'i');
    return (html.match(nameFirst) ?? html.match(contentFirst) ?? [])[1] ?? '';
  }

  private static tagText(html: string, tag: string): string {
    return (html.match(new RegExp(`<${tag}[^>]*>([\\s\\S]*?)</${tag}>`, 'i')) ?? [])[1] ?? '';
  }

  /** HTML 글자 표시(&amp; 등)를 풀고 빈칸을 줄임 */
  private static clean(text: string): string {
    return text
      .replace(/&nbsp;/g, ' ')
      .replace(/&amp;/g, '&')
      .replace(/&lt;/g, '<')
      .replace(/&gt;/g, '>')
      .replace(/&quot;/g, '"')
      .replace(/&#39;|&#x27;/g, "'")
      .replace(/&#(\d+);/g, (_, code) => String.fromCodePoint(Number(code)))
      .replace(/[ \t\r\f\v]+/g, ' ')
      .replace(/\s*\n\s*/g, '\n')
      .replace(/\n{2,}/g, '\n')
      .trim();
  }
}
