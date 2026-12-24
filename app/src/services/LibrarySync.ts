import { SONIA_SETTINGS, type SoniaSettings } from '../config';
import { LibraryIdentity } from '../domain/LibraryIdentity';
import { LibraryMerger } from '../domain/LibraryMerger';
import { LibraryMigrator, UnreadableLibraryError } from '../domain/LibraryMigrator';
import type { Clock, IdGenerator, Library, Timestamp } from '../domain/model';
import type { Account, AccountGateway } from '../ports/AccountGateway';
import type { CloudLibraryStore } from '../ports/CloudLibraryStore';
import type { LibraryStorage, SyncLedger } from '../ports/LibraryStorage';
import type { LibraryKeeper } from './LibraryKeeper';

/** 지금 동기화가 어떤 상태인지 (화면의 계정 표시에 그대로 씀) */
export type SyncStatus =
  /** 서버 설정이 없어 로그인을 쓸 수 없음 → 이 브라우저에서만 */
  | { kind: 'unavailable' }
  | { kind: 'signedOut' }
  | { kind: 'syncing'; account: Account }
  | { kind: 'upToDate'; account: Account; lastSyncedAt: Timestamp }
  /** 인터넷이 끊겼거나 서버가 잠듦. 이 브라우저에는 저장되어 있고, 잠시 뒤 다시 시도 */
  | { kind: 'waitingToRetry'; account: Account; reason: string }
  /** 서버의 도서관을 더 새 소냐가 저장함 → 이 창은 옛 코드라 새로고침해야 함. 그때까지 받지도 올리지도 않음 (12/24) */
  | { kind: 'appIsOutdated'; account: Account }
  /** 이 브라우저의 도서관은 다른 계정과 이어져 있음 → 사용자에게 물어야 함 */
  | { kind: 'differentAccountLinked'; account: Account }
  /** 처음 로그인했는데 이 브라우저와 계정 양쪽에 책이 있음 → 어떻게 할지 사용자에게 물어야 함 (12/23, docs/grip T2) */
  | { kind: 'firstSignInChoiceNeeded'; account: Account; itemsOnThisDevice: number; itemsInAccount: number };

/**
 * 처음 로그인할 때 양쪽에 도서관이 있으면 고르는 길
 * 합치기는 뺌 (12/24): 원본은 하나라서 어느 쪽을 쓸지만 물음
 * - useAccountLibrary: 계정의 도서관을 열고 이 브라우저 것은 버림 (화면이 먼저 내보내기를 권함)
 * - uploadThisDevice: 이 브라우저의 도서관으로 계정의 도서관을 바꿈
 */
export type FirstSignInChoice = 'useAccountLibrary' | 'uploadThisDevice';

/** 사서가 한 번 알려 줄 만한 일 */
export type SyncNotice =
  /** 다른 기기에서 처음부터 다시 시작했거나 도서관을 통째로 바꿔서, 이 기기도 그것을 따름 (12/24) */
  | { kind: 'libraryStartedOverElsewhere' }
  | { kind: 'receivedChangesFromOtherDevice'; itemsAdded: number; itemsRemoved: number };

/** 시간 맞춰 부르기. 시험에서는 손으로 돌리는 가짜 타이머를 넣습니다 */
export interface Timers {
  schedule(callback: () => void, delayMs: number): () => void;
}

/**
 * 화면이 보이는지 알려 주는 경계 (브라우저에서는 document.visibilityState).
 * 동기화 엔진이 window · document를 직접 부르지 않게 따로 받습니다. 없으면 "늘 보임"으로 봅니다.
 */
export interface PageVisibility {
  isVisible(): boolean;
  /** 다른 탭 · 창을 보다가 소냐로 돌아왔을 때 알려 줌. 돌려받은 함수로 그만 듣기 */
  onBecameVisible(listener: () => void): () => void;
}

export interface LibrarySyncParts {
  keeper: LibraryKeeper;
  storage: LibraryStorage;
  /** 서버 설정이 없으면 null (그러면 account.isAvailable도 false) */
  cloud: CloudLibraryStore | null;
  account: AccountGateway;
  merger: LibraryMerger;
  clock: Clock;
  ids: IdGenerator;
  timers: Timers;
  pageVisibility?: PageVisibility;
  /** 다른 계정으로 로그인해 그 계정의 새 도서관을 열 때, 계정에 도서관이 없으면 만들 도서관. 처음부터 다시 시작할 때도 씀 (온보딩을 기다리는 빈 도서관) */
  createLibraryAwaitingSetup: () => Library;
  settings?: SoniaSettings;
}

/**
 * 로그인한 사람의 도서관을 서버와 맞춥니다 (docs/sync-design.md).
 *
 * 원본은 서버 하나입니다 (12/24 기획자 결정. 전에는 브라우저와 서버가 똑같이 원본이라, 한쪽을 비워도 되살아났음).
 * 이 기기의 도서관은 빨리 열고 인터넷이 끊겨도 쓰기 위한 사본이고, 아직 못 올린 고침이 있을 때만 서버 것과 합칩니다.
 *
 * 하는 일
 * 1. 이 기기에서 고칠 때마다(LibraryKeeper 알림) 잠시 기다렸다가 서버와 맞춥니다.
 * 2. 맞추기(syncNow) = 서버 것을 받아 → 못 올린 고침이 있으면 합치고, 없으면 그대로 따름 → 이 기기에 저장 → 서버 것과 다르면 올림.
 *    올릴 때 그새 다른 기기가 고쳤으면(revision이 바뀜) 다시 받아 합쳐서 올립니다 (최대 몇 번).
 * 3. 로그인하지 않았으면 아무것도 보내지 않습니다.
 *
 * 하지 않는 일: 화면 그리기. 상태(SyncStatus)와 알림(SyncNotice)만 내보냅니다.
 */
export class LibrarySync {
  private static readonly maxAttemptsWhenOthersAreSaving = 4;

  private statusNow: SyncStatus;
  private readonly statusListeners = new Set<(status: SyncStatus) => void>();
  private readonly noticeListeners = new Set<(notice: SyncNotice) => void>();
  /** 로그인했는지 한 번이라도 확인했는가. 그 전의 signedOut은 "아직 모름"이라, 로그인을 요구하는 화면(메뉴바 앱)이 잘못 띄우지 않게 */
  private accountCheckedYet = false;
  private cancelScheduledSync: (() => void) | null = null;
  private syncInProgress: Promise<void> | null = null;
  private followUpSync: Promise<void> | null = null;
  /** 사용자가 고른 처음 로그인 길. 맞추기가 끝나면 비움 */
  private chosenFirstSignIn: FirstSignInChoice | null = null;
  private readonly settings: SoniaSettings;

  constructor(private readonly parts: LibrarySyncParts) {
    this.settings = parts.settings ?? SONIA_SETTINGS;
    this.statusNow = parts.account.isAvailable && parts.cloud ? { kind: 'signedOut' } : { kind: 'unavailable' };
  }

  get status(): SyncStatus {
    return this.statusNow;
  }

  get hasCheckedAccount(): boolean {
    return this.accountCheckedYet;
  }

  get canSignIn(): boolean {
    return this.statusNow.kind !== 'unavailable';
  }

  onStatusChange(listener: (status: SyncStatus) => void): () => void {
    this.statusListeners.add(listener);
    return () => this.statusListeners.delete(listener);
  }

  onNotice(listener: (notice: SyncNotice) => void): () => void {
    this.noticeListeners.add(listener);
    return () => this.noticeListeners.delete(listener);
  }

  /** 앱을 열 때 한 번 부릅니다: 고침 알림 듣기 · 로그인 변화 듣기 · 로그인돼 있으면 바로 맞추기 */
  async start(): Promise<void> {
    if (!this.canSignIn) return;
    this.parts.keeper.subscribe((_library, origin) => {
      if (origin !== 'cloud') this.syncSoon(this.settings.cloudUploadDelayMs);
    });
    this.parts.account.onAccountChange(() => void this.syncNow());
    // 다른 기기의 고침을 받아 오는 때 (12/23 기획자 결정, docs/grip T5):
    // 열 때 · 로그인할 때 · 이 브라우저에서 고칠 때에 더해, 탭으로 돌아올 때와 보는 동안 일정 간격마다
    this.parts.pageVisibility?.onBecameVisible(() => void this.syncNow());
    await this.syncNow();
  }

  /** 잠시 뒤 맞추기 (연달아 고치면 마지막 고침 뒤 한 번만) */
  syncSoon(delayMs: number): void {
    this.cancelScheduledSync?.();
    this.cancelScheduledSync = this.parts.timers.schedule(() => void this.syncNow(), delayMs);
  }

  /**
   * 지금 맞추기. 이미 맞추는 중이면 그것이 끝난 뒤 한 번 더 맞추고, 그 두 번째까지 끝나야 돌아옵니다.
   * (맞추는 도중에 사용자가 또 고쳤을 수 있으므로. 여러 번 부탁해도 뒤따르는 맞추기는 하나로 묶음)
   */
  async syncNow(): Promise<void> {
    if (!this.canSignIn) return;
    if (this.syncInProgress) {
      this.followUpSync ??= this.syncInProgress.then(() => {
        this.followUpSync = null;
        return this.syncNow();
      });
      return this.followUpSync;
    }
    this.syncInProgress = this.runOneSync().finally(() => {
      this.syncInProgress = null;
    });
    return this.syncInProgress;
  }

  /** "처음 로그인: 어떻게 할까요?"에서 고른 길로 맞추기를 이어 갑니다 */
  async continueFirstSignIn(choice: FirstSignInChoice): Promise<void> {
    this.chosenFirstSignIn = choice;
    await this.syncNow();
  }

  async signInWithGoogle(): Promise<void> {
    await this.parts.account.signInWithGoogle();
  }

  /**
   * 로그아웃하기 전에: 남은 고침을 올려 보고, 모두 서버에 있으면 true.
   * 로그아웃하면 이 기기의 사본을 지우므로, false면 화면이 "아직 못 올린 고침이 있어요"라고 먼저 알려야 합니다.
   */
  async uploadEverythingBeforeSignOut(): Promise<boolean> {
    await this.syncNow();
    if (this.statusNow.kind !== 'upToDate') return false;
    const current = this.parts.keeper.current;
    const ledger = await this.loadOrCreateLedger();
    return !current || ledger.syncedFingerprint === LibraryMerger.fingerprintOf(current);
  }

  /**
   * 로그아웃 (12/24): 서버가 원본이므로 이 기기의 사본은 지웁니다. 다시 로그인하면 그대로 받아 옵니다.
   * keepLibraryOnThisDevice는 이 기기의 도서관이 지금 계정의 것이 아닐 때(differentAccountLinked)만 씁니다. 서버에 있는지 알 수 없어서입니다.
   */
  async signOut(options: { keepLibraryOnThisDevice?: boolean } = {}): Promise<void> {
    await this.parts.account.signOut();
    if (!options.keepLibraryOnThisDevice) {
      await this.parts.keeper.forgetOnThisDevice();
      await this.parts.storage.clearSyncLedger();
    }
    this.setStatus({ kind: 'signedOut' });
  }

  /**
   * 처음부터 다시 시작 (12/24). 되돌릴 수 없으므로 화면이 먼저 내보내기를 권하고 한 번 더 확인합니다.
   * - 로그인했으면: 서버의 도서관을 새 번호의 빈 도서관으로 바꾸고, 된 뒤에만 이 기기를 바꿉니다. 로그인은 그대로입니다.
   *   줄을 지우지 않고 바꾸는 까닭: 다른 기기가 "지워졌다"와 "아직 없다"를 구분하지 못해 옛 사본을 다시 올리기 때문입니다.
   * - 로그인하지 않았으면: 이 기기의 도서관만 지웁니다.
   * 서버에 닿지 않으면 throw하고 아무것도 바꾸지 않습니다.
   */
  async startOver(): Promise<void> {
    const account = this.canSignIn ? await this.parts.account.currentAccount() : null;
    if (!account) {
      await this.parts.keeper.forgetOnThisDevice();
      await this.parts.storage.clearSyncLedger();
      return;
    }
    // 돌고 있는 맞추기가 옛 도서관을 뒤늦게 올리지 않게, 끝나기를 기다렸다가 자리를 차지함
    while (this.syncInProgress) await this.syncInProgress;
    const work = this.replaceAccountLibraryWithFreshOne(account);
    this.syncInProgress = work.catch(() => undefined).finally(() => {
      this.syncInProgress = null;
    });
    await work;
  }

  private async replaceAccountLibraryWithFreshOne(account: Account): Promise<void> {
    const ledger = await this.loadOrCreateLedger();
    // 이 기기의 도서관이 아직 지금 계정과 이어지지 않았으면, 보지도 못한 계정의 도서관을 지우게 되므로 막음
    if (ledger.linkedAccountId !== account.id) throw new Error('이 브라우저가 아직 계정의 도서관과 이어지지 않았어요. 위쪽 계정 단추에서 먼저 맞춰 주세요.');
    const fresh = this.parts.createLibraryAwaitingSetup();
    for (let attempt = 1; attempt <= LibrarySync.maxAttemptsWhenOthersAreSaving; attempt++) {
      const snapshot = await this.parts.cloud!.fetchLibrary();
      const result = await this.parts.cloud!.saveIfUnchanged(snapshot?.revision ?? 0, fresh, ledger.deviceId);
      if (!result.saved) continue; // 그새 다른 기기가 저장함 → 그 고침까지 비우기로 한 것이므로 다시
      if (!(await this.parts.keeper.replace(fresh, 'cloud'))) throw new Error('서버는 비웠지만 이 브라우저에 저장하지 못했어요. 새로고침하면 새 도서관을 받아 와요.');
      const now = this.parts.clock.now();
      await this.parts.storage.saveSyncLedger({ ...ledger, linkedAccountId: account.id, knownCloudRevision: result.revision, lastSyncedAt: now, syncedFingerprint: LibraryMerger.fingerprintOf(fresh) });
      this.setStatus({ kind: 'upToDate', account, lastSyncedAt: now });
      return;
    }
    throw new Error('다른 기기에서 계속 저장 중이에요. 잠시 뒤 다시 해 주세요.');
  }

  /**
   * "이 브라우저에는 다른 계정의 도서관이 있어요"에서 "이 계정의 도서관 열기"를 고름.
   * 이 브라우저의 도서관을 지금 계정의 도서관으로 바꿉니다 (계정에 없으면 빈 도서관).
   * 화면은 부르기 전에 내보내기를 권합니다.
   */
  async openAccountLibraryInsteadOfThisDevice(): Promise<void> {
    const account = await this.parts.account.currentAccount();
    if (!account || !this.parts.cloud) return;
    const snapshot = await this.parts.cloud.fetchLibrary();
    const accountLibrary: Library = snapshot ? LibraryMigrator.migrate(snapshot.document) : this.parts.createLibraryAwaitingSetup();
    await this.parts.keeper.replace(accountLibrary, 'cloud');
    const ledger = await this.loadOrCreateLedger();
    await this.parts.storage.saveSyncLedger({ ...ledger, linkedAccountId: account.id, knownCloudRevision: snapshot?.revision ?? 0, syncedFingerprint: snapshot ? LibraryMerger.fingerprintOf(accountLibrary) : null });
    await this.syncNow();
  }

  /** 계정 지우기: 서버의 계정 · 도서관을 지우고 로그아웃. 이 브라우저의 도서관은 로그인 없이 계속 씀 */
  async deleteAccount(): Promise<void> {
    if (!this.parts.cloud) return;
    await this.parts.cloud.deleteAccountAndCloudLibrary();
    await this.parts.account.signOut().catch(() => undefined);
    const ledger = await this.loadOrCreateLedger();
    await this.parts.storage.saveSyncLedger({ ...ledger, linkedAccountId: null, knownCloudRevision: 0, lastSyncedAt: null, syncedFingerprint: null });
    this.setStatus({ kind: 'signedOut' });
  }

  // ── 맞추기 한 번 ──────────────────────────────────────────

  private async runOneSync(): Promise<void> {
    const cloud = this.parts.cloud!;
    const account = await this.parts.account.currentAccount();
    this.accountCheckedYet = true;
    if (!account) return this.setStatus({ kind: 'signedOut' });

    const ledger = await this.loadOrCreateLedger();
    if (ledger.linkedAccountId && ledger.linkedAccountId !== account.id) return this.setStatus({ kind: 'differentAccountLinked', account });

    this.setStatus({ kind: 'syncing', account });
    const isFirstSyncForThisAccount = ledger.linkedAccountId === null;
    /** 이번에 서버와 같아진 도서관. 이 뒤에 사용자가 또 고치면 지문이 달라져 다음 맞추기가 올림 */
    let lastTarget: Library | null = null;
    try {
      for (let attempt = 1; attempt <= LibrarySync.maxAttemptsWhenOthersAreSaving; attempt++) {
        const libraryBeforeFetch = this.parts.keeper.current;
        const snapshot = await cloud.fetchLibrary();
        const cloudLibrary = snapshot ? LibraryMigrator.migrate(snapshot.document) : null;

        // 1) 처음 로그인이면 어떻게 이을지 정함 (양쪽에 책이 있으면 사용자에게 물음)
        const way = isFirstSyncForThisAccount ? this.firstSignInWay(libraryBeforeFetch, cloudLibrary) : this.linkedWay(libraryBeforeFetch, cloudLibrary, ledger);
        if (way === 'askUser') {
          return this.setStatus({
            kind: 'firstSignInChoiceNeeded',
            account,
            itemsOnThisDevice: libraryBeforeFetch!.items.length,
            itemsInAccount: cloudLibrary!.items.length,
          });
        }

        // 2) 정한 길대로 서버 것과 이 기기 것을 이음
        let target: Library | null =
          way === 'useAccountLibrary' || way === 'followNewLibrary' ? cloudLibrary
          : way === 'uploadThisDevice' ? libraryBeforeFetch
          : this.parts.merger.merge(libraryBeforeFetch!, cloudLibrary!).library;
        if (!target) break; // 양쪽 모두 비어 있음 (아직 도서관을 만들기 전)
        if (attempt === 1 && !isFirstSyncForThisAccount) this.tellWhatCameFromAccount(way, libraryBeforeFetch, target);

        // 3) 서버에서 받는 동안 사용자가 또 고쳤다면, 그 고침도 합침 (나중에 고친 쪽이 이기므로 고침이 지켜짐)
        //    번호가 다른 도서관이면(계정 것을 열기로 했거나 다시 시작함) 이 기기 것은 버리기로 한 것이므로 합치지 않음
        const libraryNow = this.parts.keeper.current;
        if (libraryNow && libraryNow !== libraryBeforeFetch && LibraryIdentity.isSame(libraryNow, target)) target = this.parts.merger.merge(libraryNow, target).library;
        lastTarget = target;

        // 4) 이 기기에 저장 (내용이 바뀐 경우만)
        if (!LibraryMerger.sameContent(target, this.parts.keeper.current)) await this.parts.keeper.replace(target, 'cloud');

        // 5) 서버 것과 같으면 끝, 다르면 올림. 그새 다른 기기가 올렸으면 처음부터 다시
        if (snapshot && LibraryMerger.sameContent(target, cloudLibrary)) {
          ledger.knownCloudRevision = snapshot.revision;
          break;
        }
        const result = await cloud.saveIfUnchanged(snapshot?.revision ?? 0, target, ledger.deviceId);
        if (result.saved) {
          ledger.knownCloudRevision = result.revision;
          break;
        }
        if (attempt === LibrarySync.maxAttemptsWhenOthersAreSaving) throw new Error('다른 기기에서 계속 저장 중이에요');
      }
      this.chosenFirstSignIn = null;
      const now = this.parts.clock.now();
      await this.parts.storage.saveSyncLedger({ ...ledger, linkedAccountId: account.id, lastSyncedAt: now, syncedFingerprint: lastTarget && LibraryMerger.fingerprintOf(lastTarget) });
      this.setStatus({ kind: 'upToDate', account, lastSyncedAt: now });
      this.scheduleNextCheckWhileVisible();
    } catch (error) {
      if (error instanceof UnreadableLibraryError && error.isFromNewerApp) return this.setStatus({ kind: 'appIsOutdated', account });
      this.setStatus({ kind: 'waitingToRetry', account, reason: error instanceof Error ? error.message : String(error) });
      this.syncSoon(this.settings.cloudCheckIntervalMs);
    }
  }

  /**
   * 보는 동안 cloudCheckIntervalMs마다 다시 맞춥니다.
   * 탭이 가려져 있으면 묻지 않고 다음 예약도 하지 않습니다(무료 요금제 요청을 아끼려고). 돌아오면 onBecameVisible이 다시 시작합니다.
   * 이 브라우저에서 고치면 syncSoon이 이 예약을 짧은 예약으로 바꾸고, 맞춘 뒤 다시 이 예약이 걸립니다.
   */
  private scheduleNextCheckWhileVisible(): void {
    this.cancelScheduledSync?.();
    this.cancelScheduledSync = this.parts.timers.schedule(() => {
      if (this.parts.pageVisibility && !this.parts.pageVisibility.isVisible()) return;
      void this.syncNow();
    }, this.settings.cloudCheckIntervalMs);
  }

  /**
   * 처음 로그인할 때 어떻게 이을지.
   * 한쪽에 책이 없으면 묻지 않고 책이 있는 쪽을 씀. 양쪽 모두 책이 있으면 사용자가 고른 길, 아직 고르지 않았으면 askUser.
   */
  private firstSignInWay(onThisDevice: Library | null, inCloud: Library | null): FirstSignInChoice | 'askUser' {
    if (!inCloud) return 'uploadThisDevice';
    if (!onThisDevice) return 'useAccountLibrary';
    if (inCloud.awaitingSetup) return 'uploadThisDevice'; // 계정 쪽은 다시 시작한 뒤 비어 있음. 방금 온보딩한 이 기기 것을 씀
    if (!onThisDevice.items.length) return 'useAccountLibrary';
    if (!inCloud.items.length) return 'uploadThisDevice';
    return this.chosenFirstSignIn ?? 'askUser';
  }

  /** 이미 이어진 계정과 맞출 때: 서버를 따르되, 아직 못 올린 고침이 있으면 합침 (12/24) */
  private linkedWay(onThisDevice: Library | null, inCloud: Library | null, ledger: SyncLedger): 'useAccountLibrary' | 'uploadThisDevice' | 'followNewLibrary' | 'mergeUnsentChanges' {
    // 서버에 줄이 없음: 아직 올린 적이 없거나 서버에서 사고로 사라짐. 마지막 남은 사본일 수 있으니 지우지 않고 다시 올림
    if (!inCloud) return 'uploadThisDevice';
    if (!onThisDevice) return 'useAccountLibrary';
    if (!LibraryIdentity.isSame(onThisDevice, inCloud)) return 'followNewLibrary';
    return ledger.syncedFingerprint === LibraryMerger.fingerprintOf(onThisDevice) ? 'useAccountLibrary' : 'mergeUnsentChanges';
  }

  /** 다른 기기에서 고친 것이 들어왔으면 알림 */
  private tellWhatCameFromAccount(way: string, before: Library | null, after: Library): void {
    if (!before) return;
    if (way === 'followNewLibrary') return this.notify({ kind: 'libraryStartedOverElsewhere' });
    const idsBefore = new Set(before.items.map((item) => item.id));
    const idsAfter = new Set(after.items.map((item) => item.id));
    const itemsAdded = after.items.filter((item) => !idsBefore.has(item.id)).length;
    const itemsRemoved = before.items.filter((item) => !idsAfter.has(item.id)).length;
    if (itemsAdded || itemsRemoved) this.notify({ kind: 'receivedChangesFromOtherDevice', itemsAdded, itemsRemoved });
  }

  private async loadOrCreateLedger(): Promise<SyncLedger> {
    const saved = await this.parts.storage.loadSyncLedger();
    if (saved) return saved;
    const fresh: SyncLedger = { deviceId: this.parts.ids.nextId(), linkedAccountId: null, knownCloudRevision: 0, lastSyncedAt: null };
    await this.parts.storage.saveSyncLedger(fresh);
    return fresh;
  }

  private setStatus(status: SyncStatus): void {
    this.statusNow = status;
    for (const listener of this.statusListeners) listener(status);
  }

  private notify(notice: SyncNotice): void {
    for (const listener of this.noticeListeners) listener(notice);
  }
}
