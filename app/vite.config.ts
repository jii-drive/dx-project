import { defineConfig, type Plugin } from 'vite';
import preact from '@preact/preset-vite';
import { SONIA_SETTINGS } from './src/config';
import { PageRelay } from './src/relay/PageRelay';

/**
 * 내 컴퓨터(npm run dev)에서도 배포와 같은 링크 페이지 읽기(/api/page/read)를 쓰게 합니다.
 * 배포에서는 Cloudflare Worker(src/worker.ts)가, 여기서는 같은 PageRelay를 Node에서 돌립니다.
 */
function pageRelayForDevServer(): Plugin {
  const pageRelay = new PageRelay({
    timeoutMs: SONIA_SETTINGS.pageReadTimeoutMs,
    maxBytes: SONIA_SETTINGS.pageReadMaxBytes,
    maxTextChars: SONIA_SETTINGS.pageTextMaxChars,
  });
  return {
    name: 'sonia-page-relay',
    configureServer(server) {
      server.middlewares.use(PageRelay.path, async (req, res) => {
        const chunks: Buffer[] = [];
        for await (const chunk of req) chunks.push(chunk as Buffer);
        const origin = `http://${req.headers.host}`;
        const request = new Request(origin + PageRelay.path, {
          method: req.method,
          headers: { 'Content-Type': 'application/json', ...(req.headers.origin ? { Origin: String(req.headers.origin) } : {}) },
          body: req.method === 'POST' ? Buffer.concat(chunks) : undefined,
        });
        const answer = await pageRelay.relay(request);
        res.statusCode = answer.status;
        res.setHeader('Content-Type', 'application/json; charset=utf-8');
        res.end(await answer.text());
      });
    },
  };
}

export default defineConfig({
  plugins: [preact(), pageRelayForDevServer()],
  // 화면이 둘: 큰 창(/) · 작은 창(/mini, 12/24). Cloudflare와 개발 서버 모두 mini.html을 /mini로 내줌
  build: { rolldownOptions: { input: { main: 'index.html', mini: 'mini.html' } } },
  // 내 컴퓨터에서도 배포와 같은 주소(/api/ai/chat)로 AI를 부르게: OpenAI로 넘겨 줌 (키는 저장하지 않음)
  server: {
    proxy: {
      '/api/ai/chat': { target: 'https://api.openai.com', changeOrigin: true, rewrite: () => '/v1/chat/completions' },
    },
  },
  test: { environment: 'node' },
});
