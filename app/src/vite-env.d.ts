/// <reference types="vite/client" />

interface ImportMetaEnv {
  /** Supabase 프로젝트 주소. 없으면 로그인 없이 이 브라우저에서만 동작 */
  readonly VITE_SUPABASE_URL?: string;
  /** Supabase anon(공개) 키. 보호는 DB의 RLS가 함 */
  readonly VITE_SUPABASE_ANON_KEY?: string;
}
