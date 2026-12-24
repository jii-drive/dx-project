import type { PageInfo } from '../ports/PageReader';
import { PageInfoExtractor } from './PageInfoExtractor';

/**
 * 보통 방법으로는 글이 안 읽히는 사이트의 사정 (12/24 더함). 순수 코드.
 * - 네이버 블로그: 보통 주소에는 빈 틀만 있고 글은 안쪽 창에 있음 → 글이 바로 든 모바일 주소로 바꿔 엶
 * - 유튜브: 화면을 나중에 그려서 본문이 없음 → 페이지 안에 적힌 영상 제목과 "더보기" 설명을 읽음 (영상 속 말은 읽지 못함).
 *   페이지가 막히면 공식 제목 주소에서 제목만 읽음
 */
export class SpecialSites {
  /** 글이 실제로 들어 있는 주소. 특별한 사이트가 아니면 받은 주소 그대로 */
  static readableAddress(url: URL): URL {
    const host = url.hostname.toLowerCase().replace(/^(www|m)\./, '');
    if (host === 'blog.naver.com') {
      const [, id, number] = url.pathname.match(/^\/([\w-]+)\/(\d+)\/?$/) ?? [];
      const blogId = id ?? url.searchParams.get('blogId');
      const post = number ?? url.searchParams.get('logNo');
      if (blogId && post && /^[\w-]+$/.test(blogId) && /^\d+$/.test(post)) return new URL(`https://m.blog.naver.com/${blogId}/${post}`);
    }
    const video = SpecialSites.youTubeVideoId(url);
    return video ? new URL(`https://www.youtube.com/watch?v=${video}`) : url;
  }

  /** 유튜브 영상 번호 (보통 · 짧은 주소 · 쇼츠 · 라이브). 영상이 아니면 null */
  static youTubeVideoId(url: URL): string | null {
    const host = url.hostname.toLowerCase().replace(/^(www|m|music)\./, '');
    const id =
      host === 'youtu.be'
        ? url.pathname.slice(1).split('/')[0]
        : host === 'youtube.com'
          ? (url.pathname.match(/^\/(?:shorts|live|embed)\/([^/]+)/)?.[1] ?? (url.pathname === '/watch' ? url.searchParams.get('v') : null))
          : null;
    return id && /^[\w-]{6,20}$/.test(id) ? id : null;
  }

  /** 유튜브가 공식으로 열어 둔 제목 주소 (oEmbed). 영상 페이지는 배포 서버의 요청을 자주 막지만(429) 여기는 열림 */
  static videoTitleAddress(videoId: string): URL {
    const address = new URL('https://www.youtube.com/oembed?format=json');
    address.searchParams.set('url', `https://www.youtube.com/watch?v=${videoId}`);
    return address;
  }

  /** 영상 설명까지 받았으면 더 받지 않아도 됨 (유튜브 페이지는 1.5MB나 되므로) */
  static hasWholeVideoDescription(html: string): boolean {
    return SpecialSites.jsonText(html, 'shortDescription') !== null;
  }

  /** 유튜브 페이지에서 제목과 "더보기" 설명. 찾지 못하면 null */
  static youTubeInfo(html: string, maxTextChars: number): PageInfo | null {
    const text = SpecialSites.jsonText(html, 'shortDescription');
    // 사람인지 묻는 페이지에는 영상 정보가 빠지고, 같은 이름의 다른 칸 뒤로 "좋아요 3250만" 단추가 옴 → 영상 번호로 시작하는 진짜 칸만 믿음
    const details = html.indexOf('"videoDetails":{"videoId"');
    const title = (details >= 0 && SpecialSites.jsonText(html.slice(details, details + 5000), 'title')) || '';
    if (!title && !text) return null;
    const description = PageInfoExtractor.clean(text ?? '');
    // text(본문)가 아니라 description에 둠: 사서가 "설명만 보고 정리했어요"라고 솔직하게 말하게
    return { title: title.slice(0, 200), description: description.slice(0, maxTextChars), text: '' };
  }

  /** 페이지 안 JSON에서 "key":"…" 값을 꺼냄 (\n · \" 같은 표시를 풀어서). 끝까지 없으면 null */
  private static jsonText(html: string, key: string): string | null {
    const label = `"${key}":"`;
    const start = html.indexOf(label);
    if (start < 0) return null;
    let end = start + label.length;
    while (end < html.length && html[end] !== '"') end += html[end] === '\\' ? 2 : 1;
    if (end >= html.length) return null;
    try {
      return JSON.parse(html.slice(start + label.length - 1, end + 1)) as string;
    } catch {
      return null;
    }
  }
}
