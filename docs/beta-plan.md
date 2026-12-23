# 소냐 베타 계획 (초안, 2026-12-22)

프로토타입 v2를 실제로 쓸 수 있는 **로컬 우선 정적 웹앱**으로 다시 만들어, PC 크롬을 쓰는 베타 테스터에게 링크로 나눠 줍니다. 12/28 (월) 교차 사용성 테스트에서 나온 1 · 2순위 이슈를 반영한 뒤 배포합니다. v3와 베타는 같은 코드입니다.

## 1. 정한 것 (12/22)

| 항목 | 결정 | 이유 |
|---|---|---|
| 형태 | 정적 웹앱 + 선택 로그인 동기화 (12/22 바꿈) | 링크만으로 시작하고, Google로 로그인하면 Supabase에 백업 · 동기화해 테스트 뒤에도 끊김 없이 씀. 설계는 `docs/sync-design.md` |
| 대상 | PC 크롬 테스터 | 끌어 놓기 · 폴더 연결이 크롬에서 됨. 다른 브라우저는 안내만 |
| AI 도움 | 각자 OpenAI 키, 없으면 규칙 | 지금 구조(BYOK). 브라우저 직접 호출이 막히면 키를 저장하지 않는 중계를 둠 |
| 사용 지표 | 동의한 사람만, 익명 숫자만 | 자료 내용 없이 맡긴 수 · 해낸 수 · 다시 온 날을 봄 |
| 일정 | 지금 만들기 시작, 12/28 테스트 뒤 배포 | 과정 산출물(v3)과 베타를 한 번에 |
| 호스팅 | Cloudflare Workers 정적 파일 (+ 필요하면 AI 중계 Worker) (12/23 Pages → Workers: Cloudflare 새 앱 만들기가 Workers로 안내, 정적 파일만 올리므로 차이 없음) | 무료, 저장소 푸시로 배포, 중계도 같은 곳에 |

## 2. 기술

| 항목 | 고른 것 | 이유 · 대안 |
|---|---|---|
| 언어 | TypeScript | 데이터 모양(자료 · 할 일 · 도장)을 타입으로 묶어 인계와 옮기기(migration)가 안전 |
| 빌드 | Vite | 빠르고 설정이 거의 없음. 결과물은 정적 파일(`dist/`) |
| 화면 | Preact (React와 같은 문법, 3KB) | 개발자 인계 시 React 경험으로 바로 읽힘. 대안: v2처럼 순수 TS(옮기기는 빠르지만 화면이 커지면 관리가 어려움) |
| 도서관 지도 | 캔버스 모듈 (v2 그림 코드를 옮김) | 픽셀 그림 · 걷는 사서 유지 |
| 저장 | IndexedDB (`idb` 라이브러리) | 브라우저 안 저장. 다음에 폴더 연결(File System Access)을 같은 인터페이스로 붙임 |
| 계정 · 동기화 | Supabase (Google 로그인, Postgres + RLS, 서울) | 로그인 · DB · 접근 제한이 한곳에. 무료로 시작. 대안: Cloudflare D1(로그인을 직접 만들어야 함) |
| 시험 | Vitest (도메인 규칙) + 손으로 흐름 점검표 | 분류 · 추천 · 도장 · 단계 계산은 자동 시험 |
| 지표 받는 곳 | Google Apps Script + 시트 (설문에 쓴 방식) | 새 서비스 없이 바로. 숫자만 받음 |

## 3. 폴더 구조 (저장소 `app/`)

```text
app/
  src/
    domain/      ← 순수 규칙 클래스. 브라우저 API를 부르지 않고, 시각 · id는 Clock · IdGenerator로 받음 (CLAUDE.md 코드 원칙 2)
      model.ts            (데이터 모양, SCHEMA_VERSION)        LibraryMigrator.ts  (옛 버전 옮기기)
      ItemClassifier.ts   (서가 · 갈래 · 할 일 나누기 규칙)      LibraryFactory.ts   (새 도서관 · 서가)
      LibraryEditor.ts    (자료 · 서가 고치기, 방출 기록)        GrowthKeeper.ts     (도장 · 단계 · 도서관 LV · 불 꺼진 서가)
      DailyRecommender.ts (오늘 추천 · 다른 거 · 나중에)         MarkdownExporter.ts (소냐 폴더 md · frontmatter · 위키)
      BackupService.ts    (내보내기 · 불러오기 · 백업 알림)      ZipArchive.ts       (zip 만들기 · 읽기)
      LibraryMerger.ts    (두 기기의 도서관 합치기)              LibraryLookup.ts · DateMath.ts
    ports/       ← 갈아 끼울 경계 (인터페이스만)
      LibraryStorage.ts · CloudLibraryStore.ts · AccountGateway.ts · AiHelper.ts · UsageMetrics.ts
    adapters/    ← 지금 구현 하나씩
      IndexedDbLibraryStorage.ts · SupabaseCloud.ts · NoAiHelper.ts · DroppedTextReader.ts · SystemClock.ts
    services/    ← 규칙과 경계를 엮는 흐름
      LibraryKeeper.ts (지금 도서관을 들고 있는 한 곳) · HandOffService.ts (맡기기) · LibrarySync.ts (동기화) · SoniaServices.ts (조립)
    ui/          ← Preact 화면 (S01~S14, 11 화면 명세서의 ID를 그대로). useSonia()로 서비스를 꺼내 씀
    config.ts    ← 설정값 SONIA_SETTINGS (recommendationsPerDay · daysToPostpone · stampsForShelfStage …)과 화면 문구 SCREEN_TEXT
  supabase/      ← 서버 준비 SQL과 안내 (로그인 · 동기화를 쓸 때만)
  tests/         ← Vitest. testWorld.ts의 가짜 시계 · 저장소 · 서버로 진짜 서비스를 시험
  worker/        ← (필요할 때만) AI 중계. 키를 저장 · 기록하지 않고 넘겨주기만
```

## 4. 베타 범위

| 넣음 | 뺌 · 바꿈 |
|---|---|
| 07 Must R1~R8 전부 | 시연용 "오류 상황 보기" · "하루 지나기" → 빼고 진짜 날짜로 동작 |
| 처음 쓸 때 (이름 · 서가 · AI 키 · 이사하기) | 예시 도서관 → "예시로 둘러보기"(따로 저장하지 않는 체험)로 |
| 소냐 폴더 보기 · 고치기, 위키에 기록 | 알림 → 브라우저를 열었을 때 사서가 말해 주는 것까지 (푸시 알림은 다음) |
| 다른 거 · 나중에 · 넘긴 횟수, 도서관 소식(요일 설정 · 지난주와 이번 주 지도, 12/23) | 사서에게 묻기는 키가 있을 때만 |
| LEVEL UP 지도 연출 · 새 소품 · 연출 줄이기 설정 (12/23) | 사용 지표 동의는 12/28 테스트 뒤 다시 정함 (12/23 기획자 결정) |
| 내보내기(소냐 폴더 모양 zip) · 불러오기 · **백업 알림(일주일마다)** | 폴더 연결(내 폴더에 직접 저장)은 베타 2차 |
| 지표 동의 · 끄기, 개인정보 안내 화면 | 확장 프로그램 · 휴대폰은 다음 단계 |
| 크롬이 아니면 "PC 크롬에서 열어 주세요" 안내 | |

## 5. 개인정보와 지표

- 로그인하지 않으면 맡긴 자료 · 서가 이름 · 위키는 **그 브라우저에만** 있습니다. Google로 로그인하면 도서관 전체와 계정 이메일이 서버(Supabase)에 저장됩니다. 로그인 전에 무엇이 가는지 보여 주고 **체크박스로 동의**를 받으며(안내 문서 `app/public/privacy.html`, 12/23), 설정에서 계정과 서버의 도서관을 지울 수 있습니다. **OpenAI 키는 로그인해도 그 브라우저에만** 둡니다. 글꼴(Galmuri · Noto Sans KR · Silkscreen)도 npm 패키지로 앱과 함께 올려, 로그인하지 않으면 외부 서버에 요청이 가지 않습니다(12/23).
- 지표는 처음 쓸 때 동의를 묻고, 설정에서 언제든 끌 수 있습니다. 보내는 것은 무작위 익명 번호와 하루 단위 숫자(맡긴 수 · 해낸 수 · 습득 수 · 방출 수 · 서가 수 · 열어 본 날)뿐이고, 제목 · 링크 · 메모 · 서가 이름은 보내지 않습니다. 보내는 내용을 설정 화면에서 그대로 보여 줍니다.
- AI 도움을 켜면 자료 제목과 짧은 요약만 사용자 키로 OpenAI에 갑니다(01 8절).

## 6. 마일스톤

| 언제 | 할 일 | 끝난 모습 |
|---|---|---|
| 12/23 | 계획 확정, `app/` 뼈대 (Vite · Preact · TS · Vitest), 도메인 규칙 옮기기 시작 | `npm run dev`로 빈 지도가 뜨고 도메인 시험이 돌아감 |
| 12/24~27 (연휴, 선택) | 도메인 규칙 · IndexedDB 저장 · 핵심 흐름 화면(S01~S08) · 내보내기 | 새로고침해도 도서관이 남고, 맡기기 → 체크 · 습득 → 도장 · 레벨업이 됨 |
| 12/28 | 교차 사용성 테스트(v2로) → 1 · 2순위 이슈 반영, Should 화면 | v3 = 베타 후보 |
| 12/29 | 과정 최종 제출 (배포는 12/23에 앞당겨 연결됨: https://sonia.jikim-true.workers.dev) | 베타 링크가 열림 |
| 그 뒤 | 테스터 초대, 일주일 뒤 설문 · 짧은 인터뷰 | 베타 결과 정리 |

## 7. 기획자가 할 일

- Supabase 프로젝트 만들기(서울) → `app/supabase/README.md` 순서대로 SQL 실행 · Google 로그인 켜기 (Google Cloud에서 OAuth 클라이언트 만들기 포함)
- ~~Cloudflare 계정 만들기 → GitHub 저장소 연결~~ 12/23 완료 (Workers `sonia`, 설정은 `app/README.md` "배포")
- ~~진짜 OpenAI 키로 연결 확인~~ (12/23 완료: 브라우저 직접 호출은 OpenAI 오류 답이 가려져 Worker 중계 `/api/ai/chat`로 바꿈, 켜짐 확인)
- 지표를 받을 Google 시트와 Apps Script 배포 (설문 때와 같은 방법, 안내는 따로 씀)
- 테스터 모집 · 안내문 · 피드백 받을 곳 정하기

## 8. 위험

| 위험 | 대응 |
|---|---|
| 브라우저 데이터를 지우면 자료가 사라짐 | 일주일마다 백업 알림, 처음 쓸 때 안내, 내보내기 한 번 누르기 |
| OpenAI 브라우저 직접 호출이 막힘 (v2에서 CORS 오류) | 키를 저장하지 않는 Worker 중계. 그래도 키 없이 규칙으로 모든 흐름이 됨 |
| 저장 모양이 베타 중에 바뀜 | `schemaVersion` + `migrate`, 불러오기 때 옛 버전도 옮김 |
| 12/28 테스트 결과로 화면이 크게 바뀜 | 화면은 11 명세서의 ID 단위로 나눠 두고, 도메인 규칙은 화면과 분리 |

## 부록: 링크 읽기 (12/23 기획자 결정)

만든 것 (12/23): 페이지 읽기 중계 `app/src/relay/PageRelay.ts` · skill `app/src/ai/link-reading-skill.md` · 묻기와 갈래 다시 정리 `HandOffService.chooseBranch` · 갈래 습관 `BranchHabits`(기준 설정 `branchChoicesBeforeNotAsking`) · 습득할 때 위키 `GrowthKeeper.absorbKnowledge` · 시험 링크 묶음 `app/tests/fixtures/link-samples.md`

문제: 사서가 링크 주소 글자만 보고 갈래를 정해, 단서가 없으면 거의 모두 지식이 됨(AI · 규칙 모두).

| 정한 것 | 내용 |
|---|---|
| 재료 | 중계가 링크 페이지의 제목 · 설명(필요하면 본문 일부)을 읽어 사서에게 줌. 크롬에서 끌어 놓을 때 넘어오는 제목도 씀 |
| 사서의 일 | `app/src/ai/link-reading-skill.md`(마크다운 skill)에 기준 · 헷갈리는 종류 · 예시 · 답 모양을 둠. 기획자가 고침 |
| 되묻기 | 확신이 낮을 때만, 링크 하나에 한 번: "할 일로 구분해 줘 / 지식으로 정리해 줘". 같은 종류를 같은 쪽으로 여러 번 고르면 그 뒤로는 묻지 않음. 이사하기(여러 링크)는 묻지 않고 "확인 필요"만 표시 |
| 할 일로 | 페이지를 읽고 해 볼 단계 1~5개로 나눔, 마감이 보이면 할 때 짐작 |
| 지식으로 | 페이지를 3~5줄로 요약해 자료에 둠. **습득할 때 서가 위키에 넣음**(방출할 수 있는 자료가 위키에 섞이지 않게, 성장 규칙과 같게) |
| 한계 | 유튜브는 말 내용을 못 읽고 제목 · 설명란까지. 로그인해야 보이는 페이지는 제목 정도. 사서가 "설명만 보고 정리했어요"라고 말함 |

## 부록: 서가 방 (12/23 기획자 결정, docs/grip T6)

- 지금: 지도의 서가 방 6칸. 빈 방을 누르면 서가 종류를 골라 새 서가를 들입니다(`app/src/domain/ShelfRooms.ts`). 창고에 보관한 서가도 자기 자리를 지닙니다(다시 배치하면 같은 자리).
- 다음 단계: 서가 미정 책이 설정값(`nn`)만큼 쌓이면 사서가 새 서가를 제안하고, 받아들이면 방을 늘립니다. `ShelfRooms`에 제안 규칙과 `roomCount` 늘리기를 더하면 되고, 지도는 방 수에 맞춰 줄이 늘어나게 만들어 두었습니다.
- 알려진 한계: 두 도서관을 합쳐 서가가 6개를 넘으면 7번째부터는 지도에 보이지 않습니다(다음 단계에서 방 늘리기와 함께 풀 일).

