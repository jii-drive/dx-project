import { describe, expect, it } from 'vitest';
import { PageInfoExtractor } from '../src/relay/PageInfoExtractor';
import { PageRelay, type PageFetch } from '../src/relay/PageRelay';

const site = 'https://sonia.example.dev';
const recipeHtml = `<html><head><title>그냥 제목</title>
<meta property="og:title" content="백종원 김치찌개 황금 레시피">
<meta content="돼지고기와 묵은지로 끓이는 &amp; 쉬운 방법" name="description">
<script>var x = "숨겨야 할 글";</script><style>.a{}</style></head>
<body><nav>메뉴 메뉴</nav><h1>김치찌개</h1><p>1. 김치를 볶는다</p><p>2. 물을 붓고 끓인다</p><footer>저작권</footer></body></html>`;

function relayWith(html: string, contentType = 'text/html; charset=utf-8', status = 200) {
  const opened: { url: string; init: RequestInit }[] = [];
  const pageFetch: PageFetch = async (url, init) => {
    opened.push({ url, init });
    return new Response(html, { status, headers: { 'Content-Type': contentType } });
  };
  return { relay: new PageRelay({ timeoutMs: 1000, maxBytes: 100_000 }, pageFetch), opened };
}
const ask = (url: string, origin = site) =>
  new Request(`${site}${PageRelay.path}`, { method: 'POST', headers: { 'Content-Type': 'application/json', Origin: origin }, body: JSON.stringify({ url }) });

describe('PageInfoExtractor (페이지에서 사서에게 줄 것만 뽑기)', () => {
  it('og 제목 · 설명을 먼저 읽고, 본문에서 스크립트 · 메뉴 · 바닥글을 걷어 낸다', () => {
    const page = new PageInfoExtractor().extract(recipeHtml);
    expect(page.title).toBe('백종원 김치찌개 황금 레시피');
    expect(page.description).toBe('돼지고기와 묵은지로 끓이는 & 쉬운 방법');
    expect(page.text).toContain('김치를 볶는다');
    expect(page.text).not.toMatch(/숨겨야|메뉴|저작권/);
  });

  it('og가 없으면 <title>을 쓰고, 본문은 정한 길이까지만', () => {
    const page = new PageInfoExtractor(10).extract('<title>제목만</title><body>' + '가'.repeat(50) + '</body>');
    expect(page.title).toBe('제목만');
    expect(page.text).toHaveLength(10);
  });
});

describe('PageRelay (링크 페이지 읽기 중계)', () => {
  it('페이지를 쿠키 없이 열어 제목 · 설명 · 본문만 돌려준다', async () => {
    const { relay, opened } = relayWith(recipeHtml);
    const answer = await relay.relay(ask('https://blog.example.com/kimchi'));
    expect(answer.status).toBe(200);
    expect(await answer.json()).toMatchObject({ title: '백종원 김치찌개 황금 레시피' });
    expect(Object.keys(opened[0].init.headers as Record<string, string>)).not.toContain('Cookie');
  });

  it('다른 사이트 · 내 컴퓨터 · 사내망 · http가 아닌 주소는 열지 않는다', async () => {
    const { relay, opened } = relayWith(recipeHtml);
    expect((await relay.relay(ask('https://blog.example.com/a', 'https://evil.test'))).status).toBe(403);
    for (const url of ['http://localhost:5173', 'http://127.0.0.1/admin', 'http://192.168.0.1', 'http://10.0.0.5/x', 'file:///etc/passwd', 'ftp://example.com', 'not a link'])
      expect((await relay.relay(ask(url))).status).toBe(400);
    expect(opened).toHaveLength(0);
  });

  it('글 페이지가 아니거나 오류로 답하면 읽지 않는다', async () => {
    expect((await relayWith('%PDF', 'application/pdf').relay.relay(ask('https://ex.com/a.pdf'))).status).toBe(415);
    expect((await relayWith('', 'text/html', 404).relay.relay(ask('https://ex.com/gone'))).status).toBe(502);
  });
});
