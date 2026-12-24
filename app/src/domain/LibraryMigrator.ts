import { SCHEMA_VERSION, type Library } from './model';

/** 저장된 도서관을 읽을 수 없을 때 (모르는 버전이거나 모양이 다름) */
export class UnreadableLibraryError extends Error {
  constructor(readonly foundVersion: unknown) {
    super(`읽을 수 없는 도서관 버전: ${String(foundVersion)}`);
  }

  /** 더 새 코드가 쓴 도서관인가. 그렇다면 이 창이 오래된 것이라 새로고침하면 됨 */
  get isFromNewerApp(): boolean {
    return typeof this.foundVersion === 'number' && this.foundVersion > SCHEMA_VERSION;
  }
}

/**
 * 옛 모양의 도서관을 지금 모양(SCHEMA_VERSION)으로 옮깁니다.
 * IndexedDB에서 읽을 때 · 서버에서 받을 때 · 백업 파일을 불러올 때 모두 이 클래스를 거칩니다.
 *
 * 새 버전을 만들 때: SCHEMA_VERSION을 올리고, upgradeFromV{n} 함수를 하나 더해
 * migrate()의 사다리에 한 칸 끼워 넣습니다. 옛 함수는 지우지 않습니다 (오래된 백업 파일을 위해).
 */
export class LibraryMigrator {
  static migrate(raw: unknown): Library {
    if (!raw || typeof raw !== 'object') throw new UnreadableLibraryError(undefined);
    let library = raw as Record<string, any>;
    const version = library.schemaVersion;
    if (version === 1) library = LibraryMigrator.upgradeFromV1(library);
    else if (version !== 2 && version !== SCHEMA_VERSION) throw new UnreadableLibraryError(version);
    if (library.schemaVersion === 2) library = LibraryMigrator.upgradeFromV2(library);
    return library as Library;
  }

  /**
   * v2 → v3 (2026-12-24)
   * 번호가 없던 도서관에는 처음 연 날로 번호를 붙입니다. 같은 도서관을 여러 기기가 따로 옮겨도 같은 번호가 나옵니다.
   */
  private static upgradeFromV2(v2: Record<string, any>): Record<string, any> {
    return { ...v2, schemaVersion: 3, libraryId: v2.libraryId ?? `opened-${v2.createdAt}` };
  }

  /**
   * v1 → v2 (2026-12-22)
   * - 고친 시각이 없던 자료 · 서가에는 0을 넣습니다. "아주 오래전에 고침"으로 보게 되어,
   *   동기화 때 v2에서 새로 고친 사본이 언제나 이깁니다.
   * - 도장 id는 순서로 정합니다(v1-0, v1-1 …). 같은 v1 데이터를 두 기기가 옮겨도 같은 id가 나와 겹치지 않습니다.
   */
  private static upgradeFromV1(v1: Record<string, any>): Record<string, any> {
    const oldRec = v1.rec ?? {};
    return {
      schemaVersion: 2,
      libName: v1.libName,
      librarianName: v1.librarianName,
      createdAt: v1.createdAt,
      shelves: (v1.shelves ?? []).map((shelf: any) => ({ ...shelf, updatedAt: 0 })),
      items: (v1.items ?? []).map((item: any) => ({
        ...item,
        tasks: (item.tasks ?? []).map(({ t, ...rest }: any) => ({ text: t, ...rest })),
        updatedAt: 0,
      })),
      stamps: (v1.stamps ?? []).map((stamp: any, index: number) => ({ id: `v1-${index}`, ...stamp })),
      recommendations: {
        day: oldRec.day ?? null,
        picks: oldRec.picks ?? [],
        skippedToday: oldRec.skipToday ?? [],
        postponed: (oldRec.later ?? []).map((x: any) => ({ key: x.k, until: x.until })),
        skipCounts: oldRec.skips ?? {},
        updatedAt: 0,
      },
      removedItems: [],
      lastBackupAt: v1.lastBackupAt ?? null,
      telemetryConsent: v1.telemetryConsent ?? null,
      settingsUpdatedAt: 0,
    };
  }
}
