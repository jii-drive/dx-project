import { defineConfig } from 'vite';
import preact from '@preact/preset-vite';

export default defineConfig({
  plugins: [preact()],
  // 내 컴퓨터에서도 배포와 같은 주소(/api/ai/chat)로 AI를 부르게: OpenAI로 넘겨 줌 (키는 저장하지 않음)
  server: {
    proxy: {
      '/api/ai/chat': { target: 'https://api.openai.com', changeOrigin: true, rewrite: () => '/v1/chat/completions' },
    },
  },
  test: { environment: 'node' },
});
