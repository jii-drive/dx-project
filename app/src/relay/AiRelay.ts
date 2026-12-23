/**
 * AI 중계 (Cloudflare Worker에서 돌아감, 12/23 더함).
 *
 * 왜 필요한가: OpenAI는 요청을 거절할 때(키 틀림 · 한도 초과) 브라우저가 읽어도 된다는 표시(CORS 헤더)를 답에 붙이지 않습니다.
 * 그래서 브라우저에서 바로 부르면 실패 이유가 가려지고 "연결하지 못했어요"만 보입니다.
 * 우리 사이트 주소(/api/ai/chat)로 받아 OpenAI에 그대로 넘기면, 답이 같은 주소에서 오므로 브라우저가 막지 않습니다.
 *
 * 지키는 것 (CLAUDE.md "AI" · 개인정보 처리 안내):
 * - 키는 사용자의 요청 머리(Authorization)에 실려 지나가기만 합니다. 저장하지 않고, 기록(console)도 남기지 않습니다.
 * - 우리 사이트에서 온 요청만, 채팅 답변 한 종류만, 정해 둔 모델만, 작은 크기만 넘깁니다 (남의 키로 이 중계를 마음대로 쓰지 못하게).
 * - 쿠키 · IP 같은 다른 머리는 넘기지 않습니다.
 */
export interface RelayRules {
  /** 넘겨도 되는 모델 (설정 aiModel) */
  allowedModels: string[];
  /** 요청 본문 최대 크기(바이트) */
  maxBodyBytes: number;
  /** OpenAI 주소. 시험에서 바꿔 끼움 */
  upstreamUrl: string;
}

export type UpstreamFetch = (url: string, init: RequestInit) => Promise<Response>;

export class AiRelay {
  static readonly path = '/api/ai/chat';

  constructor(
    private readonly rules: RelayRules,
    private readonly upstream: UpstreamFetch = (url, init) => fetch(url, init),
  ) {}

  /** 이 요청이 중계 주소로 온 것인가 */
  handles(request: Request): boolean {
    return new URL(request.url).pathname === AiRelay.path;
  }

  async relay(request: Request): Promise<Response> {
    if (request.method !== 'POST') return AiRelay.refuse(405, 'POST만 받아요');
    // 다른 사이트의 페이지가 이 중계를 쓰지 못하게: 브라우저가 붙이는 Origin이 우리 주소와 같아야 함
    const origin = request.headers.get('Origin');
    if (origin && origin !== new URL(request.url).origin) return AiRelay.refuse(403, '다른 사이트에서는 쓸 수 없어요');
    const authorization = request.headers.get('Authorization') ?? '';
    // 키 모양은 OpenAI가 판단하게 두고(모양이 바뀌어도 막히지 않게), 비어 있는지만 봅니다
    if (!/^Bearer \S+$/.test(authorization)) return AiRelay.refuse(401, 'OpenAI 키가 없어요');

    const body = await request.text();
    if (new TextEncoder().encode(body).length > this.rules.maxBodyBytes) return AiRelay.refuse(413, '요청이 너무 커요');
    let model: unknown;
    try {
      model = (JSON.parse(body) as { model?: unknown }).model;
    } catch {
      return AiRelay.refuse(400, '요청 모양이 이상해요');
    }
    if (typeof model !== 'string' || !this.rules.allowedModels.includes(model)) return AiRelay.refuse(400, '쓸 수 없는 모델이에요');

    const answer = await this.upstream(this.rules.upstreamUrl, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Authorization: authorization },
      body,
    });
    // 상태 번호(401 · 429 등)를 그대로 돌려줘야 앱이 "키가 틀렸어요 / 한도가 찼어요"를 구분합니다
    return new Response(answer.body, {
      status: answer.status,
      headers: { 'Content-Type': answer.headers.get('Content-Type') ?? 'application/json', 'Cache-Control': 'no-store' },
    });
  }

  private static refuse(status: number, message: string): Response {
    return new Response(JSON.stringify({ error: { message } }), {
      status,
      headers: { 'Content-Type': 'application/json; charset=utf-8', 'Cache-Control': 'no-store' },
    });
  }
}
