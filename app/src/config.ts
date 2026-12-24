/**
 * ─────────────────────────────────────────────────────────────
 * 소냐 설정 · 화면 문구 (CLAUDE.md 코드 원칙 5: 조정할 값은 설정으로)
 * ─────────────────────────────────────────────────────────────
 * - 사용성 테스트 결과에 따라 바꿀 숫자는 모두 SONIA_SETTINGS에 둡니다.
 *   단계 · LV · 불 꺼짐 · 넘김 · 미루기 · 백업 알림 숫자는 근거 없는 임시값입니다.
 *   12/28 테스트(10 문서 3절 "게임 숫자 맞추기")로 맞춥니다 (12/23 기획자 결정, docs/grip T9).
 * - 도서관 비유 이름(서가 · 새로운 도서 …)은 조사 출처가 없는 임시 이름이라,
 *   SCREEN_TEXT만 바꾸면 화면 전체 문구가 바뀌도록 합니다.
 * - 도메인 클래스는 생성자에서 설정을 받습니다. 시험에서는 다른 값을 넣어 볼 수 있습니다.
 */
export const SONIA_SETTINGS = {
  /** 하루에 사서가 골라 주는 "오늘 추천" 개수 */
  recommendationsPerDay: 3,
  /** "나중에"를 누르면 며칠 동안 다시 추천하지 않을지 */
  daysToPostpone: 3,
  /** 같은 자료를 몇 번 넘기면 "아직 볼 거예요?"라고 물을지 */
  skipsBeforeAsking: 3,
  /** 처음 시작할 때 고를 수 있는 서가 수. 나머지는 지도의 빈 방에서 들입니다 */
  maxShelvesAtStart: 3,
  /** 처음 지도의 서가 방 수 (12/23 기획자 결정, 6칸). 다 차면 사서가 새 서가를 제안할 때 아래 최대 수까지 늘어납니다 (ShelfRooms) */
  shelfRoomsOnMap: 6,
  /** 방을 가장 많이 늘렸을 때의 수 (12/24 기획자 결정). 한 줄에 4칸이 넘으면 작은 화면에서 이름표와 소품이 들어가지 않아서 */
  maxShelfRoomsOnMap: 8,
  /** 서가 미정 책이 같은 주제로 몇 권 모이면 새 서가를 제안할지 (12/24, 07 R26의 nn). "만들지 않을래요" 뒤에는 새 책이 이만큼 더 모이면 다시 물음 */
  booksBeforeSuggestingShelf: 3,
  /** 새 서가 제안에 "나중에"라고 하면 며칠 뒤에 다시 물을지 (12/24) */
  daysToPostponeShelfSuggestion: 7,
  /**
   * 서가 LV (V2, 12/23 기획자 결정): 도장 이만큼마다 LV이 하나씩 오르고 끝이 없습니다.
   * 가구 · 소품은 LV마다 하나씩 늘고, 방 크기(평수)는 아래 shelfLevelsForSize 구간에서만 커집니다.
   * 옛 단계(도장 0 · 3 · 6 · 10)보다 늦게 오르지 않게 3으로 둡니다 (이미 자란 서가가 작아 보이지 않게).
   */
  stampsPerShelfLevel: 3,
  /** 서가 평수가 커지는 LV: 1평(LV.1~) · 2평(LV.5~) · 3평(LV.10~) · 4평(LV.20~). 임시값, 12/28 테스트로 맞춤 */
  shelfLevelsForSize: [1, 5, 10, 20],
  /**
   * 평수별 방의 무게 (1평부터). 지도는 크기가 늘 같고, 서가들이 이 무게만큼 서가 영역을 나눠 씁니다 (MapLayout).
   * 4평이 1평의 3배 넓이: 너무 벌리면 낮은 서가가 이름표도 못 담을 만큼 좁아져서.
   */
  shelfRoomWeightBySize: [1, 1.6, 2.3, 3],
  /** 도서관 LV이 오르는 전체 도장 수 */
  stampsForLibraryLevel: [0, 5, 10, 15, 25, 40],
  /** 도서관 소식에 "오래 남은 새로운 도서"로 몇 권 보여 줄지, 며칠 지나면 오래 남은 것으로 볼지 (12/23) */
  newsLongWaitingCount: 2,
  newsLongWaitingDays: 7,
  /** 이 날 수만큼 해낸 일 · 맡긴 자료가 없으면 "불 꺼진 서가" */
  daysUntilLightsOff: 7, // 12/23 V2 기획자 결정: 1주일 쓰지 않으면 불을 꺼 두고, 누르면 창고 보관을 제안
  /** 마지막 내보내기 뒤 며칠이 지나면 백업 알림을 띄울지 */
  backupReminderDays: 7,
  /** 한 번도 내보내지 않았을 때, 자료가 몇 권이 되면 알림을 띄울지 */
  itemsBeforeFirstBackupReminder: 3,
  /** 로그인했을 때, 마지막 고침 뒤 몇 밀리초를 기다렸다가 서버에 올릴지 (연달아 고칠 때 한 번만 올리려고) */
  cloudUploadDelayMs: 2000,
  /** 로그인했을 때, 화면을 보고 있는 동안 몇 밀리초마다 서버의 새 내용을 확인할지 (탭이 가려져 있으면 확인하지 않음. 서버에 닿지 않을 때 다시 시도하는 간격으로도 씀) */
  cloudCheckIntervalMs: 60000,
  aiModel: 'gpt-4o-mini',
  aiTimeoutMs: 15000,
  /** 링크 읽기: 같은 종류(예: 맛집)를 사용자가 같은 갈래로 몇 번 고르면 그 뒤로는 묻지 않을지 (12/23, link-reading-skill.md 3절) */
  branchChoicesBeforeNotAsking: 2,
  /** 링크 읽기: 중계가 페이지를 읽는 데 기다리는 밀리초 (넘으면 주소만으로 판단) */
  pageReadTimeoutMs: 6000,
  /** 링크 읽기: 페이지를 받는 최대 크기(바이트). 본문이 뒤쪽에 있는 큰 페이지(레시피 · 유튜브)까지 (12/24, 400KB에서 늘림) */
  pageReadMaxBytes: 1536 * 1024,
  /** 링크 읽기: 사서(AI)에게 줄 본문의 최대 글자 수. 늘리면 더 꼼꼼해지고 비용 · 시간이 늘어남 (12/24, 3,000자에서 늘림) */
  pageTextMaxChars: 12000,
};

export type SoniaSettings = typeof SONIA_SETTINGS;

export const SCREEN_TEXT = {
  defaultLibraryName: '소냐 도서관',
  defaultLibrarianName: '소냐',
  /** 서가 평수 이름 (1평부터). 도서관 비유 이름은 임시라 여기 한곳에서 바꿈 */
  shelfSizeNames: ['작은 책꽂이', '책장 방', '열람 코너', '큰 서재'],
  branchNames: { todo: '할 일', know: '지식' },
  emptyLibraryTitle: '아직 맡긴 자료가 없어요',
  emptyLibraryBody: '저장만 해 두고 잊은 링크가 있다면 첫 책으로 맡겨 보세요. 오늘 해 볼 만한 걸 골라 드릴게요.',
  handOffButton: '＋ 맡기기',
  newBooks: '새로운 도서',
  /** 폴더 이름: 화면에서는 "{도서관 이름} 폴더"로 보여 줌 (12/23). 도서관 이름이 없을 때만 이 이름 */
  soniaFolder: '소냐 폴더',
  todayPicks: '오늘의 추천',
  unassignedShelf: '서가 미정',
  notChrome: 'PC 크롬에서 열어 주세요. 링크 끌어 놓기와 폴더 저장이 크롬에서 동작해요.',
} as const;

/** 서가 종류 하나: 화면 이름 · 처음 고를 때 이름 · 지도 그림 색 · 규칙 분류에 쓰는 낱말 */
export interface ShelfKind {
  name: string;
  pickLabel: string;
  color: string;
  wallColor: string;
  rugColor: string;
  /** 제목이나 메모에 이 낱말이 있으면 이 서가로 짐작합니다 (AI 없이). 서가마다 고쳐 쓸 수 있음(Shelf.hintWords) */
  hintWords: string[];
  /** 더 이상 새로 고르게 하지 않는 종류. 이미 있는 서가는 그대로 그립니다 */
  retired?: boolean;
}

/**
 * 서가 종류 (12/23 기획자 결정, docs/grip T10).
 * 나누는 축은 "그 자료가 내 삶의 어느 쪽을 위한 것인가"이고, 경계 규칙은 아래와 같습니다.
 * - 커리어: 일에 바로 쓰는 것 (지원 · 업무) / 공부: 배우는 과정 자체 (시험 · 강의 · 진도)
 * - 자기관리: 몸 · 외모 · 마음의 계획 · 루틴 / 여행: 밖에 나가서 하는 것 (장소가 있음 — 맛집 · 카페 포함)
 * - 재무: 돈의 흐름 / 취미 · 문화: 즐기려고 보는 것 (장소가 있으면 여행, 배우려고 읽으면 공부)
 * 키(study · work …)는 저장된 값이라 바꾸지 않고 이름만 바꿉니다 (work는 커리어, fit은 자기관리, money는 재무).
 * 서가의 성격(이름 · 한 줄 소개 · 낱말 · 테마)은 서가마다 사용자가 바꿀 수 있습니다 (12/24, 서가 설정).
 * custom은 사서가 제안한 주제나 이름으로 들인 서가입니다. 이름 · 낱말 · 테마를 서가가 직접 지닙니다.
 */
export const SHELF_KINDS: Record<string, ShelfKind> = {
  work: { name: '커리어 서가', pickLabel: '커리어 · 일', color: '#2d694d', wallColor: '#4f5f4a', rugColor: '#2d694d', hintWords: ['퇴사', '이직', '이력서', '포트폴리오', '면접', '회사', '업무', '경력', '커리어', '연봉', '퇴직', '취업', '채용'] },
  study: { name: '공부 서가', pickLabel: '공부 · 자격증', color: '#c9822b', wallColor: '#7a5236', rugColor: '#a5642a', hintWords: ['토익', '영어', '단어', '공부', '시험', '강의', '자격증', '인강', '기출', 'lc', 'rc'] },
  fit: { name: '자기관리 서가', pickLabel: '자기관리 · 운동 · 미용', color: '#3b6e8f', wallColor: '#4a5a6a', rugColor: '#3b6e8f', hintWords: ['운동', '헬스', '러닝', '스트레칭', '요가', '필라테스', '홈트', '자세', '다이어트', '식단', '미용', '피부', '스킨케어', '헤어', '수면', '명상'] },
  trip: { name: '여행 서가', pickLabel: '여행 · 맛집 · 카페', color: '#7a5aa0', wallColor: '#5a4a6a', rugColor: '#7a5aa0', hintWords: ['여행', '숙소', '항공', '맛집', '카페', '코스', '캠핑', '방문', '가볼만한', '나들이', 'trip', 'travel'] },
  money: { name: '재무 서가', pickLabel: '재무 · 돈 관리', color: '#6b8f5e', wallColor: '#55603f', rugColor: '#6b8f5e', hintWords: ['재테크', '저축', '가계부', '예산', '적금', '청약', '연말정산', '투자', '주식', 'etf', '절세', '돈'] },
  culture: { name: '취미 · 문화 서가', pickLabel: '취미 · 문화', color: '#b0567a', wallColor: '#6a4458', rugColor: '#8f4766', hintWords: ['영화', '드라마', '전시', '공연', '책 추천', '음악', '게임', '취미', '뜨개', '그림', '넷플릭스'] },
  // 12/23 뺌 (기획자 결정 T10): 새로 고르게 하지 않음. 예전에 만든 요리 서가는 그대로 보입니다
  cook: { name: '요리 서가', pickLabel: '요리 · 살림', color: '#9b2e1b', wallColor: '#6e4038', rugColor: '#8a3a2c', hintWords: ['요리', '레시피', '밀프렙', '장보기', '반찬', '찌개', '볶음', 'recipe', 'cook'], retired: true },
  custom: { name: '새 서가', pickLabel: '새 서가', color: '#4f8a8b', wallColor: '#4a5a5a', rugColor: '#4f8a8b', hintWords: [], retired: true },
};

/** 새로 고를 수 있는 서가 종류의 키 (뺀 종류 제외) */
export const SHELF_KINDS_TO_OFFER = Object.keys(SHELF_KINDS).filter((kind) => !SHELF_KINDS[kind].retired);

/** 사서가 새로 들이자고 제안할 수 있는 주제 하나 (12/24, ShelfSuggester) */
export interface ShelfTopic {
  key: string;
  name: string;
  /** 들일 서가의 종류. 종류가 없는 주제는 custom */
  kind: string;
  /** 방의 테마 (ui/ShelfThemes의 키) */
  theme: string;
  hintWords: string[];
  /** 서가 한 줄 소개 (AI가 묶은 주제에만) */
  intro?: string;
}

/**
 * AI 없이 서가 미정 책을 묶어 볼 주제. 앞에 있을수록 좁은 주제이고, 낱말 수가 비기면 앞의 것을 고릅니다.
 * 처음 고르는 서가 종류에는 없지만 자주 모이는 주제 넷을 더했습니다. 여기 있어도 책이 모이기 전에는 권하지 않습니다.
 */
export const SHELF_TOPICS: ShelfTopic[] = [
  { key: 'cook', name: '요리 서가', kind: 'cook', theme: 'kitchen', hintWords: [...SHELF_KINDS.cook.hintWords, '살림', '베이킹', '도시락'] },
  { key: 'garden', name: '식물 서가', kind: 'custom', theme: 'greenhouse', hintWords: ['식물', '화분', '가드닝', '텃밭', '다육', '분갈이', '몬스테라', '물주기'] },
  { key: 'craft', name: '만들기 서가', kind: 'custom', theme: 'workshop', hintWords: ['뜨개', '뜨개질', '자수', '목공', '공예', 'diy', '재봉', '미싱', '도자기', '코바늘'] },
  { key: 'lab', name: '기술 서가', kind: 'custom', theme: 'lab', hintWords: ['ai', '인공지능', '개발자', '코딩', '프로그래밍', '파이썬', '머신러닝', '챗gpt', 'chatgpt', 'python', 'github', '과학'] },
  ...SHELF_KINDS_TO_OFFER.map((kind) => ({ key: kind, name: SHELF_KINDS[kind].name, kind, theme: kind, hintWords: SHELF_KINDS[kind].hintWords })),
];

/** 제목 · 메모에 이 낱말이 있으면 "할 일" 갈래로 봅니다 */
export const TODO_HINT_WORDS = ['하기', '챙길', '체크리스트', '루틴', '따라하', '따라 하', '할 일'];

/**
 * "언제 할까요?" 보기 (12/23 기획자 결정, docs/grip T7). 고른 때가 되면 오늘 추천에 올립니다(WhenToDo).
 * 날짜로 바꾸는 규칙은 WhenToDo.dueDayFor에 있으므로, 보기를 바꾸면 그곳도 함께 고칩니다.
 */
export const WHEN_CHOICES = ['오늘 저녁', '내일', '이번 주말', '평일 아침', '마감 전'];
