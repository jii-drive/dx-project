import { PageInfoExtractor } from './PageInfoExtractor';

export type PageFetch = (url: string, init: RequestInit) => Promise<Response>;

export interface PageRelayRules {
  /** 기다리는 밀리초 */
  timeoutMs: number;
  /** 읽는 최대 크기(바이트). 큰 파일을 끝까지 받지 않으려고 */
  maxBytes: number;
}

/**
 * 링크 페이지 읽기 중계 (Cloudflare Worker, 12/23 더함).
 * POST /api/page/read  { "url": "https://…" }  →  { "title", "description", "text" }
 *
 * 지키는 것:
 * - 우리 사이트에서 온 요청만 받습니다 (다른 사이트가 이 중계로 남의 페이지를 긁지 못하게).
 * - http · https 주소만, 내 컴퓨터 · 사내망 주소(localhost, 10.x, 192.168.x …)는 열지 않습니다.
 * - 쿠키 · 로그인 정보 없이 엽니다. 그래서 로그인해야 보이는 페이지는 제목 정도만 읽힙니다.
 * - 읽은 내용과 주소를 저장하거나 기록하지 않고, 뽑은 글만 돌려줍니다.
 */
export class PageRelay {
  static readonly path = '/api/page/read';

  constructor(
    private readonly rules: PageRelayRules,
    private readonly pageFetch: PageFetch = (url, init) => fetch(url, init),
    private readonly extractor = new PageInfoExtractor(),
  ) {}

  handles(request: Request): boolean {
    return new URL(request.url).pathname === PageRelay.path;
  }

  async relay(request: Request): Promise<Response> {
    if (request.method !== 'POST') return PageRelay.answer(405, { error: 'POST만 받아요' });
    const origin = request.headers.get('Origin');
    if (origin && origin !== new URL(request.url).origin) return PageRelay.answer(403, { error: '다른 사이트에서는 쓸 수 없어요' });
    let target: URL;
    try {
      target = new URL(String(((await request.json()) as { url?: unknown }).url ?? ''));
    } catch {
      return PageRelay.answer(400, { error: '링크 모양이 아니에요' });
    }
    if (!PageRelay.isPublicWebAddress(target)) return PageRelay.answer(400, { error: '열 수 없는 주소예요' });

    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), this.rules.timeoutMs);
    try {
      const page = await this.pageFetch(target.toString(), {
        // 평범한 브라우저처럼 보여야 제목 · 설명을 주는 사이트가 많음. 쿠키 · 로그인 정보는 보내지 않음
        headers: { 'User-Agent': 'Mozilla/5.0 (compatible; SoniaLibrarian/1.0)', Accept: 'text/html', 'Accept-Language': 'ko,en;q=0.8' },
        redirect: 'follow',
        signal: controller.signal,
      });
      if (!page.ok) return PageRelay.answer(502, { error: `페이지가 ${page.status}로 답했어요` });
      if (!(page.headers.get('Content-Type') ?? '').includes('html')) return PageRelay.answer(415, { error: '글 페이지가 아니에요' });
      const html = await this.readUpTo(page, this.rules.maxBytes);
      return PageRelay.answer(200, this.extractor.extract(html));
    } catch {
      return PageRelay.answer(504, { error: controller.signal.aborted ? '페이지가 너무 오래 걸려요' : '페이지를 열지 못했어요' });
    } finally {
      clearTimeout(timer);
    }
  }

  /** 앞부분만 읽고 멈춤 (제목 · 설명은 대개 앞에 있음) */
  private async readUpTo(page: Response, maxBytes: number): Promise<string> {
    if (!page.body) return '';
    const reader = page.body.getReader();
    const decoder = new TextDecoder();
    let html = '';
    let received = 0;
    while (received < maxBytes) {
      const { done, value } = await reader.read();
      if (done) break;
      received += value.length;
      html += decoder.decode(value, { stream: true });
    }
    await reader.cancel().catch(() => undefined);
    return html;
  }

  /** 공개된 웹 주소인가: http(s)이고, 내 컴퓨터 · 사내망 · 숫자만 쓴 사설 주소가 아님 */
  static isPublicWebAddress(url: URL): boolean {
    if (url.protocol !== 'http:' && url.protocol !== 'https:') return false;
    const host = url.hostname.toLowerCase().replace(/^\[|\]$/g, '');
    if (host === 'localhost' || host.endsWith('.localhost') || host.endsWith('.local') || host.endsWith('.internal')) return false;
    if (/^(127\.|10\.|0\.|169\.254\.|192\.168\.|172\.(1[6-9]|2\d|3[01])\.)/.test(host)) return false;
    if (host.includes(':')) return false; // IPv6 주소는 열지 않음 (사설 주소를 가리기 어려워서)
    return host.includes('.');
  }

  private static answer(status: number, body: unknown): Response {
    return new Response(JSON.stringify(body), { status, headers: { 'Content-Type': 'application/json; charset=utf-8', 'Cache-Control': 'no-store' } });
  }
}
