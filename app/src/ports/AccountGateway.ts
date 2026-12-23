/**
 * 로그인 경계. 지금: Supabase + Google 로그인.
 * 화면과 LibrarySync는 이 인터페이스만 압니다 → 다른 로그인 방식으로 바꿔 끼울 수 있음.
 */
export interface Account {
  id: string;
  email: string | null;
}

export interface AccountGateway {
  /** 서버 설정(주소 · 키)이 있어 로그인을 쓸 수 있는가. 없으면 화면은 로그인 버튼을 숨김 */
  readonly isAvailable: boolean;
  currentAccount(): Promise<Account | null>;
  /** Google 로그인 화면으로 이동합니다 (돌아오면 onAccountChange로 알려 줌) */
  signInWithGoogle(): Promise<void>;
  signOut(): Promise<void>;
  /** 로그인 · 로그아웃될 때 알려 줍니다. 돌려받은 함수로 그만 듣기 */
  onAccountChange(listener: (account: Account | null) => void): () => void;
}
