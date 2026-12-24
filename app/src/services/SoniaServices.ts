import { IndexedDbLibraryStorage } from '../adapters/IndexedDbLibraryStorage';
import { BrowserAiKeyStore } from '../adapters/BrowserAiKeyStore';
import { OpenAiHelper } from '../adapters/OpenAiHelper';
import { MenuBarApp } from '../adapters/MenuBarApp';
import { createSupabaseConnection, MenuBarAccountGateway, SupabaseAccountGateway, SupabaseCloudLibraryStore, UnavailableAccountGateway } from '../adapters/SupabaseCloud';
import { RandomIdGenerator, SystemClock } from '../adapters/SystemClock';
import { SHELF_KINDS, SONIA_SETTINGS, type SoniaSettings } from '../config';
import { BackupService } from '../domain/BackupService';
import { DailyRecommender } from '../domain/DailyRecommender';
import { GrowthKeeper } from '../domain/GrowthKeeper';
import { ItemClassifier } from '../domain/ItemClassifier';
import { HintWordLearner } from '../domain/HintWordLearner';
import { ShelfSuggester } from '../domain/ShelfSuggester';
import { ShelfRooms } from '../domain/ShelfRooms';
import { LibraryEditor } from '../domain/LibraryEditor';
import { LibraryFactory } from '../domain/LibraryFactory';
import { LibraryNews } from '../domain/LibraryNews';
import { LibraryMerger } from '../domain/LibraryMerger';
import { MarkdownExporter } from '../domain/MarkdownExporter';
import type { Clock, IdGenerator } from '../domain/model';
import type { AccountGateway } from '../ports/AccountGateway';
import type { AiHelper } from '../ports/AiHelper';
import { MemoryAiKeyStore, type AiKeyStore } from '../ports/AiKeyStore';
import type { CloudLibraryStore } from '../ports/CloudLibraryStore';
import type { LibraryStorage } from '../ports/LibraryStorage';
import type { OtherWindows } from '../ports/OtherWindows';
import type { PageReader } from '../ports/PageReader';
import { BrowserOtherWindows } from '../adapters/BrowserOtherWindows';
import { RelayPageReader } from '../adapters/RelayPageReader';
import { BranchHabits } from '../domain/BranchHabits';
import { HandOffService } from './HandOffService';
import { LibraryKeeper } from './LibraryKeeper';
import { LibrarySync, type PageVisibility, type Timers } from './LibrarySync';

/** 바꿔 끼울 수 있는 부품들. 시험에서는 가짜를 넣습니다 */
export interface SoniaParts {
  clock: Clock;
  ids: IdGenerator;
  storage: LibraryStorage;
  /** 같은 저장소를 쓰는 다른 창 (작은 창 /mini). 없으면 창 하나로 봄 */
  otherWindows?: OtherWindows;
  aiHelper: AiHelper;
  /** OpenAI 키를 두는 곳 (이 브라우저에만). 시험에서는 생략 → 메모리 */
  aiKeys?: AiKeyStore;
  /** 링크 페이지 읽기 (없으면 읽지 않음: 시험) */
  pageReader?: PageReader;
  cloud: CloudLibraryStore | null;
  account: AccountGateway;
  timers: Timers;
  pageVisibility?: PageVisibility;
  settings?: SoniaSettings;
}

/**
 * 조립하는 곳 (Composition root): 어떤 구현을 쓸지는 여기 한 군데에서만 정합니다.
 * 화면은 이 객체 하나를 받아 필요한 서비스를 꺼내 씁니다.
 */
export class SoniaServices {
  readonly settings: SoniaSettings;
  readonly clock: Clock;
  readonly classifier: ItemClassifier;
  readonly factory: LibraryFactory;
  readonly editor: LibraryEditor;
  readonly shelfRooms: ShelfRooms;
  readonly growth: GrowthKeeper;
  readonly recommender: DailyRecommender;
  /** 도서관 소식 (일주일 요약, 12/23) */
  readonly news: LibraryNews;
  /** 새 서가 제안 (12/24) */
  readonly suggester: ShelfSuggester;
  /** 사서가 낱말 배우기 (12/24) */
  readonly learner: HintWordLearner;
  readonly exporter: MarkdownExporter;
  readonly backup: BackupService;
  readonly merger: LibraryMerger;
  readonly handOff: HandOffService;
  readonly keeper: LibraryKeeper;
  readonly sync: LibrarySync;
  /** AI 도움 (키가 없으면 isEnabled false) */
  readonly ai: AiHelper;
  readonly aiKeys: AiKeyStore;

  constructor(parts: SoniaParts) {
    this.settings = parts.settings ?? SONIA_SETTINGS;
    this.clock = parts.clock;
    this.classifier = new ItemClassifier();
    this.factory = new LibraryFactory(parts.clock, parts.ids, this.settings);
    this.editor = new LibraryEditor(parts.clock, parts.ids);
    this.shelfRooms = new ShelfRooms(this.factory, this.settings);
    this.growth = new GrowthKeeper(parts.clock, parts.ids, this.editor, this.settings);
    this.recommender = new DailyRecommender(parts.clock, this.settings);
    this.news = new LibraryNews(parts.clock, this.growth, this.settings);
    this.suggester = new ShelfSuggester(parts.clock, this.classifier, this.shelfRooms, this.growth, this.news, this.editor, this.settings);
    this.learner = new HintWordLearner(SHELF_KINDS);
    this.exporter = new MarkdownExporter();
    this.backup = new BackupService(parts.clock, this.exporter, this.settings);
    this.merger = new LibraryMerger();
    this.ai = parts.aiHelper;
    this.aiKeys = parts.aiKeys ?? new MemoryAiKeyStore();
    this.handOff = new HandOffService(this.classifier, this.editor, this.recommender, parts.aiHelper, parts.pageReader, new BranchHabits(this.settings.branchChoicesBeforeNotAsking), parts.clock);
    this.keeper = new LibraryKeeper(parts.storage, this.merger, parts.otherWindows);
    this.sync = new LibrarySync({
      keeper: this.keeper,
      storage: parts.storage,
      cloud: parts.cloud,
      account: parts.account,
      merger: this.merger,
      clock: parts.clock,
      ids: parts.ids,
      timers: parts.timers,
      pageVisibility: parts.pageVisibility,
      createLibraryAwaitingSetup: () => this.factory.createLibraryAwaitingSetup(),
      settings: this.settings,
    });
  }

  /** 브라우저에서 쓸 진짜 부품으로 조립 (main.tsx에서 한 번) */
  static forBrowser(): SoniaServices {
    const aiKeys = new BrowserAiKeyStore();
    const supabase = createSupabaseConnection(import.meta.env.VITE_SUPABASE_URL, import.meta.env.VITE_SUPABASE_ANON_KEY);
    const menuBarApp = MenuBarApp.find();
    return new SoniaServices({
      clock: new SystemClock(),
      ids: new RandomIdGenerator(),
      storage: new IndexedDbLibraryStorage(),
      otherWindows: BrowserOtherWindows.create(),
      // 키는 이 브라우저에만 (도서관 · 내보내기 · 서버에 넣지 않음). 키가 없으면 OpenAiHelper.isEnabled가 false라 규칙으로 동작
      aiHelper: new OpenAiHelper(aiKeys, SONIA_SETTINGS),
      // 링크 페이지 읽기: 소냐 사이트의 중계(/api/page/read)가 대신 읽음. AI 도움이 켜져 있을 때만 씀 (HandOffService)
      pageReader: new RelayPageReader(),
      aiKeys,
      cloud: supabase ? new SupabaseCloudLibraryStore(supabase) : null,
      account:
        !supabase ? new UnavailableAccountGateway()
        : menuBarApp ? new MenuBarAccountGateway(supabase, menuBarApp)
        : new SupabaseAccountGateway(supabase, location.origin + location.pathname),
      timers: {
        schedule: (callback, delayMs) => {
          const handle = setTimeout(callback, delayMs);
          return () => clearTimeout(handle);
        },
      },
      pageVisibility: {
        isVisible: () => document.visibilityState === 'visible',
        onBecameVisible: (listener) => {
          const whenVisible = () => document.visibilityState === 'visible' && listener();
          document.addEventListener('visibilitychange', whenVisible);
          return () => document.removeEventListener('visibilitychange', whenVisible);
        },
      },
    });
  }
}
