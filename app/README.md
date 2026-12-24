# 소냐 도서관 — 베타 앱

PC 크롬용 정적 웹앱입니다. 로그인 없이 쓰면 브라우저에만 저장하고, 로그인하면 서버가 원본입니다 (12/24). 계획과 범위는 [`../docs/beta-plan.md`](../docs/beta-plan.md), 화면은 [`../11-dev-handoff-screen-spec.md`](../11-dev-handoff-screen-spec.md)의 화면 ID를 따릅니다.

## 명령

```bash
npm install
npm run dev        # http://localhost:5173
npm test           # 도메인 규칙 · 저장 · 내보내기 · 동기화 시험 (Vitest)
npm run build      # 타입 검사 후 dist/ 에 정적 파일
```

## 구조

코드는 책임이 분명한 클래스로 나누고, 이름은 자연어에 가깝게, "왜"를 한국어 주석으로 남깁니다 (CLAUDE.md 코드 스타일).

| 폴더 | 무엇 | 규칙 |
|---|---|---|
| `src/domain/` | 규칙 클래스: `ItemClassifier`(분류) · `LibraryEditor`(고치기) · `GrowthKeeper`(도장 · 단계) · `DailyRecommender`(오늘 추천) · `MarkdownExporter` · `BackupService` · `ZipArchive` · `LibraryMerger`(합치기) · `LibraryMigrator`(옛 버전 옮기기), 데이터 모양 `model.ts` | 브라우저 API를 부르지 않는 순수 코드. 오늘 날짜 · 시각 · id는 `Clock` · `IdGenerator`로 받음. 도서관을 바꾸지 않고 새 도서관을 돌려줌 |
| `src/ports/` | 경계: `LibraryStorage` · `CloudLibraryStore` · `AccountGateway` · `AiHelper` · `UsageMetrics` | 서비스 · 화면은 이것만 앎 |
| `src/services/` | 흐름: `LibraryKeeper`(지금 도서관을 들고 저장 · 알림) · `HandOffService`(맡기기) · `LibrarySync`(동기화) · `SoniaServices`(조립) | 구현을 고르는 곳은 `SoniaServices.forBrowser()` 한 군데 |
| `src/adapters/` | 지금 구현: IndexedDB · Supabase(로그인 · 서버 도서관) · OpenAI(내 키, 없으면 규칙) · 키 보관(이 브라우저 localStorage) · 끌어 놓기 · 진짜 시계 | 갈아 끼울 때 여기만 바꿈 |
| `src/ui/` | Preact 화면, 캔버스 지도(`LibraryMap`), 계정 창 | `useSonia()`로 서비스를 꺼내 씀. 문구 · 설정값은 `src/config.ts` |
| `supabase/` | 서버 준비 SQL · 안내 | 로그인을 쓸 때만 ([`supabase/README.md`](supabase/README.md)) |
| `tests/` | Vitest. `testWorld.ts`의 가짜 시계 · 저장소 · 서버 · 로그인으로 진짜 서비스를 시험 | |

## 로그인 · 동기화 (선택)

브라우저 안 저장이 먼저이고, Google로 로그인한 사람만 서버(Supabase)에 백업 · 동기화합니다. 로그인하지 않으면 서버로 아무것도 보내지 않습니다. 설계는 [`../docs/sync-design.md`](../docs/sync-design.md).

- `.env.local`에 `VITE_SUPABASE_URL` · `VITE_SUPABASE_ANON_KEY`가 없으면 로그인 버튼이 숨고 이 브라우저에서만 동작합니다 (`.env.example` 참고, `.env.local`은 저장소에 올라가지 않음)
- 서버 준비: [`supabase/README.md`](supabase/README.md)

## 지금 되는 것 (뼈대, 12/22)

- 처음 쓸 때: 도서관 · 사서 이름, 서가 고르기(최대 3개, 검사 문구)
- 도서관 지도: 서가 방(이름 · 단계 · 불 꺼짐), 빈 방, 새로운 도서 방, 사서 자리, 소냐 폴더 책상
- IndexedDB에 저장되어 새로고침해도 남음. 모르는 저장 형식 · 저장 실패 안내
- 크롬이 아니면 안내 줄
- 맡기기 (12/22): 지도 위 사서에게 링크 끌어 놓기, 맡기기 창(링크 · 메모 · 여러 줄이면 이사하기), 입력 검사(빈 칸 · 링크 아님 → 메모로 맡기기), 이미 맡긴 링크, 창고 서가의 자료면 다시 배치할지 묻기, 사서의 분석 대화창(① 서가 ② 갈래 ③ 할 일 개수, AI 꺼짐 표시), 사서가 일하는 동안 "잠시만요", 오늘 추천 카드 보이기
- 새로운 도서 · 오늘 추천 (12/22): 추천 카드의 ✓ 해냈어요 · 펼쳐 보기 · 다른 거(3번 넘기면 "아직 볼 거예요?") · 나중에(날짜 안내), 하나 더 골라 줘요, 새로운 도서 창(오늘 추천 · 갈래 거르기 · 넘긴 횟수 · 다시 추천 날짜), 자료 펼치기 기본(할 일 체크 · 습득 · 방출 확인 창), 창고 서가면 다시 배치 묻기, 도장 · LEVEL UP 창
- 자료 펼치기 · 서가 (12/22): 꽂을 곳 바꾸기, 할 일 고치기(해낸 것은 유지, 모두 지우면 막음, 메모 자동 제목도 바뀜), 할 때 고르기, 서가 미정 다시 분류(한 줄 적기), 위키에 기록. 지도에서 서가를 누르면 서가 창(도장 · 단계 · 불 꺼짐, 꽂힌 책, 서가 위키 보기 · 직접 고치기, 이름 바꾸기, 창고에 보관하기), 빈 자리를 누르면 창고(다시 배치하기). LEVEL UP 창을 닫으면 보던 창으로 돌아감
- 설정 · AI 도움 (12/23): 도서관 이름 옆 ✎ 또는 [설정]. 도서관 · 사서 이름 바꾸기, 내 OpenAI 키 넣기(보내는 것 안내 + 동의 체크 → 짧은 질문으로 연결 확인 → 맞으면 켬, 틀리면 키를 남기지 않음), 끄기(키 지우기). 켜면 링크 분석 · 위키 요약 · 사서에게 묻기(오늘 추천 옆, 질문과 후보 제목만 보냄)를 AI로, 실패하면 규칙으로. 키는 이 브라우저에만 있고 도서관 · 내보내기 · 서버에 들어가지 않음
- 소냐 폴더 · 백업 (12/22): 소냐 폴더 창(폴더별 마크다운 파일 보기, 서가 위키 직접 고치기, 자료 파일에서 자료 펼치기), 내보내기(소냐 폴더 모양 .zip, 압축 없는 zip을 직접 만듦 · 한글 이름 UTF-8), 불러오기(.zip · library.json, 되돌릴 수 없음 확인 창 · 먼저 내보내기, 잘못된 파일이면 이유 안내), 백업 알림(자료 3권부터 한 번도 안 했거나 7일 지나면 위쪽 띠)
- 선택 로그인 · 동기화 (12/22): Google 로그인, 고칠 때마다 잠시 뒤 서버와 맞추기(낙관적 잠금, 그새 다른 기기가 저장하면 다시 받아 합침), 못 올린 고침이 있을 때만 자동 합치기(자료 · 서가는 나중에 고친 쪽, 도장은 모두, 방출은 다른 기기에서도), 처음 로그인 때 양쪽에 책이 있으면 어느 쪽을 쓸지 묻기, 다른 계정의 도서관이면 묻기, 로그아웃(이 브라우저의 사본을 지움), 처음부터 다시 시작(12/24), 계정 지우기, 인터넷이 끊기면 이 브라우저에 두고 다시 시도. 저장 형식 v2(고친 시각 · 방출 기록 · 도장 id)와 v1 → v2 옮기기
- 작은 창 (12/24): `/mini` 또는 위쪽 메뉴 [작은 창]. 맡기는 칸과 오늘의 추천 한 줄만 있고, 습득 · 방출은 큰 창에서. 큰 창과 함께 열어도 서로 덮어쓰지 않고 바로 반영됨
- 코드 정리 (12/22): 도메인 · 서비스 · 화면을 클래스와 자연어 이름, 설명 주석으로 다시 씀
- 시험 60개: 분류, 오늘 추천, 도장 · 단계 · 불 꺼진 서가, 방출 · 창고, 고치기, 맡기기, 저장 · 옮기기, 내보내기 · 불러오기, 합치기, 동기화(가짜 서버 · 두 기기 · 끊김 · 다른 계정 · 로그아웃 · 계정 지우기)

## 다음

지표 동의 · 도서관 소식 · 크롬 안내 → 12/28 사용성 테스트 반영 → 테스터 초대 (배포는 12/23부터 Cloudflare Workers에서 됨, 아래 "배포"). v2의 가구 그림 · 걷는 사서도 옮깁니다.

## 배포 (12/23)

- 주소: https://sonia.jikim-true.workers.dev (링크를 아는 사람은 누구나 열 수 있음. 테스터 초대 전까지 공유하지 않음)
- Cloudflare Workers & Pages → `sonia` (Workers). GitHub `jii-drive/dx-project`의 `main`에 푸시하면 자동으로 다시 배포
- 설정: Path `app` · Build command `npm run build` · Deploy command `npx wrangler deploy` (설정은 `wrangler.jsonc`) · Preview builds 끔 · Cloudflare Access 끔
- AI 중계 (12/23): OpenAI가 거절 답에 CORS 헤더를 붙이지 않아, 앱은 `/api/ai/chat`(`src/worker.ts` · `src/relay/AiRelay.ts`)으로 부릅니다. 키는 지나가기만 하고 저장 · 기록하지 않습니다. 내 컴퓨터에서는 `vite.config.ts`의 proxy가 같은 일을 합니다
- 링크 페이지 읽기 (12/23): `/api/page/read`(`src/relay/PageRelay.ts`)가 링크 페이지를 쿠키 없이 열어 제목 · 설명 · 본문만 돌려줍니다. 본문은 메뉴 · 광고를 뺀 앞 12,000자까지이고(설정 `pageTextMaxChars`), 네이버 블로그 · 유튜브처럼 따로 읽어야 하는 곳은 `src/relay/SpecialSites.ts`에 모아 둡니다(12/24). AI 도움을 켠 사람만 씁니다. 사서가 할 일은 `src/ai/link-reading-skill.md`(마크다운)에 있고, 고친 뒤 `tests/fixtures/link-samples.md`로 맞힌 수를 셉니다
- 저장소에 `wrangler` 설정 파일이 없어서 배포 로그에 `workers_dev` · `preview_urls` 기본값 경고가 나옴 (문제없음). 설정을 더 바꿀 일이 생기면 `app/wrangler.jsonc`로 옮김
- Supabase 값(`VITE_SUPABASE_URL` · `VITE_SUPABASE_ANON_KEY`)은 빌드할 때 들어가므로 Settings → Build의 **빌드 변수**에 넣고 다시 배포 (런타임 변수가 아님)
