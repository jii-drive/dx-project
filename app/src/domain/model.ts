/**
 * ─────────────────────────────────────────────────────────────
 * 도서관 데이터 모양 (저장 스키마 v2)
 * ─────────────────────────────────────────────────────────────
 * 이 모양 그대로 IndexedDB · 서버(Supabase) · 내보내기 파일(.sonia/library.json)에 저장됩니다.
 * 모양을 바꾸면 SCHEMA_VERSION을 올리고 LibraryMigrator에 옮기는 함수를 더해야 합니다 (CLAUDE.md 원칙 4).
 *
 * v2에서 바뀐 것 (2026-12-22, 기기 사이 동기화 때문에):
 * - 자료 · 서가 · 오늘 추천 · 도서관 설정에 "마지막으로 고친 시각"(updatedAt, 밀리초)을 둡니다.
 *   두 기기에서 따로 고쳤을 때 더 나중에 고친 쪽을 남기기 위해서입니다.
 * - 방출한 자료를 removedItems에 기록합니다. 다른 기기에 남은 사본이 되살아나지 않게 하려고요.
 * - 도장마다 id를 둡니다. 두 기기의 도장을 겹치지 않게 모두 합치려고요.
 * - 읽기 쉽게 이름을 고쳤습니다: 할 일 글 t → text, 미룬 추천 k → key.
 */

export const SCHEMA_VERSION = 2;

/** 사용자 기준 날짜 'YYYY-MM-DD' (도장 · 맡긴 날 · 추천하는 날처럼 "하루" 단위) */
export type Day = string;
/** 1970-01-01부터의 밀리초 (동기화에서 "누가 더 나중에 고쳤나"를 비교할 때) */
export type Timestamp = number;

/** 자료의 갈래: 할 일(체크해서 해냄) · 지식(습득해서 서가에 들임) */
export type Branch = 'todo' | 'know';
export type ItemType = 'link' | 'memo';
/** 사서가 링크를 어디까지 읽었나: 본문 · 설명 · 제목 · 주소만 */
export type ReadFrom = 'text' | 'description' | 'title' | 'link-only';

/**
 * 도장 종류
 * - big: 링크 · 자료에서 나온 할 일을 해냄
 * - small: 메모로 쓴 할 일을 해냄
 * - done: 자료의 할 일을 모두 해냄
 * - absorb: 지식을 습득함
 */
export type StampKind = 'big' | 'small' | 'done' | 'absorb';

export interface Shelf {
  id: string;
  /** SHELF_KINDS의 키 (study · work …). 규칙 분류 낱말과 지도 색을 고를 때 씀 */
  kind: string;
  name: string;
  /** 창고에 보관했는가. 지도에는 빈 자리로 보이고, 도장 · 단계 · 책은 그대로 */
  stored: boolean;
  createdAt: Day;
  /** 서가 위키 (소냐 폴더의 _위키.md 내용) */
  wiki: string;
  /**
   * 이 서가만의 짐작 낱말. 있으면 종류의 낱말 대신 씁니다.
   * 다음 단계 "서가 성격 개인화"(12/23 기획자 결정, docs/grip T10)를 위한 자리로, 아직 화면에서 고치지는 않습니다.
   */
  hintWords?: string[];
  updatedAt: Timestamp;
}

export interface Task {
  text: string;
  /** "언제 할까요?" — 고르지 않아도 됨 */
  when?: string;
  /** 고른 때를 날짜로 바꾼 것: 이날부터 오늘 추천 맨 앞에 올림 (WhenToDo, 없으면 적어 두기만) */
  dueOn?: Day;
  done: boolean;
  doneAt?: Day;
}

export interface Item {
  id: string;
  title: string;
  type: ItemType;
  /** 링크 주소 (링크로 맡긴 자료만) */
  src?: string;
  /** 링크의 사이트 이름 (예: instagram.com) */
  via?: string;
  branch: Branch;
  /** 꽂을 곳 서가. null = 서가 미정 */
  shelfId: string | null;
  /** new = 새로운 도서에 있음, shelf = 서가에 꽂힘 */
  where: 'new' | 'shelf';
  tasks: Task[];
  /** 사서 요약 (AI 도움을 켰을 때) */
  summary: string[];
  /** 내 메모 */
  note: string;
  addedAt: Day;
  shelvedAt?: Day;
  /** 서가 위키에 기록했는가 */
  inWiki: boolean;
  /** 제목을 읽지 못한 링크 (로그인해야 보이는 게시물 등) */
  unreadable?: boolean;
  /** AI 없이 규칙으로만 분석했는가 */
  ruleOnly?: boolean;
  /**
   * 링크 읽기 (12/23 더함, src/ai/link-reading-skill.md). 모두 고르지 않아도 되는 칸이라 v2 자료도 그대로 맞고, 스키마 버전은 올리지 않습니다.
   * - linkKind: 사서가 본 링크의 종류 (레시피 · 맛집·카페·여행지 …). 사용자가 고른 갈래를 종류별로 세어 다음엔 묻지 않으려고
   * - branchCheck: 'ask' = 사서가 할 일인지 지식인지 확신이 없어 사용자에게 물어볼 자료("확인 필요"), 'user' = 사용자가 갈래를 골랐음
   * - readFrom: 사서가 어디까지 읽고 판단했나 (본문 · 설명 · 제목 · 주소만)
   */
  linkKind?: string;
  branchCheck?: 'ask' | 'user';
  readFrom?: ReadFrom;
  /**
   * 꽂힌 책 한 권을 창고에 치워 둔 날 (12/23 V2 더함, 기획자 결정). 비어 있으면 서가에 꽂혀 있음.
   * 서가째 보관(Shelf.stored)과 따로, 덜 볼 책 한 권만 치울 때 씁니다. 지우지 않고 소냐 폴더의 창고/ 에 두며
   * 도장 · LV은 그대로입니다. 고르지 않아도 되는 칸이라 스키마 버전은 올리지 않습니다.
   */
  storedAt?: Day;
  updatedAt: Timestamp;
}

export interface Stamp {
  id: string;
  shelfId: string;
  kind: StampKind;
  itemId: string;
  at: Day;
}

/**
 * 오늘 추천의 상태.
 * 추천 하나를 가리키는 key는 지식이면 자료 id, 할 일이면 '자료 id:할 일 번호'입니다.
 */
export interface RecommendationState {
  /** 마지막으로 추천을 고른 날 */
  day: Day | null;
  /** 지금 보여 주는 오늘 추천 */
  picks: string[];
  /** 오늘 "다른 거"로 넘긴 것 (내일부터 다시 후보) */
  skippedToday: string[];
  /** "나중에"로 미룬 것과 다시 추천할 날 */
  postponed: { key: string; until: Day }[];
  /** 자료별로 넘긴 횟수 */
  skipCounts: Record<string, number>;
  updatedAt: Timestamp;
}

/** 방출한 자료의 기록 (동기화 때 다른 기기에서도 지우려고) */
export interface RemovedItem {
  id: string;
  removedAt: Timestamp;
}

export interface Library {
  schemaVersion: number;
  libName: string;
  librarianName: string;
  createdAt: Day;
  shelves: Shelf[];
  items: Item[];
  stamps: Stamp[];
  recommendations: RecommendationState;
  removedItems: RemovedItem[];
  lastBackupAt: Day | null;
  /** 사용 지표 동의: null = 아직 묻지 않음 */
  telemetryConsent: boolean | null;
  /** 도서관 이름 · 사서 이름 · 지표 동의 · 아래 설정을 마지막으로 고친 시각 */
  settingsUpdatedAt: Timestamp;
  /** 연출 줄이기 (12/23): 켜면 LEVEL UP 때 지도 연출 없이 창만 띄움. 없으면 꺼짐 */
  calmerEffects?: boolean;
  /** 도서관 소식이 오는 요일 (0 = 일요일 ~ 6 = 토요일, 12/23). 없으면 도서관을 처음 연 날의 요일 */
  newsWeekday?: number;
  /** 마지막으로 읽은 도서관 소식의 주 (그 주가 시작한 날). 같은 주에는 사서가 다시 알리지 않음 */
  newsReadForWeekOf?: Day;
}

/** 지금 시각 · 오늘 날짜를 알려 주는 것. 시험에서는 고정된 시계를 넣습니다 */
export interface Clock {
  today(): Day;
  now(): Timestamp;
}

/** 새 id를 만들어 주는 것. 시험에서는 id1, id2 … 를 차례로 줍니다 */
export interface IdGenerator {
  nextId(): string;
}
