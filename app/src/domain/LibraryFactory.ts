import { SCREEN_TEXT, SHELF_KINDS, SONIA_SETTINGS, type SoniaSettings } from '../config';
import { SCHEMA_VERSION, type Clock, type IdGenerator, type Library, type Shelf } from './model';

/** 처음 시작할 때 사용자가 고르는 것 */
export interface NewLibraryChoices {
  libName?: string;
  librarianName?: string;
  /** 고른 서가 종류 (SHELF_KINDS의 키) */
  shelfKinds?: string[];
}

/** 빈 도서관과 새 서가를 만듭니다 */
export class LibraryFactory {
  constructor(
    private readonly clock: Clock,
    private readonly ids: IdGenerator,
    private readonly settings: SoniaSettings = SONIA_SETTINGS,
  ) {}

  createEmptyLibrary(choices: NewLibraryChoices = {}): Library {
    const today = this.clock.today();
    const now = this.clock.now();
    const kinds = (choices.shelfKinds ?? []).filter((kind) => SHELF_KINDS[kind]).slice(0, this.settings.maxShelvesAtStart);
    return {
      schemaVersion: SCHEMA_VERSION,
      libraryId: this.ids.nextId(),
      libName: choices.libName?.trim() || SCREEN_TEXT.defaultLibraryName,
      librarianName: choices.librarianName?.trim() || SCREEN_TEXT.defaultLibrarianName,
      createdAt: today,
      shelves: kinds.map((kind) => this.createShelf(kind)),
      items: [],
      stamps: [],
      recommendations: { day: null, picks: [], skippedToday: [], postponed: [], skipCounts: {}, updatedAt: now },
      removedItems: [],
      lastBackupAt: null,
      telemetryConsent: null,
      settingsUpdatedAt: now,
    };
  }

  /** "처음부터 다시 시작"한 도서관: 새 번호만 있고 비어 있으며, 온보딩을 기다림 */
  createLibraryAwaitingSetup(): Library {
    return { ...this.createEmptyLibrary(), awaitingSetup: true };
  }

  createShelf(kind: string): Shelf {
    return {
      id: this.ids.nextId(),
      kind,
      name: SHELF_KINDS[kind]?.name ?? '새 서가',
      stored: false,
      createdAt: this.clock.today(),
      wiki: '',
      updatedAt: this.clock.now(),
    };
  }
}
