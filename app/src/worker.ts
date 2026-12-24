import { SONIA_SETTINGS } from './config';
import { AiRelay } from './relay/AiRelay';
import { PageRelay } from './relay/PageRelay';

/**
 * Cloudflare Worker 입구 (wrangler.jsonc의 main).
 * 화면 파일(dist)은 Cloudflare가 먼저 내주고, 파일이 아닌 주소만 여기로 옵니다.
 * 하는 일: AI 중계(/api/ai/chat) · 링크 페이지 읽기(/api/page/read, 12/23). 도서관 데이터는 여기를 지나지 않습니다(Supabase로 바로 감).
 */
interface Env {
  ASSETS?: { fetch(request: Request): Promise<Response> };
}

const relay = new AiRelay({
  allowedModels: [SONIA_SETTINGS.aiModel],
  // 링크 본문 12,000자(한글 한 자는 3바이트)와 사서의 skill을 함께 담을 크기 (12/24, 32KB에서 늘림)
  maxBodyBytes: 96 * 1024,
  upstreamUrl: 'https://api.openai.com/v1/chat/completions',
});

const pageRelay = new PageRelay({
  timeoutMs: SONIA_SETTINGS.pageReadTimeoutMs,
  maxBytes: SONIA_SETTINGS.pageReadMaxBytes,
  maxTextChars: SONIA_SETTINGS.pageTextMaxChars,
});

export default {
  async fetch(request: Request, env: Env): Promise<Response> {
    if (relay.handles(request)) return relay.relay(request);
    if (pageRelay.handles(request)) return pageRelay.relay(request);
    return env.ASSETS ? env.ASSETS.fetch(request) : new Response('Not found', { status: 404 });
  },
};
