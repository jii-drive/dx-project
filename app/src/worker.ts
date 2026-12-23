import { SONIA_SETTINGS } from './config';
import { AiRelay } from './relay/AiRelay';

/**
 * Cloudflare Worker 입구 (wrangler.jsonc의 main).
 * 화면 파일(dist)은 Cloudflare가 먼저 내주고, 파일이 아닌 주소만 여기로 옵니다.
 * 지금 하는 일은 AI 중계 하나뿐입니다. 도서관 데이터는 여기를 지나지 않습니다(Supabase로 바로 감).
 */
interface Env {
  ASSETS?: { fetch(request: Request): Promise<Response> };
}

const relay = new AiRelay({
  allowedModels: [SONIA_SETTINGS.aiModel],
  maxBodyBytes: 32 * 1024,
  upstreamUrl: 'https://api.openai.com/v1/chat/completions',
});

export default {
  async fetch(request: Request, env: Env): Promise<Response> {
    if (relay.handles(request)) return relay.relay(request);
    return env.ASSETS ? env.ASSETS.fetch(request) : new Response('Not found', { status: 404 });
  },
};
