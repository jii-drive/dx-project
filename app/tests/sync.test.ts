import { describe, expect, it } from 'vitest';
import { LibraryIdentity } from '../src/domain/LibraryIdentity';
import type { SyncNotice } from '../src/services/LibrarySync';
import { FakeAccount, FakeCloud, TestDevice } from './testWorld';

/** 서버 하나와, 그 서버를 같이 쓰는 기기(브라우저) 여럿 */
function world() {
  const account = new FakeAccount();
  const cloud = new FakeCloud(account);
  const makeDevice = (idPrefix: string) => new TestDevice({ idPrefix, cloud, account });
  return { account, cloud, makeDevice };
}

/** 기기에 도서관을 만들고 메모 하나를 맡김 (화면이 하는 일과 같음: keeper.replace) */
async function startLibraryWithMemo(device: TestDevice, memo: string) {
  const { services } = device;
  const library = services.factory.createEmptyLibrary({ shelfKinds: ['study', 'work'] });
  await services.keeper.replace(library);
  await handOffMemo(device, memo);
}

async function handOffMemo(device: TestDevice, memo: string) {
  const { services } = device;
  const outcome = await services.handOff.handOffMemo(services.keeper.current!, memo, { branch: 'todo' });
  if (outcome.kind !== 'placed') throw new Error('맡기기 실패');
  await services.keeper.replace(outcome.library);
}

const titles = (device: TestDevice) => device.services.keeper.current!.items.map((i) => i.title).sort();

describe('LibrarySync: 브라우저 우선 동기화', () => {
  it('서버 설정이 없으면 로그인을 쓸 수 없고 아무것도 보내지 않는다', async () => {
    const device = new TestDevice({ cloud: null, account: { isAvailable: false } as never });
    await device.services.sync.start();
    expect(device.services.sync.status.kind).toBe('unavailable');
    expect(device.services.sync.canSignIn).toBe(false);
  });

  it('로그인하지 않으면 서버에 보내지 않는다', async () => {
    const { cloud, makeDevice } = world();
    const device = makeDevice('A');
    await startLibraryWithMemo(device, '이력서 고치기');
    await device.services.sync.start();
    device.timers.runAll();
    expect(device.services.sync.status.kind).toBe('signedOut');
    expect(cloud.saveCalls).toBe(0);
  });

  it('처음 로그인하면 이 기기의 도서관을 서버에 올리고, 다른 기기는 그것을 받는다', async () => {
    const { account, cloud, makeDevice } = world();
    const laptop = makeDevice('A');
    await startLibraryWithMemo(laptop, '이력서 고치기');
    account.signInAs('user-1');
    await laptop.services.sync.start();
    expect(laptop.services.sync.status.kind).toBe('upToDate');
    expect(cloud.documentOf('user-1').items.length).toBe(1);

    const desktop = makeDevice('B');
    await desktop.services.keeper.loadFromThisDevice();
    await desktop.services.sync.start();
    expect(titles(desktop)).toEqual(['이력서 고치기']);
    expect(desktop.storage.library?.items.length).toBe(1); // 이 기기에도 저장됨
  });

  it('처음 로그인 때 양쪽에 책이 있으면 먼저 묻고, 고르기 전에는 아무것도 바꾸지 않는다', async () => {
    const { account, cloud, makeDevice } = world();
    const laptop = makeDevice('A');
    await startLibraryWithMemo(laptop, '이력서 고치기');
    account.signInAs('user-1');
    await laptop.services.sync.start();

    const desktop = makeDevice('B');
    await startLibraryWithMemo(desktop, '장보기');
    await desktop.services.sync.start();
    expect(desktop.services.sync.status).toMatchObject({ kind: 'firstSignInChoiceNeeded', itemsOnThisDevice: 1, itemsInAccount: 1 });
    expect(titles(desktop)).toEqual(['장보기']); // 묻는 동안은 아무것도 바꾸지 않음
    expect(cloud.documentOf('user-1').items.length).toBe(1);
  });

  it('처음 로그인 때 "계정 것 쓰기" · "이 브라우저 것 올리기"', async () => {
    const { account, cloud, makeDevice } = world();
    const laptop = makeDevice('A');
    await startLibraryWithMemo(laptop, '이력서 고치기');
    account.signInAs('user-1');
    await laptop.services.sync.start();

    const desktop = makeDevice('B');
    await startLibraryWithMemo(desktop, '장보기');
    await desktop.services.sync.start();
    await desktop.services.sync.continueFirstSignIn('useAccountLibrary');
    expect(titles(desktop)).toEqual(['이력서 고치기']);

    const tablet = makeDevice('C');
    await startLibraryWithMemo(tablet, '운동하기');
    await tablet.services.sync.start();
    await tablet.services.sync.continueFirstSignIn('uploadThisDevice');
    expect(cloud.documentOf('user-1').items.map((i) => i.title)).toEqual(['운동하기']);
  });

  it('처음 로그인 때 이 브라우저에 책이 없으면 묻지 않고 계정의 도서관을 연다 (빈 서가가 겹치지 않게)', async () => {
    const { account, makeDevice } = world();
    const laptop = makeDevice('A');
    await startLibraryWithMemo(laptop, '이력서 고치기');
    account.signInAs('user-1');
    await laptop.services.sync.start();

    const desktop = makeDevice('B');
    await desktop.services.keeper.replace(desktop.services.factory.createEmptyLibrary({ shelfKinds: ['study', 'work'] }));
    await desktop.services.sync.start();
    expect(desktop.services.sync.status.kind).toBe('upToDate');
    expect(titles(desktop)).toEqual(['이력서 고치기']);
    expect(desktop.services.keeper.current!.shelves.length).toBe(2);
  });

  it('고치면 잠시 뒤 서버에 올린다 (연달아 고치면 한 번만)', async () => {
    const { account, cloud, makeDevice } = world();
    const laptop = makeDevice('A');
    await startLibraryWithMemo(laptop, '이력서 고치기');
    account.signInAs('user-1');
    await laptop.services.sync.start();
    const savesAfterStart = cloud.saveCalls;

    await handOffMemo(laptop, '면접 준비하기');
    await handOffMemo(laptop, '포트폴리오 고치기');
    expect(laptop.timers.pending.length).toBe(1);
    laptop.timers.runAll();
    await laptop.services.sync.syncNow(); // 예약된 맞추기가 끝날 때까지 기다림
    expect(cloud.saveCalls).toBe(savesAfterStart + 1);
    expect(cloud.documentOf('user-1').items.length).toBe(3);
  });

  it('올리는 사이 다른 기기가 먼저 저장하면, 다시 받아 합쳐서 올린다 (덮어쓰지 않음)', async () => {
    const { account, cloud, makeDevice } = world();
    const laptop = makeDevice('A');
    await startLibraryWithMemo(laptop, '이력서 고치기');
    account.signInAs('user-1');
    await laptop.services.sync.start();
    const desktop = makeDevice('B');
    await desktop.services.sync.start();

    await handOffMemo(desktop, '장보기');
    // 데스크톱이 올리기 직전에 노트북이 먼저 저장함
    await handOffMemo(laptop, '면접 준비하기');
    cloud.beforeNextSave = () => {
      const row = cloud.rows.get('user-1')!;
      const laptopLibrary = laptop.services.keeper.current!;
      cloud.rows.set('user-1', { document: structuredClone(laptopLibrary), revision: row.revision + 1 });
    };
    await desktop.services.sync.syncNow();
    expect(cloud.documentOf('user-1').items.map((i) => i.title).sort()).toEqual(['면접 준비하기', '이력서 고치기', '장보기']);
    expect(titles(desktop)).toEqual(['면접 준비하기', '이력서 고치기', '장보기']);
  });

  it('보는 동안은 일정 간격마다 다른 기기의 고침을 받아 오고, 탭이 가려져 있으면 묻지 않는다', async () => {
    const { account, cloud, makeDevice } = world();
    const laptop = makeDevice('A');
    await startLibraryWithMemo(laptop, '이력서 고치기');
    account.signInAs('user-1');
    await laptop.services.sync.start();
    const desktop = makeDevice('B');
    await desktop.services.sync.start();

    await handOffMemo(laptop, '장보기');
    laptop.timers.runAll();
    await laptop.services.sync.syncNow();
    expect(titles(desktop)).toEqual(['이력서 고치기']); // 아직 받아 오기 전

    desktop.timers.runAll(); // 60초가 지남
    await desktop.services.sync.syncNow();
    expect(titles(desktop)).toEqual(['이력서 고치기', '장보기']);
    expect(cloud.saveCalls).toBeGreaterThan(0);
  });

  it('탭이 가려져 있으면 간격마다 묻지 않고, 돌아오면 바로 받아 온다', async () => {
    const { account, cloud, makeDevice } = world();
    const laptop = makeDevice('A');
    await startLibraryWithMemo(laptop, '이력서 고치기');
    account.signInAs('user-1');
    await laptop.services.sync.start();

    let visible = false;
    let comeBack = () => {};
    const desktop = new TestDevice({
      idPrefix: 'B',
      cloud,
      account,
      pageVisibility: { isVisible: () => visible, onBecameVisible: (l) => ((comeBack = l), () => {}) },
    });
    await desktop.services.sync.start();
    await handOffMemo(laptop, '장보기');
    laptop.timers.runAll();
    await laptop.services.sync.syncNow();

    desktop.timers.runAll(); // 가려진 동안 60초가 지남 → 묻지 않음
    await Promise.resolve();
    expect(titles(desktop)).toEqual(['이력서 고치기']);
    expect(desktop.timers.pending.length).toBe(0); // 가려진 동안은 다음 예약도 하지 않음
    visible = true;
    comeBack();
    await desktop.services.sync.syncNow();
    expect(titles(desktop)).toEqual(['이력서 고치기', '장보기']);
    expect(desktop.timers.pending.length).toBe(1); // 다시 간격 예약
  });

  it('인터넷이 끊기면 이 기기에는 남고, 다시 시도를 예약한다', async () => {
    const { account, cloud, makeDevice } = world();
    const laptop = makeDevice('A');
    await startLibraryWithMemo(laptop, '이력서 고치기');
    account.signInAs('user-1');
    cloud.offline = true;
    await laptop.services.sync.start();
    expect(laptop.services.sync.status.kind).toBe('waitingToRetry');
    expect(laptop.storage.library?.items.length).toBe(1);
    expect(laptop.timers.pending.length).toBeGreaterThan(0);

    cloud.offline = false;
    laptop.timers.runAll();
    await laptop.services.sync.syncNow();
    expect(laptop.services.sync.status.kind).toBe('upToDate');
    expect(cloud.documentOf('user-1').items.length).toBe(1);
  });

  it('이 브라우저가 다른 계정과 이어져 있으면 합치지 않고 묻는다', async () => {
    const { account, cloud, makeDevice } = world();
    const shared = makeDevice('A');
    await startLibraryWithMemo(shared, '이력서 고치기');
    account.signInAs('user-1');
    await shared.services.sync.start();
    await shared.services.sync.signOut({ keepLibraryOnThisDevice: true });

    account.signInAs('user-2');
    await shared.services.sync.syncNow();
    expect(shared.services.sync.status.kind).toBe('differentAccountLinked');
    expect(cloud.rows.has('user-2')).toBe(false);

    await shared.services.sync.openAccountLibraryInsteadOfThisDevice();
    expect(shared.services.keeper.current!.items).toEqual([]);
    expect(shared.services.sync.status.kind).toBe('upToDate');
    expect(cloud.documentOf('user-1').items.length).toBe(1); // 첫 계정의 도서관은 그대로
  });

  it('로그아웃하면 이 브라우저의 사본을 지운다 (서버에는 남음)', async () => {
    const { account, cloud, makeDevice } = world();
    const device = makeDevice('A');
    await startLibraryWithMemo(device, '이력서 고치기');
    account.signInAs('user-1');
    await device.services.sync.start();
    await device.services.sync.signOut();
    expect(device.storage.library).toBeNull();
    expect(device.storage.ledger).toBeNull();
    expect(cloud.documentOf('user-1').items.length).toBe(1);
  });

  it('계정을 지우면 서버의 도서관도 지워지고, 이 브라우저에서는 계속 쓴다', async () => {
    const { account, cloud, makeDevice } = world();
    const device = makeDevice('A');
    await startLibraryWithMemo(device, '이력서 고치기');
    account.signInAs('user-1');
    await device.services.sync.start();
    await device.services.sync.deleteAccount();
    expect(cloud.rows.has('user-1')).toBe(false);
    expect(device.services.keeper.current!.items.length).toBe(1);
    expect(device.services.sync.status.kind).toBe('signedOut');
  });

  it('못 올린 고침이 없으면 합치지 않고 서버의 도서관을 그대로 따른다', async () => {
    const { account, cloud, makeDevice } = world();
    const laptop = makeDevice('A');
    await startLibraryWithMemo(laptop, '이력서 고치기');
    account.signInAs('user-1');
    await laptop.services.sync.start();
    // 서버에서 책이 사라짐 (방출 기록 없이). 예전처럼 합치면 이 기기의 사본이 되살림
    const row = cloud.rows.get('user-1')!;
    cloud.rows.set('user-1', { document: { ...(row.document as object), items: [] }, revision: row.revision + 1 });
    await laptop.services.sync.syncNow();
    expect(titles(laptop)).toEqual([]);
    expect(cloud.documentOf('user-1').items).toEqual([]);
  });

  describe('처음부터 다시 시작 (12/24)', () => {
    /** 같은 계정에 이어진 기기 둘 */
    async function twoLinkedDevices() {
      const w = world();
      const laptop = w.makeDevice('A');
      await startLibraryWithMemo(laptop, '이력서 고치기');
      w.account.signInAs('user-1');
      await laptop.services.sync.start();
      const menuBar = w.makeDevice('B');
      await menuBar.services.sync.start();
      return { ...w, laptop, menuBar };
    }

    it('서버와 이 기기를 함께 비우고, 로그인은 그대로 온보딩을 기다린다', async () => {
      const { cloud, laptop } = await twoLinkedDevices();
      await laptop.services.sync.startOver();
      expect(cloud.documentOf('user-1')).toMatchObject({ items: [], shelves: [], stamps: [], awaitingSetup: true });
      expect(laptop.storage.library).toMatchObject({ items: [], awaitingSetup: true });
      expect(laptop.services.sync.status.kind).toBe('upToDate');
    });

    it('못 올린 고침이 있던 다른 기기도 새 도서관을 따르고, 옛 책을 되살리지 않는다', async () => {
      const { cloud, laptop, menuBar } = await twoLinkedDevices();
      const notices: SyncNotice[] = [];
      menuBar.services.sync.onNotice((n) => notices.push(n));
      await handOffMemo(menuBar, '장보기'); // 아직 올리지 않음
      await laptop.services.sync.startOver();
      await menuBar.services.sync.syncNow();
      expect(titles(menuBar)).toEqual([]);
      expect(cloud.documentOf('user-1').items).toEqual([]);
      expect(notices).toEqual([{ kind: 'libraryStartedOverElsewhere' }]);
    });

    it('번호가 없던 옛 도서관의 사본도 되살리지 않는다', async () => {
      const { cloud, laptop, menuBar } = await twoLinkedDevices();
      const { libraryId: _, ...old } = menuBar.services.keeper.current!;
      cloud.rows.set('user-1', { document: structuredClone(old), revision: 9 });
      for (const device of [laptop, menuBar]) {
        await device.services.keeper.replace(structuredClone(old));
        device.storage.ledger = { ...device.storage.ledger!, syncedFingerprint: undefined }; // 옛 장부
        await device.services.sync.syncNow();
        expect(titles(device)).toEqual(['이력서 고치기']);
      }
      await handOffMemo(menuBar, '장보기');
      await laptop.services.sync.startOver();
      await menuBar.services.sync.syncNow();
      expect(titles(menuBar)).toEqual([]);
    });

    it('다시 온보딩하면 다른 기기도 새 도서관을 받는다', async () => {
      const { laptop, menuBar } = await twoLinkedDevices();
      await laptop.services.sync.startOver();
      const { keeper, factory, sync } = laptop.services;
      await keeper.replace(LibraryIdentity.keep(factory.createEmptyLibrary({ libName: '새 도서관', shelfKinds: ['work'] }), keeper.current!));
      await handOffMemo(laptop, '운동하기');
      await sync.syncNow();
      await menuBar.services.sync.syncNow();
      expect(menuBar.services.keeper.current).toMatchObject({ libName: '새 도서관' });
      expect(menuBar.services.keeper.current!.awaitingSetup).toBeUndefined();
      expect(titles(menuBar)).toEqual(['운동하기']);
    });

    it('비운 도서관은 v2만 아는 옛 코드가 읽지 못하는 버전이다 (옛 탭이 합쳐서 되살리지 못하게)', async () => {
      const { cloud, laptop } = await twoLinkedDevices();
      await laptop.services.sync.startOver();
      expect(cloud.documentOf('user-1').schemaVersion).toBeGreaterThan(2);
    });

    it('서버의 도서관이 더 새 버전이면 올리지 않고 새로고침을 권한다', async () => {
      const { cloud, laptop } = await twoLinkedDevices();
      const newer = { ...cloud.documentOf('user-1'), schemaVersion: 99, items: [] };
      cloud.rows.set('user-1', { document: newer, revision: 50 });
      await handOffMemo(laptop, '장보기');
      await laptop.services.sync.syncNow();
      expect(laptop.services.sync.status.kind).toBe('appIsOutdated');
      expect(cloud.rows.get('user-1')).toEqual({ document: newer, revision: 50 });
      expect(titles(laptop)).toEqual(['이력서 고치기', '장보기']); // 이 기기의 고침은 그대로
    });

    it('서버에 닿지 않으면 아무것도 지우지 않는다', async () => {
      const { cloud, laptop } = await twoLinkedDevices();
      cloud.offline = true;
      await expect(laptop.services.sync.startOver()).rejects.toThrow();
      expect(titles(laptop)).toEqual(['이력서 고치기']);
    });

    it('로그인하지 않았으면 이 기기의 도서관만 지운다', async () => {
      const { cloud, makeDevice } = world();
      const device = makeDevice('A');
      await startLibraryWithMemo(device, '이력서 고치기');
      await device.services.sync.startOver();
      expect(device.storage.library).toBeNull();
      expect(cloud.saveCalls).toBe(0);
    });
  });

  it('백업을 불러온 뒤 맞춰도 불러온 책이 서버 것으로 되돌아가지 않는다', async () => {
    const { account, cloud, makeDevice } = world();
    const laptop = makeDevice('A');
    await startLibraryWithMemo(laptop, '이력서 고치기');
    const backup = structuredClone(laptop.services.keeper.current!);
    account.signInAs('user-1');
    await laptop.services.sync.start();
    await laptop.services.sync.startOver();
    await laptop.services.keeper.replace(backup, 'import');
    await laptop.services.sync.syncNow();
    expect(titles(laptop)).toEqual(['이력서 고치기']);
    expect(cloud.documentOf('user-1').items.length).toBe(1);
  });

  it('로그아웃하기 전에 못 올린 고침이 있는지 알 수 있다', async () => {
    const { account, cloud, makeDevice } = world();
    const device = makeDevice('A');
    await startLibraryWithMemo(device, '이력서 고치기');
    account.signInAs('user-1');
    await device.services.sync.start();
    await handOffMemo(device, '장보기');
    cloud.offline = true;
    expect(await device.services.sync.uploadEverythingBeforeSignOut()).toBe(false);
    cloud.offline = false;
    expect(await device.services.sync.uploadEverythingBeforeSignOut()).toBe(true);
    expect(cloud.documentOf('user-1').items.length).toBe(2);
  });

  it('저장에 실패하면 화면에 반영하지 않는다', async () => {
    const device = new TestDevice();
    const library = device.services.factory.createEmptyLibrary();
    device.storage.failNextSave = true;
    expect(await device.services.keeper.replace(library)).toBe(false);
    expect(device.services.keeper.current).toBeNull();
  });
});
