import { describe, expect, it } from 'vitest';
import { AiRelay, type UpstreamFetch } from '../src/relay/AiRelay';

const site = 'https://sonia.example.dev';
function relayWith(status = 200) {
  const sent: { url: string; init: RequestInit }[] = [];
  const upstream: UpstreamFetch = async (url, init) => {
    sent.push({ url, init });
    return new Response(JSON.stringify({ ok: status < 400 }), { status, headers: { 'Content-Type': 'application/json' } });
  };
  return { relay: new AiRelay({ allowedModels: ['gpt-4o-mini'], maxBodyBytes: 1024, upstreamUrl: 'https://upstream.test/chat' }, upstream), sent };
}
function ask(body: unknown, headers: Record<string, string> = {}) {
  return new Request(`${site}${AiRelay.path}`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', Authorization: 'Bearer sk-test', Origin: site, Cookie: 'secret=1', ...headers },
    body: typeof body === 'string' ? body : JSON.stringify(body),
  });
}

describe('AiRelay (키를 저장하지 않는 AI 중계)', () => {
  it('키와 본문만 넘기고, 쿠키는 넘기지 않는다', async () => {
    const { relay, sent } = relayWith();
    const response = await relay.relay(ask({ model: 'gpt-4o-mini', messages: [] }));
    expect(response.status).toBe(200);
    const headers = sent[0].init.headers as Record<string, string>;
    expect(headers.Authorization).toBe('Bearer sk-test');
    expect(Object.keys(headers).sort()).toEqual(['Authorization', 'Content-Type']);
  });

  it('OpenAI의 401 · 429를 그대로 돌려준다 (앱이 이유를 구분하게)', async () => {
    expect((await relayWith(401).relay.relay(ask({ model: 'gpt-4o-mini' }))).status).toBe(401);
    expect((await relayWith(429).relay.relay(ask({ model: 'gpt-4o-mini' }))).status).toBe(429);
  });

  it('다른 사이트 · 키 없음 · 다른 모델 · 큰 본문 · GET은 넘기지 않는다', async () => {
    const { relay, sent } = relayWith();
    expect((await relay.relay(ask({ model: 'gpt-4o-mini' }, { Origin: 'https://evil.test' }))).status).toBe(403);
    expect((await relay.relay(ask({ model: 'gpt-4o-mini' }, { Authorization: '' }))).status).toBe(401);
    expect((await relay.relay(ask({ model: 'gpt-5-expensive' }))).status).toBe(400);
    expect((await relay.relay(ask({ model: 'gpt-4o-mini', pad: 'x'.repeat(2000) }))).status).toBe(413);
    expect((await relay.relay(new Request(`${site}${AiRelay.path}`))).status).toBe(405);
    expect(sent).toHaveLength(0);
  });
});
