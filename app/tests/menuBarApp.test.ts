import { describe, expect, it, vi } from 'vitest';
import type { SupabaseClient } from '@supabase/supabase-js';
import { MenuBarApp } from '../src/adapters/MenuBarApp';
import { MenuBarAccountGateway, SupabaseAccountGateway } from '../src/adapters/SupabaseCloud';
import { FakeAccount, FakeCloud, TestDevice } from './testWorld';

/** 메뉴바 앱 흉내: 화면이 앱에 한 말을 모으고, 로그인 주소에는 정해 둔 답을 돌려줌 */
function fakeHost(cameBackTo: unknown = 'sonia://signed-in?code=one-time') {
  const told: { kind: string }[] = [];
  const host: Record<string, unknown> = {
    webkit: { messageHandlers: { sonia: { postMessage: async (message: { kind: string }) => (told.push(message), message.kind === 'signIn' ? cameBackTo : null) } } },
  };
  return { host, told };
}

function fakeSupabase() {
  const signInWithOAuth = vi.fn(async () => ({ data: { url: 'https://example.supabase.co/auth/v1/authorize' }, error: null }));
  const exchangeCodeForSession = vi.fn(async () => ({ error: null }));
  return { client: { auth: { signInWithOAuth, exchangeCodeForSession } } as unknown as SupabaseClient, signInWithOAuth, exchangeCodeForSession };
}

describe('메뉴바 앱과 주고받기', () => {
  it('브라우저에서 열면 앱이 없다', () => {
    expect(MenuBarApp.find({})).toBeNull();
  });

  it('받을 준비가 되면 알리고, 앱이 건넨 링크의 답을 돌려준다', async () => {
    const { host, told } = fakeHost();
    const stop = MenuBarApp.find(host)!.receiveLinks(async (text) => ({ text: `받음 ${text}`, needsAttention: false }));
    expect(told).toEqual([{ kind: 'ready' }]);
    expect(await (host.soniaMenuBar as { give(t: string): Promise<unknown> }).give('https://a.b')).toEqual({ text: '받음 https://a.b', needsAttention: false });
    stop();
    expect(host.soniaMenuBar).toBeUndefined();
    expect(told.at(-1)).toEqual({ kind: 'notReady' });
  });
});

describe('메뉴바 앱에서 로그인', () => {
  it('화면을 옮기지 않고 브라우저에 맡긴 뒤, 돌아온 code로 로그인한다', async () => {
    const { host, told } = fakeHost();
    const supabase = fakeSupabase();
    await new MenuBarAccountGateway(supabase.client, MenuBarApp.find(host)!).signInWithGoogle();
    expect(supabase.signInWithOAuth).toHaveBeenCalledWith({ provider: 'google', options: { redirectTo: 'sonia://signed-in', skipBrowserRedirect: true } });
    expect(told).toEqual([{ kind: 'signIn', url: 'https://example.supabase.co/auth/v1/authorize' }]);
    expect(supabase.exchangeCodeForSession).toHaveBeenCalledWith('one-time');
  });

  it('거절하거나 창을 닫으면 로그인하지 않고 이유를 말한다', async () => {
    for (const cameBackTo of ['sonia://signed-in?error=access_denied&error_description=denied', null]) {
      const supabase = fakeSupabase();
      await expect(new MenuBarAccountGateway(supabase.client, MenuBarApp.find(fakeHost(cameBackTo).host)!).signInWithGoogle()).rejects.toThrow('마치지 못했어요');
      expect(supabase.exchangeCodeForSession).not.toHaveBeenCalled();
    }
  });
});

describe('로그아웃', () => {
  it('이 기기만 로그아웃하고, 서버가 답하지 않아도 멈추지 않는다', async () => {
    const signOut = vi.fn(async () => ({ error: { message: '서버 오류' } }));
    await new SupabaseAccountGateway({ auth: { signOut } } as unknown as SupabaseClient, 'https://example.com').signOut();
    expect(signOut).toHaveBeenCalledWith({ scope: 'local' });
  });
});

describe('로그인했는지 확인했는가', () => {
  it('확인하기 전의 signedOut과 확인한 뒤의 signedOut을 구분한다', async () => {
    const account = new FakeAccount();
    const { sync } = new TestDevice({ account, cloud: new FakeCloud(account) }).services;
    expect([sync.status.kind, sync.hasCheckedAccount]).toEqual(['signedOut', false]);
    await sync.start();
    expect([sync.status.kind, sync.hasCheckedAccount]).toEqual(['signedOut', true]);
  });
});
