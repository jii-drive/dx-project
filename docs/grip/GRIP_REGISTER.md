# 결정 기록부 — 베타 앱의 자율 결정 점검 (2026-12-22)

범위: `app/` 베타 앱과 그 문서(`docs/beta-plan.md` · `docs/sync-design.md` · `11` 화면 명세서 · `CLAUDE.md`)
방향: 기획자가 직접 지시하지 않았는데 Claude가 정해서 넣은 결정을 찾아, 남길지 · 고칠지 · 뺄지 정함
완료조건: 아래 토픽 전부 RESOLVED 또는 DROPPED
반영 대상: 근거 문서(`docs/sync-design.md` · `docs/beta-plan.md` · `11`) + 규범 문서(`CLAUDE.md`) + 해당 코드

재료 점검
- [x] R1 목적·성공기준 — CLAUDE.md 머리말(key problem), 01
- [x] R2 범위·산출물 — 07 Must/Should, docs/beta-plan.md 4절, 11 화면 명세서
- [x] R3 대상 — research/personas.md, 베타 테스터(PC 크롬)
- [x] R4 제약 — 12/28 사용성 테스트 · 12/29 제출, 무료 요금제, 키 원칙(CLAUDE.md)
- [x] R5 기결정 — 대화 기록, git 커밋, CLAUDE.md 날짜 붙은 결정

직접 지시로 정해진 것(다시 묻지 않음): 정적 웹앱 · PC 크롬, TypeScript · Vite · Preact, Cloudflare Pages(12/23 Workers로 배포), BYOK, 동의한 사람만 익명 지표, 12/28 뒤 배포, 선택 로그인 동기화(B) · Google 로그인 · 충돌 자동 합치기, 기존 코드 전부 정리, 코드 스타일, 새 흐름 5가지(맡기기 3길 · 새로운 도서 · 습득/방출 · 위키 · 소냐 폴더 · 창고), 오늘 추천 유지 · 할 때는 선택 속성 · 방출은 완전 삭제 · 습득 = md 1개 + 위키에 기록

STATUS: ALL_RESOLVED (2026-12-23)
RESOLVED: 11 / DROPPED: 0 / TOTAL: 11
- [x] T1  | CORE  | 같은 자료의 할 일을 두 기기에서 따로 체크했을 때 합치는 단위 | status:RESOLVED | decision:할 일마다 합치기 | applied:app/src/domain/LibraryMerger.ts · app/tests/merger.test.ts · docs/sync-design.md 3절 · CLAUDE.md 동기화 줄
- [x] T2  | CORE  | 처음 로그인 때 양쪽에 도서관이 있으면 묻지 않고 합침 | status:RESOLVED | decision:합치기 전에 한 번 물기 (한쪽에 책이 없으면 묻지 않고 책 있는 쪽) | applied:app/src/services/LibrarySync.ts · app/src/ui/AccountWindow.tsx · Home.tsx · app/tests/sync.test.ts · docs/sync-design.md 4절 · CLAUDE.md 동기화 줄
- [x] T3  | CORE  | 서버에 가는 범위와 그 안내 · 동의 방식 | status:RESOLVED | decision:전체 보내기 + 체크 동의 + 안내 문서 | applied:app/src/ui/AccountWindow.tsx(SignInWithConsent) · Onboard.tsx · styles.css · app/public/privacy.html · docs/sync-design.md 5절 · docs/beta-plan.md 5절 · CLAUDE.md 저장 줄
- [x] T4  | MINOR | 계정 기능 범위(로그아웃 남기기/지우기, 계정 지우기, 다른 계정이면 묻기) | status:RESOLVED | decision:세 가지 모두 두기 | applied:docs/sync-design.md 4절 (코드 변경 없음)
- [x] T5  | MINOR | 다른 기기의 고침을 받아 오는 때 | status:RESOLVED | decision:탭으로 돌아올 때 + 보는 동안 60초마다 | applied:app/src/services/LibrarySync.ts(PageVisibility) · SoniaServices.ts · config.ts · app/tests/sync.test.ts · testWorld.ts · docs/sync-design.md 2절
- [x] T6  | CORE  | 지도 서가 방 3칸 한계와 새 서가 만들기 없음 | status:RESOLVED | decision:현재는 빈 방에서 새 서가를 만들 수 있도록 개발(A)하고 방은 6칸까지 지원하되, 사서가 새 서가를 제안할 때 방을 늘리는 방향(C)으로 디벨롭할 수 있도록 | applied:app/src/domain/ShelfRooms.ts(새) · config.ts(shelfRoomsOnMap) · SoniaServices.ts · ui/LibraryMap.ts · Home.tsx · ShelfWindow.tsx · app/tests/shelfRooms.test.ts · 11 S01 · docs/beta-plan.md 부록 · CLAUDE.md 성장 규칙
- [x] T7  | MINOR | "언제 할까요?" 보기와 "알려 드릴게요" 문구(알림 없음) | status:RESOLVED | decision:문구 고치고, 그때가 되면 오늘 추천에 올리기 | applied:app/src/domain/WhenToDo.ts(새) · DailyRecommender.ts · LibraryEditor.ts · model.ts(task.dueOn) · config.ts(WHEN_CHOICES) · ui/BookWindow.tsx · Home.tsx · app/tests/whenToDo.test.ts · 07 R10·R11 · 11 S13 · CLAUDE.md 용어표
- [x] T8  | MINOR | 서가 미정 자료는 해내도 도장 없음 · 서가 없으면 습득 불가 | status:RESOLVED | decision:서가를 정하면 그때 도장 찍기 | applied:app/src/domain/GrowthKeeper.ts(catchUpStampsAfterShelfChosen) · ui/Home.tsx(꽂을 곳 바꾸기 · 다시 분류) · app/tests/growth.test.ts · CLAUDE.md 성장 규칙
- [x] T9  | MINOR | 게임 숫자 기본값 | status:RESOLVED | decision:그대로 두고 12/28 테스트로 맞추기 | applied:10 3절 "게임 숫자 맞추기" 표 · app/src/config.ts 머리말(임시값 표시) · CLAUDE.md 성장 규칙
- [x] T10 | MINOR | 규칙 분류의 서가 종류 · 낱말 목록 | status:RESOLVED | decision:커리어, 공부, 자기관리, 여행, 재무, 취미/문화 이렇게 우선 나누고 추후 서가의 성격은 개인화가 가능하게끔 개발해줘 | applied:app/src/config.ts(SHELF_KINDS 6개 + 경계 규칙, 요리 retired, SHELF_KINDS_TO_OFFER) · model.ts(Shelf.hintWords) · ItemClassifier.ts · ShelfRooms.ts · Onboard.tsx · app/tests(shelfRooms · editor · storageAndBackup) · 06 서가 카드 · CLAUDE.md 성장 규칙
- [x] T11 | MINOR | 글꼴을 Google Fonts · jsdelivr에서 불러옴 | status:RESOLVED | decision:글꼴을 앱에 함께 올리기 | applied:app/index.html(외부 링크 뺌) · app/src/main.tsx · app/package.json(galmuri · @fontsource/noto-sans-kr · @fontsource/silkscreen) · app/public/privacy.html · docs/beta-plan.md 5절
