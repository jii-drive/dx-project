# Supabase 준비 (로그인 · 서버 도서관)

로그인은 선택 기능입니다. 아래를 하지 않아도 앱은 이 브라우저에서만 동작합니다.
값을 넣으면 Google로 로그인한 사람의 도서관이 서버에 백업 · 동기화됩니다 (설계: `docs/sync-design.md`).

> 계정 만들기 · 키 입력 · 로그인 설정은 기획자가 직접 합니다. Claude는 키를 보거나 입력하지 않습니다.

## 1. 프로젝트 만들기

1. https://supabase.com 에 가입하고 **New project**
2. 만들기 화면에서
   - GitHub: 연결하지 않음 (표는 아래 2절 SQL로 한 번 만듦)
   - Region: **Northeast Asia (Seoul)** (개인정보 처리 안내에 "서울 지역"이라고 적어 둠. Auto로 두지 않음)
   - Database password: Generate로 만들고 비밀번호 관리자에 저장 (앱은 쓰지 않음)
   - Data access: Enable Data API **켬** · Grant API access to new tables automatically **끔** (권한은 SQL에서 직접 줌) · Enable RLS on new tables automatically **켬** (SQL에서도 켜지만 안전망)
3. 만들어지면 **Project Settings → API**에서 두 값을 확인합니다
   - Project URL → `VITE_SUPABASE_URL`
   - `anon` `public` 키 → `VITE_SUPABASE_ANON_KEY` (공개되도록 만든 키. `service_role` 키는 **절대 쓰지 않습니다**)

## 2. 표 · 접근 제한 · 함수 만들기

**SQL Editor → New query**에 `migrations/001_libraries.sql` 전체를 붙여 넣고 **Run**.
`libraries` 표, 자기 줄만 보이게 하는 RLS, `save_library` · `delete_my_account` 함수가 생깁니다.

## 3. Google 로그인 켜기

1. Google Cloud Console → **API 및 서비스 → OAuth 동의 화면**: 외부(External), 앱 이름 "소냐", 지원 이메일
2. **사용자 인증 정보 → OAuth 클라이언트 ID 만들기**: 웹 애플리케이션
   - 승인된 리디렉션 URI: Supabase의 **Authentication → Providers → Google** 화면에 보이는 Callback URL (`https://<프로젝트>.supabase.co/auth/v1/callback`)
3. 만든 클라이언트 ID · 비밀번호를 Supabase **Authentication → Providers → Google**에 넣고 켭니다
4. Supabase **Authentication → URL Configuration**
   - Site URL: 배포 주소 (`https://sonia.jikim-true.workers.dev`)
   - Redirect URLs: `https://sonia.jikim-true.workers.dev/**` 와 `http://localhost:5173/**` 추가. 메뉴바 앱을 쓰려면 `sonia://signed-in`도 추가 (`/**`는 Redirect URLs에만. Site URL에는 붙이지 않음)
5. 동의 화면이 "테스트" 상태면 테스트 사용자로 등록한 Google 계정만 로그인됩니다. 베타 테스터가 많으면 "프로덕션으로 게시"합니다 (이메일 · 프로필만 쓰므로 Google 검수가 필요 없음)

## 4. 앱에 값 넣기

- 내 컴퓨터: `app/.env.example`을 `app/.env.local`로 복사해 두 값을 채우고 `npm run dev` 다시 시작
- Cloudflare: Workers & Pages → `sonia` → Settings → Build → **빌드 변수(Build variables)**에 같은 이름으로 넣고 다시 배포. 빌드할 때 화면 코드에 들어가는 값이라 런타임 변수에 넣으면 적용되지 않음

## 5. 확인

1. 앱 오른쪽 위 **로그인**(Google) → 돌아오면 "동기화됨"
2. Supabase **Table Editor → libraries**에 내 줄이 하나 생김
3. 다른 브라우저(시크릿 창)에서 같은 계정으로 로그인 → 같은 도서관이 열림

## 알아 둘 것

- 무료 프로젝트는 **일주일 동안 요청이 없으면 잠듭니다.** 잠들어도 앱은 이 브라우저 사본으로 계속 쓰고, 대시보드에서 깨우면 다시 맞춥니다. 오래 운영하려면 유료(Pro)를 검토합니다
- 서버에 가는 것: 도서관 전체(서가 · 자료 · 할 일 · 위키 · 도장 · 추천 상태)와 Google 계정 이메일 · 이름 · 프로필 사진 주소(로그인할 때 Supabase가 함께 저장). OpenAI 키는 가지 않습니다
- 계정 지우기: 앱 설정 → 계정 지우기 (`delete_my_account`가 계정과 도서관을 함께 지움)
