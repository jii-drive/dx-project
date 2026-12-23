import type { PageInfo, PageReader } from '../ports/PageReader';
import { PageRelay } from '../relay/PageRelay';

/**
 * 소냐 사이트의 중계(/api/page/read)에 링크 페이지를 읽어 달라고 부탁합니다.
 * 링크 주소는 요청 본문(POST)에 담아 보냅니다 (주소창 · 기록에 남지 않게).
 * 무엇이 잘못되든 null을 돌려주고, 사서는 주소만으로 이어서 판단합니다.
 */
export class RelayPageReader implements PageReader {
  constructor(private readonly fetchFn: (url: string, init: RequestInit) => Promise<Response> = (url, init) => fetch(url, init)) {}

  async read(link: string): Promise<PageInfo | null> {
    try {
      const answer = await this.fetchFn(PageRelay.path, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ url: link.trim() }),
      });
      if (!answer.ok) return null;
      const page = (await answer.json()) as Partial<PageInfo>;
      const info = { title: String(page.title ?? ''), description: String(page.description ?? ''), text: String(page.text ?? '') };
      return info.title || info.description || info.text ? info : null;
    } catch {
      return null;
    }
  }
}
