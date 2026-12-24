import { describe, expect, it } from 'vitest';
import { PageInfoExtractor } from '../src/relay/PageInfoExtractor';
import { PageRelay, type PageFetch } from '../src/relay/PageRelay';
import { SpecialSites } from '../src/relay/SpecialSites';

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
  return { relay: new PageRelay({ timeoutMs: 1000, maxBytes: 100_000, maxTextChars: 12_000 }, pageFetch), opened };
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

const long = (word: string) => `${word} `.repeat(120);

describe('본문만 고르기 (12/24)', () => {
  const read = (html: string, max?: number) => new PageInfoExtractor(max).extract(html).text;

  it('앞에 메뉴 · 광고가 길어도 본문 상자의 글만 준다 (안에 상자가 겹쳐 있어도)', () => {
    const text = read(`<body><div>${'<a href="#">광고</a>'.repeat(500)}</div><div class="wrap entry-content"><div><p>${long('본문')}</p></div><p>마지막 문단</p></div><div>댓글 창</div></body>`);
    expect(text).toMatch(/^본문/);
    expect(text).toContain('마지막 문단');
    expect(text).not.toMatch(/광고|댓글/);
  });

  it('article이 여럿이면 가장 긴 것이 본문이다 (나머지는 추천 글 카드)', () => {
    expect(read(`<body><article>추천 글</article><article>${long('진짜')}</article></body>`)).toMatch(/^진짜/);
  });

  it('상자를 못 찾으면 링크만 이어진 메뉴 줄을 빼고, 글 속 링크는 남긴다', () => {
    const menu = ['홈', '랭킹', '이벤트', '브랜드', '회원가입'].map((name) => `<li><a href="#">${name}</a></li>`).join('');
    const text = read(`<body><ul>${menu}</ul><p>${long('내용')}<a href="#">참고 글</a>을 보세요</p></body>`);
    expect(text).not.toContain('회원가입');
    expect(text).toContain('참고 글');
  });

  it('링크뿐인 추천 목록 페이지는 비우지 않고 그대로 준다', () => {
    const list = ['책 하나', '책 둘', '책 셋', '책 넷', '책 다섯'].map((name) => `<li><a href="#">${name}</a></li>`).join('');
    expect(read(`<body><ul>${list}</ul></body>`)).toContain('책 셋');
  });

  it('검색엔진용 요리법 정보가 있으면 재료와 순서를 준다', () => {
    const recipe = JSON.stringify({ '@graph': [{ '@type': 'Recipe', recipeIngredient: ['김치 3줌', '돼지고기 200g'], recipeInstructions: [{ '@type': 'HowToSection', itemListElement: [{ text: '김치를 볶는다' }] }, { text: '물을 붓는다' }] }] });
    expect(read(`<head><script type="application/ld+json">{깨진 정보</script><script type="application/ld+json">${recipe}</script></head><body>추천 요리</body>`)).toBe(
      '재료\n- 김치 3줌\n- 돼지고기 200g\n만드는 순서\n1. 김치를 볶는다\n2. 물을 붓는다',
    );
  });

  it('속성 값의 ">" · 글자 표시 · 있을 수 없는 번호에도 글이 깨지지 않는다', () => {
    expect(read('<body><p data-x="a > b" class="y">하나 &#x2764; &hellip; &amp;lt; &#9999999;둘</p></body>')).toBe('하나 ❤ … &lt; 둘');
  });
});

describe('특별한 사이트 (네이버 블로그 · 유튜브)', () => {
  const readable = (url: string) => SpecialSites.readableAddress(new URL(url)).toString();

  it('네이버 블로그는 글이 든 모바일 주소로, 유튜브의 여러 주소는 영상 주소로 바꾼다', () => {
    for (const url of ['https://blog.naver.com/some_id/223123456789', 'https://blog.naver.com/PostView.naver?blogId=some_id&logNo=223123456789'])
      expect(readable(url)).toBe('https://m.blog.naver.com/some_id/223123456789');
    for (const url of ['https://youtu.be/dQw4w9WgXcQ?si=x', 'https://m.youtube.com/watch?v=dQw4w9WgXcQ&t=3', 'https://www.youtube.com/shorts/dQw4w9WgXcQ'])
      expect(readable(url)).toBe('https://www.youtube.com/watch?v=dQw4w9WgXcQ');
    for (const url of ['https://blog.naver.com/some_id', 'https://www.youtube.com/@channel', 'https://example.com/a']) expect(readable(url)).toBe(url);
  });

  it('유튜브는 제목과 "더보기" 설명을 주고, 본문은 비워 설명만 읽었음을 알게 한다', async () => {
    const page = `<body>약관 글<script>var r = {"videoDetails":{"videoId":"dQw4w9WgXcQ","title":"엑셀 \\"함수\\" 정리","shortDescription":"0:00 소개\\n1:20 VLOOKUP"}};</script></body>`;
    const { relay } = relayWith(page);
    expect(await (await relay.relay(ask('https://youtu.be/dQw4w9WgXcQ'))).json()).toEqual({ title: '엑셀 "함수" 정리', description: '0:00 소개\n1:20 VLOOKUP', text: '' });
  });

  it('유튜브 영상 페이지가 막히면(429) 공식 제목 주소에서 제목만 읽는다', async () => {
    const opened: string[] = [];
    const relay = new PageRelay({ timeoutMs: 1000, maxBytes: 1000, maxTextChars: 1000 }, async (url) => {
      opened.push(url);
      return url.includes('/oembed') ? new Response('{"title":"엑셀 10분 정리"}', { headers: { 'Content-Type': 'application/json' } }) : new Response('', { status: 429 });
    });
    expect(await (await relay.relay(ask('https://youtu.be/dQw4w9WgXcQ'))).json()).toEqual({ title: '엑셀 10분 정리', description: '', text: '' });
    expect(opened[1]).toBe('https://www.youtube.com/oembed?format=json&url=https%3A%2F%2Fwww.youtube.com%2Fwatch%3Fv%3DdQw4w9WgXcQ');
    expect((await new PageRelay({ timeoutMs: 1000, maxBytes: 1000, maxTextChars: 1000 }, async () => new Response('', { status: 429 })).relay(ask('https://youtu.be/dQw4w9WgXcQ'))).status).toBe(502);
  });

  it('영상 정보가 빠진 유튜브 페이지에서 "좋아요" 수를 제목으로 읽지 않고, 공식 제목 주소로 간다', async () => {
    const withoutDetails = '<script>{"videoDetails":{"playerOverlayVideoDetailsRenderer":{"title":{"simpleText":"진짜 제목"}}},"x":{"iconName":"LIKE","title":"3250만"}}</script>';
    const relay = new PageRelay({ timeoutMs: 1000, maxBytes: 5000, maxTextChars: 1000 }, async (url) =>
      url.includes('/oembed') ? new Response('{"title":"진짜 제목"}') : new Response(withoutDetails, { headers: { 'Content-Type': 'text/html' } }),
    );
    expect(await (await relay.relay(ask('https://youtu.be/9bZkp7q19f0'))).json()).toMatchObject({ title: '진짜 제목' });
  });

  it('줄인 주소가 네이버 블로그로 이어지면 글이 든 주소로 한 번 더 연다', async () => {
    const opened: string[] = [];
    const relay = new PageRelay({ timeoutMs: 1000, maxBytes: 100_000, maxTextChars: 1000 }, async (url) => {
      opened.push(url);
      const answer = new Response(`<title>글</title><body>${url}</body>`, { headers: { 'Content-Type': 'text/html' } });
      Object.defineProperty(answer, 'url', { value: url.includes('naver.me') ? 'https://blog.naver.com/some_id/223123456789' : url });
      return answer;
    });
    await relay.relay(ask('https://naver.me/abc'));
    expect(opened).toEqual(['https://naver.me/abc', 'https://m.blog.naver.com/some_id/223123456789']);
  });

  it('EUC-KR로 적힌 오래된 페이지도 한글로 읽는다', async () => {
    const korean = new Uint8Array([0xb1, 0xdb]); // "글"
    const start = new TextEncoder().encode('<meta charset="euc-kr"><title>');
    const end = new TextEncoder().encode('</title>');
    const relay = new PageRelay({ timeoutMs: 1000, maxBytes: 1000, maxTextChars: 1000 }, async () => new Response(new Blob([start, korean, end]), { headers: { 'Content-Type': 'text/html' } }));
    expect(await (await relay.relay(ask('https://old.example.com/'))).json()).toMatchObject({ title: '글' });
  });
});
