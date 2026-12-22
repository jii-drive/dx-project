import { CFG, KINDS, TEXT } from '../config';
import type { Analysis } from './classify';
import { SCHEMA_VERSION, type Day, type Item, type Library, type Shelf } from './schema';

export type IdGen = () => string;

export function emptyLibrary(today: Day, o: { libName?: string; librarianName?: string; kinds?: string[]; newId: IdGen }): Library {
  const kinds = (o.kinds ?? []).filter((k) => KINDS[k]).slice(0, CFG.maxShelves);
  return {
    schemaVersion: SCHEMA_VERSION,
    libName: o.libName?.trim() || TEXT.libDefault,
    librarianName: o.librarianName?.trim() || TEXT.librarianDefault,
    createdAt: today,
    shelves: kinds.map((k) => newShelf(k, today, o.newId)),
    items: [],
    stamps: [],
    rec: { day: null, picks: [], skipToday: [], later: [], skips: {} },
    lastBackupAt: null,
    telemetryConsent: null,
  };
}

export function newShelf(kind: string, today: Day, newId: IdGen): Shelf {
  const name = KINDS[kind]?.name ?? '새 서가';
  return { id: newId(), kind, name, stored: false, createdAt: today, wiki: '' };
}

export const book = (lib: Library, id: string) => lib.items.find((b) => b.id === id);
export const shelf = (lib: Library, id: string | null) => (id ? lib.shelves.find((s) => s.id === id) : undefined);
export const newBooks = (lib: Library) => lib.items.filter((b) => b.where === 'new');
export const shelvedIn = (lib: Library, shelfId: string) => lib.items.filter((b) => b.where === 'shelf' && b.shelfId === shelfId);

/** 같은 링크를 이미 맡겼는지 */
export function findDuplicate(lib: Library, src: string): Item | undefined {
  const norm = (u: string) => u.trim().replace(/^https?:\/\//, '').replace(/^www\./, '').replace(/\/$/, '');
  return lib.items.find((b) => b.src && norm(b.src) === norm(src));
}

/** 분석 결과를 새로운 도서에 꽂습니다 (불변: 새 Library를 돌려줌) */
export function addItem(lib: Library, a: Analysis, today: Day, newId: IdGen, ruleOnly: boolean): { lib: Library; item: Item } {
  const item: Item = {
    id: newId(),
    title: a.title,
    type: a.type,
    src: a.src,
    via: a.via,
    branch: a.branch,
    shelfId: a.shelfId,
    where: 'new',
    tasks: a.tasks.map((t) => ({ ...t })),
    summary: [...a.summary],
    note: '',
    addedAt: today,
    inWiki: false,
    unreadable: a.unreadable,
    ruleOnly,
  };
  return { lib: { ...lib, items: [...lib.items, item] }, item };
}

/** 방출: 아직 서가에 들이지 않은 자료를 지웁니다. 도장 · 단계는 그대로 */
export function releaseItem(lib: Library, id: string): Library {
  const pre = (k: string) => k === id || k.startsWith(id + ':');
  const { [id]: _drop, ...skips } = lib.rec.skips;
  return {
    ...lib,
    items: lib.items.filter((b) => b.id !== id),
    rec: {
      ...lib.rec,
      picks: lib.rec.picks.filter((k) => !pre(k)),
      skipToday: lib.rec.skipToday.filter((k) => !pre(k)),
      later: lib.rec.later.filter((x) => !pre(x.k)),
      skips,
    },
  };
}

/** 서가를 창고에 보관 / 다시 배치. 도장 · 단계는 그대로 */
export function setStored(lib: Library, shelfId: string, stored: boolean): Library {
  return { ...lib, shelves: lib.shelves.map((s) => (s.id === shelfId ? { ...s, stored } : s)) };
}

export function renameShelf(lib: Library, shelfId: string, name: string): Library {
  const n = name.trim();
  if (!n) return lib;
  return { ...lib, shelves: lib.shelves.map((s) => (s.id === shelfId ? { ...s, name: n } : s)) };
}
