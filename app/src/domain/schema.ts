/**
 * 저장 데이터의 모양. 바뀔 때마다 SCHEMA_VERSION을 올리고 migrate에 옮기는 단계를 더합니다.
 * 날짜는 모두 사용자 기준 날짜 문자열 'YYYY-MM-DD' (Day) 또는 ISO 시각 (iso)으로 둡니다.
 */
export const SCHEMA_VERSION = 1;

export type Day = string; // 'YYYY-MM-DD'
export type Branch = 'todo' | 'know';
export type ItemType = 'link' | 'memo';
export type StampKind = 'big' | 'small' | 'done' | 'absorb';

export interface Shelf {
  id: string;
  kind: string;
  name: string;
  stored: boolean;
  createdAt: Day;
  /** 서가 위키 (_위키.md) */
  wiki: string;
}

export interface Task {
  t: string;
  when?: string;
  done: boolean;
  doneAt?: Day;
}

export interface Item {
  id: string;
  title: string;
  type: ItemType;
  src?: string;
  via?: string;
  branch: Branch;
  /** 꽂을 곳. null = 서가 미정 */
  shelfId: string | null;
  /** new = 새로운 도서, shelf = 서가에 꽂힘 */
  where: 'new' | 'shelf';
  tasks: Task[];
  summary: string[];
  note: string;
  addedAt: Day;
  shelvedAt?: Day;
  inWiki: boolean;
  /** 제목을 읽지 못한 링크 */
  unreadable?: boolean;
  /** 규칙으로만 정했는지 (AI를 쓰지 않음) */
  ruleOnly?: boolean;
}

export interface Stamp {
  shelfId: string;
  kind: StampKind;
  itemId: string;
  at: Day;
}

/** 오늘 추천 상태. 키는 지식이면 itemId, 할 일이면 'itemId:taskIndex' */
export interface RecState {
  day: Day | null;
  picks: string[];
  skipToday: string[];
  later: { k: string; until: Day }[];
  skips: Record<string, number>;
}

export interface Library {
  schemaVersion: number;
  libName: string;
  librarianName: string;
  createdAt: Day;
  shelves: Shelf[];
  items: Item[];
  stamps: Stamp[];
  rec: RecState;
  lastBackupAt: Day | null;
  telemetryConsent: boolean | null;
}

export class SchemaError extends Error {
  constructor(public found: unknown) {
    super(`unknown schemaVersion: ${String(found)}`);
  }
}

/** 옛 버전 데이터를 지금 모양으로 옮깁니다. 모르는 모양이면 SchemaError. */
export function migrate(raw: unknown): Library {
  if (!raw || typeof raw !== 'object') throw new SchemaError(undefined);
  const v = (raw as { schemaVersion?: unknown }).schemaVersion;
  if (v === SCHEMA_VERSION) return raw as Library;
  // 다음 버전이 생기면 여기에: if (v === 1) raw = v1to2(raw) …
  throw new SchemaError(v);
}
