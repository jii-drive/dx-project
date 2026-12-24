/** 메뉴바에 놓은 링크를 사서가 받은 결과. 앱이 아이콘 아래 말풍선으로 보여 줌 */
export interface GivenAnswer {
  text: string;
  /** 사용자가 고르거나 봐야 할 것이 있음 (할 일 / 지식, 저장 실패) → 앱이 작은 창을 엶 */
  needsAttention: boolean;
}

type AppMessage = { kind: 'ready' } | { kind: 'notReady' } | { kind: 'signIn'; url: string };

/** 앱이 부를 수 있게 화면에 내놓는 것 (menubar-trial/SoniaPage.swift가 부름) */
interface PageForMenuBar {
  give(text: string): Promise<GivenAnswer>;
}

interface MenuBarHost {
  webkit?: { messageHandlers?: { sonia?: { postMessage(message: AppMessage): Promise<unknown> } } };
  soniaMenuBar?: PageForMenuBar;
}

/**
 * 이 화면을 감싼 PC 메뉴바 앱 (12/24). 앱과 화면이 주고받는 말은 이 파일에만 둡니다.
 * 브라우저에서 열었으면 find()가 null이라, 웹은 앱이 있는지 모르고 지금처럼 동작합니다.
 */
export class MenuBarApp {
  /** 로그인을 마친 브라우저가 앱으로 돌아오는 주소. Supabase의 Redirect URLs에도 같은 값이 있어야 함 */
  static readonly signedInUrl = 'sonia://signed-in';

  private constructor(private readonly host: MenuBarHost) {}

  static find(host: unknown = globalThis): MenuBarApp | null {
    const maybeApp = host as MenuBarHost;
    return maybeApp.webkit?.messageHandlers?.sonia ? new MenuBarApp(maybeApp) : null;
  }

  /** 이제 링크를 받을 수 있다고 앱에 알림. 앱은 그동안 받아 둔 링크를 하나씩 건넴. 돌려받은 함수로 그만 받기 */
  receiveLinks(give: (text: string) => Promise<GivenAnswer>): () => void {
    this.host.soniaMenuBar = { give };
    void this.tell({ kind: 'ready' });
    return () => {
      delete this.host.soniaMenuBar;
      void this.tell({ kind: 'notReady' });
    };
  }

  /**
   * 맥의 기본 브라우저에서 로그인하고, 돌아온 주소를 받음.
   * Google은 앱 안에 띄운 화면에서의 로그인을 막고, 사용자도 비밀번호를 앱에 넣지 않아도 되므로.
   */
  async signInWithBrowser(url: string): Promise<string> {
    const cameBackTo = await this.tell({ kind: 'signIn', url });
    if (typeof cameBackTo !== 'string') throw new Error('로그인을 마치지 못했어요');
    return cameBackTo;
  }

  private tell(message: AppMessage): Promise<unknown> {
    return this.host.webkit!.messageHandlers!.sonia!.postMessage(message);
  }
}
