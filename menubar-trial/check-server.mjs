/**
 * 메뉴바 앱 시험용 소냐: 지금 웹 코드 + 메모리 안의 가짜 Supabase (로그인 · 도서관 한 줄).
 * 진짜 서버와 계정은 쓰지 않습니다. check.sh가 켜고 끕니다.
 */
import http from 'node:http';
import { createRequire } from 'node:module';
import { fileURLToPath, pathToFileURL } from 'node:url';

const port = 5181;
const appFolder = fileURLToPath(new URL('../app/', import.meta.url));
process.env.VITE_SUPABASE_URL = `http://localhost:${port}`;
process.env.VITE_SUPABASE_ANON_KEY = 'fake-key-for-check';
process.chdir(appFolder);
const { createServer } = await import(pathToFileURL(createRequire(appFolder).resolve('vite')).href.replace('/index.cjs', '/dist/node/index.js'));
const vite = await createServer({ root: appFolder, cacheDir: 'node_modules/.vite-menubar-check', server: { middlewareMode: true, hmr: false }, logLevel: 'warn' });

const { LibraryFactory } = await vite.ssrLoadModule('/src/domain/LibraryFactory.ts');
const { RandomIdGenerator, SystemClock } = await vite.ssrLoadModule('/src/adapters/SystemClock.ts');
const { SONIA_SETTINGS } = await vite.ssrLoadModule('/src/config.ts');
const library = new LibraryFactory(new SystemClock(), new RandomIdGenerator(), SONIA_SETTINGS).createEmptyLibrary({ shelfKinds: ['work', 'study'] });
let logoutScope = null;
let row = { document: library, revision: 1 };

const user = { id: '00000000-0000-4000-8000-000000000001', aud: 'authenticated', role: 'authenticated', email: 'check@example.com', app_metadata: {}, user_metadata: {}, created_at: '2026-12-24T00:00:00Z' };
const part = (value) => Buffer.from(JSON.stringify(value)).toString('base64url');
const token = `${part({ alg: 'HS256', typ: 'JWT' })}.${part({ sub: user.id, exp: 4102444800, role: 'authenticated' })}.${part('fake')}`;

http
  .createServer(async (req, res) => {
    const answer = (value, status = 200) => (res.writeHead(status, { 'Content-Type': 'application/json' }), res.end(JSON.stringify(value)));
    const path = req.url.split('?')[0];
    const body = async () => {
      let text = '';
      for await (const chunk of req) text += chunk;
      return JSON.parse(text || '{}');
    };
    if (path === '/auth/v1/token') {
      const asked = await body();
      // PKCE: 처음에 만든 비밀값과 code가 함께 와야 함
      if (asked.auth_code !== 'test-code' || !asked.code_verifier) return answer({ error: 'invalid_grant' }, 400);
      return answer({ access_token: token, token_type: 'bearer', expires_in: 3600 * 24, refresh_token: 'fake', user });
    }
    if (path === '/auth/v1/logout') {
      logoutScope = new URL(req.url, 'http://localhost').searchParams.get('scope');
      return answer({ message: 'try again' }, 500); // 일부러 실패: 그래도 이 기기에서는 로그아웃되어야 함
    }
    if (path === '/auth/v1/user') return answer(user);
    if (path === '/rest/v1/libraries') return answer([row]);
    if (path === '/rest/v1/rpc/save_library') {
      const asked = await body();
      if (asked.expected_revision !== row.revision) return answer([{ saved: false, ...row }]);
      row = { document: asked.new_document, revision: row.revision + 1 };
      return answer([{ saved: true, revision: row.revision, document: null }]);
    }
    // 가짜 AI: 정해 둔 가짜 키만 받고, 페이지 내용이 함께 왔을 때만 읽은 답을 줌
    if (path === '/api/page/read') return answer({ title: '포트폴리오 공모전 모집', description: '12월 31일까지 신청', text: '신청서를 내고 작품을 올려 주세요.' });
    if (path === '/api/ai/chat') {
      if (req.headers.authorization !== 'Bearer sk-fake-check') return answer({ error: { code: 'invalid_api_key' } }, 401);
      const sent = JSON.stringify(await body());
      const read = sent.includes('포트폴리오 공모전 모집')
        ? { title: '포트폴리오 공모전 신청', branch: 'todo', confidence: sent.includes('/unsure') ? 'low' : 'high', shelf: null, tasks: ['신청서 쓰기', '작품 올리기'], summary: ['공모전 모집'], readFrom: 'text' }
        : { ok: true };
      return answer({ choices: [{ message: { content: JSON.stringify(read) } }] });
    }
    if (path === '/fake-logout-scope') return answer(logoutScope);
    if (path === '/fake-cloud') return answer(row);
    if (path === '/mini') req.url = '/mini.html';
    vite.middlewares(req, res);
  })
  .listen(port, 'localhost', () => console.log('준비됨'));
