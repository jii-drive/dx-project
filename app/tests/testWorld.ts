import type { PageReader } from '../src/ports/PageReader';
import { NoAiHelper } from '../src/adapters/NoAiHelper';
import type { Clock, Day, IdGenerator, Item, Library } from '../src/domain/model';
import type { Account, AccountGateway } from '../src/ports/AccountGateway';
import type { AiHelper } from '../src/ports/AiHelper';
import type { CloudLibrarySnapshot, CloudLibraryStore, CloudSaveResult } from '../src/ports/CloudLibraryStore';
import type { OtherWindows } from '../src/ports/OtherWindows';
import type { LibraryStorage, SyncLedger } from '../src/ports/LibraryStorage';
import type { PageVisibility, Timers } from '../src/services/LibrarySync';
import { SoniaServices } from '../src/services/SoniaServices';

/**
 * 시험용 세계: 진짜 대신 손으로 움직이는 시계 · id · 저장소 · 서버 · 로그인 · 타이머를 끼운 소냐.
 * 도메인 클래스와 서비스는 진짜를 그대로 씁니다.
 */

/** 날짜를 마음대로 바꾸는 시계. now()는 부를 때마다 1ms씩 늘어 "나중에 고친 쪽"이 늘 구분됨 */
export class TestClock implements Clock {
  private millis = 1_000_000;
  constructor(public day: Day = '2026-12-22') {}
  today() {
    return this.day;
  }
  now() {
    return ++this.millis;
  }
}

export class SequentialIds implements IdGenerator {
  private count = 0;
  constructor(private readonly prefix = 'id') {}
  nextId() {
    return `${this.prefix}${++this.count}`;
  }
}

export class MemoryStorage implements LibraryStorage {
  library: Library | null = null;
  ledger: SyncLedger | null = null;
  failNextSave = false;
  async loadLibrary() {
    return this.library ? structuredClone(this.library) : null;
  }
  async saveLibrary(library: Library) {
    if (this.failNextSave) {
      this.failNextSave = false;
      throw new Error('저장 실패 (시험)');
    }
    this.library = structuredClone(library);
  }
  async clearLibrary() {
    this.library = null;
  }
  async loadSyncLedger() {
    return this.ledger ? { ...this.ledger } : null;
  }
  async saveSyncLedger(ledger: SyncLedger) {
    this.ledger = { ...ledger };
  }
  async clearSyncLedger() {
    this.ledger = null;
  }
}

/** 서버 흉내: 계정마다 한 줄, revision 비교 저장 (save_library와 같은 규칙) */
export class FakeCloud implements CloudLibraryStore {
  rows = new Map<string, { document: unknown; revision: number }>();
  saveCalls = 0;
  /** 다음 저장 직전에 다른 기기가 끼어드는 상황을 만들 때 */
  beforeNextSave: (() => void) | null = null;
  offline = false;
  constructor(private readonly account: FakeAccount) {}
  private me() {
    const id = this.account.signedIn?.id;
    if (!id) throw new Error('로그인이 필요해요');
    return id;
  }
  async fetchLibrary(): Promise<CloudLibrarySnapshot | null> {
    if (this.offline) throw new Error('인터넷 끊김');
    const row = this.rows.get(this.me());
    return row ? structuredClone(row) : null;
  }
  async saveIfUnchanged(expectedRevision: number, library: unknown): Promise<CloudSaveResult> {
    if (this.offline) throw new Error('인터넷 끊김');
    const hook = this.beforeNextSave;
    this.beforeNextSave = null;
    hook?.();
    this.saveCalls++;
    const row = this.rows.get(this.me());
    const currentRevision = row?.revision ?? 0;
    if (currentRevision !== expectedRevision) return { saved: false, current: row ? structuredClone(row) : null };
    this.rows.set(this.me(), { document: structuredClone(library), revision: currentRevision + 1 });
    return { saved: true, revision: currentRevision + 1 };
  }
  async deleteAccountAndCloudLibrary() {
    this.rows.delete(this.me());
  }
  documentOf(accountId: string): Library {
    return this.rows.get(accountId)!.document as Library;
  }
}

export class FakeAccount implements AccountGateway {
  readonly isAvailable = true;
  signedIn: Account | null = null;
  private listeners = new Set<(a: Account | null) => void>();
  async currentAccount() {
    return this.signedIn;
  }
  async signInWithGoogle() {}
  async signOut() {
    this.signedIn = null;
    this.listeners.forEach((l) => l(null));
  }
  signInAs(id: string) {
    this.signedIn = { id, email: `${id}@example.com` };
  }
  onAccountChange(listener: (a: Account | null) => void) {
    this.listeners.add(listener);
    return () => this.listeners.delete(listener);
  }
}

/** 손으로 돌리는 타이머: runAll()을 불러야 예약한 일이 돌아감 */
export class ManualTimers implements Timers {
  pending: (() => void)[] = [];
  schedule(callback: () => void) {
    this.pending.push(callback);
    return () => {
      this.pending = this.pending.filter((c) => c !== callback);
    };
  }
  runAll() {
    const due = this.pending;
    this.pending = [];
    due.forEach((c) => c());
  }
}

/** 같은 브라우저에 함께 열린 창들. windowNamed()마다 창 하나 (자기 알림은 자기가 듣지 않음) */
export class FakeWindows {
  private readonly listeners = new Map<string, () => void>();
  windowNamed(name: string): OtherWindows {
    return {
      tellStorageChanged: () => this.listeners.forEach((listener, other) => other !== name && listener()),
      onStorageChanged: (listener) => {
        this.listeners.set(name, listener);
        return () => this.listeners.delete(name);
      },
      oneWindowAtATime: (job) => job(),
    };
  }
}

/** 한 기기(브라우저) 하나. 같은 서버 · 계정을 나눠 쓰는 기기를 여럿 만들 수 있음 */
export class TestDevice {
  readonly clock: TestClock;
  readonly storage: MemoryStorage;
  readonly timers = new ManualTimers();
  readonly services: SoniaServices;

  constructor(
    options: { day?: Day; idPrefix?: string; aiHelper?: AiHelper; pageReader?: PageReader; cloud?: FakeCloud | null; account?: AccountGateway; pageVisibility?: PageVisibility; storage?: MemoryStorage; otherWindows?: OtherWindows } = {},
  ) {
    this.clock = new TestClock(options.day);
    this.storage = options.storage ?? new MemoryStorage();
    this.services = new SoniaServices({
      clock: this.clock,
      ids: new SequentialIds(options.idPrefix),
      storage: this.storage,
      otherWindows: options.otherWindows,
      aiHelper: options.aiHelper ?? new NoAiHelper(),
      pageReader: options.pageReader,
      cloud: options.cloud ?? null,
      account: options.account ?? new FakeAccount(),
      timers: this.timers,
      pageVisibility: options.pageVisibility,
    });
  }
}

/**
 * 시험에서 가장 많이 쓰는 모양: 공부 · 일 · 요리 서가가 있는 도서관 하나와, 자료를 넣는 지름길.
 * library는 직접 바꿔 끼울 수 있습니다 (불변 도서관이라 각 단계의 결과를 넣어 줌).
 */
export class TestLibrary {
  readonly device: TestDevice;
  library: Library;

  constructor(day: Day = '2026-12-22', device?: TestDevice) {
    this.device = device ?? new TestDevice({ day });
    this.library = this.services.factory.createEmptyLibrary({ shelfKinds: ['study', 'work', 'cook'] });
  }

  get services() {
    return this.device.services;
  }

  shelfIdOf(kind: string): string {
    return this.library.shelves.find((shelf) => shelf.kind === kind)!.id;
  }

  /** 할 일 메모를 맡김 (줄마다 할 일 하나) */
  addTodoMemo(text: string): Item {
    return this.add(this.services.classifier.analyzeMemo(text, this.library.shelves, { branch: 'todo' }));
  }

  /** 링크를 규칙으로 맡김 */
  addLink(url: string): Item {
    return this.add(this.services.classifier.analyzeLink(url, this.library.shelves));
  }

  private add(analysis: Parameters<SoniaServices['editor']['addAnalyzedItem']>[1]): Item {
    const result = this.services.editor.addAnalyzedItem(this.library, analysis, true);
    this.library = result.library;
    return result.item;
  }
}
