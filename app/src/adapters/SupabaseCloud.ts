import { createClient, type SupabaseClient } from '@supabase/supabase-js';
import type { Account, AccountGateway } from '../ports/AccountGateway';
import { MenuBarApp } from './MenuBarApp';
import type { CloudLibrarySnapshot, CloudLibraryStore, CloudSaveResult } from '../ports/CloudLibraryStore';

/**
 * Supabase 연결 (로그인 + 서버 도서관).
 *
 * 필요한 값 두 개는 빌드할 때 환경 변수로 받습니다 (저장소에 넣지 않음):
 *   VITE_SUPABASE_URL       프로젝트 주소 (https://xxxx.supabase.co)
 *   VITE_SUPABASE_ANON_KEY  anon(공개) 키 — 공개되도록 만든 값이고, 실제 보호는 DB의 RLS가 합니다
 * 값이 없으면 createSupabaseConnection()이 null을 돌려주고, 앱은 로그인 없이 이 브라우저에서만 동작합니다.
 * DB 쪽 준비(표 · RLS · 함수)는 app/supabase/migrations/ 와 app/supabase/README.md 를 보세요.
 */
export function createSupabaseConnection(url: string | undefined, anonKey: string | undefined): SupabaseClient | null {
  if (!url || !anonKey) return null;
  return createClient(url, anonKey, {
    auth: {
      persistSession: true, // 로그인 상태를 이 브라우저에 기억 (새로고침해도 유지)
      detectSessionInUrl: true, // Google 로그인에서 돌아온 주소의 토큰을 읽음
      flowType: 'pkce',
    },
  });
}

/** Supabase의 libraries 표 + save_library · delete_my_account 함수 */
export class SupabaseCloudLibraryStore implements CloudLibraryStore {
  constructor(private readonly client: SupabaseClient) {}

  async fetchLibrary(): Promise<CloudLibrarySnapshot | null> {
    // RLS 덕분에 로그인한 사람의 줄만 보입니다 (사용자마다 한 줄)
    const { data, error } = await this.client.from('libraries').select('document, revision').maybeSingle();
    if (error) throw new Error(`서버의 도서관을 받지 못했어요 (${error.message})`);
    return data ? { document: data.document, revision: Number(data.revision) } : null;
  }

  async saveIfUnchanged(expectedRevision: number, library: unknown, deviceId: string): Promise<CloudSaveResult> {
    const { data, error } = await this.client.rpc('save_library', {
      expected_revision: expectedRevision,
      new_document: library,
      device: deviceId,
    });
    if (error) throw new Error(`서버에 저장하지 못했어요 (${error.message})`);
    const row = (Array.isArray(data) ? data[0] : data) as { saved: boolean; revision: number; document: unknown } | undefined;
    if (!row) throw new Error('서버의 답을 읽지 못했어요');
    if (row.saved) return { saved: true, revision: Number(row.revision) };
    return { saved: false, current: row.document == null ? null : { document: row.document, revision: Number(row.revision) } };
  }

  async deleteAccountAndCloudLibrary(): Promise<void> {
    const { error } = await this.client.rpc('delete_my_account');
    if (error) throw new Error(`계정을 지우지 못했어요 (${error.message})`);
  }
}

/** Supabase 로그인 (Google) */
export class SupabaseAccountGateway implements AccountGateway {
  readonly isAvailable = true;

  constructor(
    protected readonly client: SupabaseClient,
    /** 로그인 뒤 돌아올 주소 (보통 앱 주소) */
    private readonly returnUrl: string,
  ) {}

  async currentAccount(): Promise<Account | null> {
    const { data } = await this.client.auth.getSession();
    const user = data.session?.user;
    return user ? { id: user.id, email: user.email ?? null } : null;
  }

  async signInWithGoogle(): Promise<void> {
    const { error } = await this.client.auth.signInWithOAuth({ provider: 'google', options: { redirectTo: this.returnUrl } });
    if (error) throw new Error(`Google 로그인을 시작하지 못했어요 (${error.message})`);
  }

  async signOut(): Promise<void> {
    // 이 기기만 로그아웃. 기본값(global)은 다른 기기까지 모두 로그아웃시켜서, 메뉴바 앱에서 나오면 웹도 풀림 (12/24)
    // 서버가 답하지 않아도 이 기기에서는 먼저 로그아웃되므로, 돌아온 오류로 멈추지 않음 (멈추면 사본 · 키를 지우는 다음 일이 빠짐)
    await this.client.auth.signOut({ scope: 'local' });
  }

  onAccountChange(listener: (account: Account | null) => void): () => void {
    const { data } = this.client.auth.onAuthStateChange((event, session) => {
      // 토큰만 새로 받은 경우(TOKEN_REFRESHED)는 계정이 바뀐 게 아니므로 알리지 않음
      if (event === 'SIGNED_IN' || event === 'SIGNED_OUT' || event === 'USER_UPDATED') {
        const user = session?.user;
        listener(user ? { id: user.id, email: user.email ?? null } : null);
      }
    });
    return () => data.subscription.unsubscribe();
  }
}

/**
 * 메뉴바 앱 안에서의 로그인 (12/24). 로그인 화면은 맥의 기본 브라우저에서 열고, 받은 일회용 code만 앱으로 가져옵니다.
 * code는 이 화면이 처음에 만들어 둔 비밀값(PKCE)이 있어야 쓸 수 있어, 다른 앱이 주소를 가로채도 로그인할 수 없습니다.
 */
export class MenuBarAccountGateway extends SupabaseAccountGateway {
  constructor(client: SupabaseClient, private readonly menuBarApp: MenuBarApp) {
    super(client, MenuBarApp.signedInUrl);
  }

  override async signInWithGoogle(): Promise<void> {
    const { data, error } = await this.client.auth.signInWithOAuth({ provider: 'google', options: { redirectTo: MenuBarApp.signedInUrl, skipBrowserRedirect: true } });
    if (error || !data.url) throw new Error(`Google 로그인을 시작하지 못했어요 (${error?.message ?? '주소 없음'})`);
    const cameBackTo = new URL(await this.menuBarApp.signInWithBrowser(data.url));
    const code = cameBackTo.searchParams.get('code');
    if (!code) throw new Error(`Google 로그인을 마치지 못했어요 (${cameBackTo.searchParams.get('error_description') ?? '받은 값 없음'})`);
    const exchanged = await this.client.auth.exchangeCodeForSession(code);
    if (exchanged.error) throw new Error(`Google 로그인을 마치지 못했어요 (${exchanged.error.message})`);
  }
}

/** 서버 설정이 없을 때의 로그인 자리 (로그인 버튼을 숨기게 함) */
export class UnavailableAccountGateway implements AccountGateway {
  readonly isAvailable = false;
  async currentAccount() {
    return null;
  }
  async signInWithGoogle() {
    throw new Error('로그인이 아직 준비되지 않았어요');
  }
  async signOut() {}
  onAccountChange() {
    return () => undefined;
  }
}
