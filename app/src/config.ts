/**
 * 조정할 값과 화면 문구를 한곳에 둡니다 (CLAUDE.md 코드 원칙 5).
 * 도서관 비유 이름은 임시 이름이라 TEXT만 바꾸면 화면 전체가 바뀌게 합니다.
 */
export const CFG = {
  /** 하루 오늘 추천 개수 */
  recMax: 3,
  /** "나중에"로 미루는 날 수 */
  laterDays: 3,
  /** 같은 자료를 몇 번 넘기면 "아직 볼 거예요?"를 물을지 */
  skipAsk: 3,
  /** 처음 고를 수 있는 서가 수 (지도의 방 칸 수) */
  maxShelves: 3,
  /** 서가 단계 기준 도장 수: 작은 책꽂이 · 책장 · 이름표와 조명 · 열람 코너 */
  stageAt: [0, 3, 6, 10],
  /** 도서관 LV 기준 전체 도장 수 */
  libAt: [0, 5, 10, 15, 25, 40],
  /** 해낸 일 · 맡긴 자료가 이 날 수만큼 없으면 불 꺼진 서가 */
  dimAfterDays: 14,
  /** 백업 알림 간격 (날) */
  backupRemindDays: 7,
  aiModel: 'gpt-4o-mini',
  aiTimeoutMs: 15000,
};

export type Config = typeof CFG;

export const TEXT = {
  libDefault: '소냐 도서관',
  librarianDefault: '소냐',
  stages: ['작은 책꽂이', '책장', '이름표와 조명', '열람 코너'],
  branch: { todo: '할 일', know: '지식' },
  emptyLibraryTitle: '아직 맡긴 자료가 없어요',
  emptyLibraryBody: '저장만 해 두고 잊은 링크가 있다면 첫 책으로 맡겨 보세요. 오늘 해 볼 만한 걸 골라 드릴게요.',
  capture: '＋ 소냐에게 맡기기',
  newBooks: '새로운 도서',
  folder: '소냐 폴더',
  notChrome: 'PC 크롬에서 열어 주세요. 링크 끌어 놓기와 폴더 저장이 크롬에서 동작해요.',
} as const;

/** 서가 종류: 이름 · 그림 색 · 분류 낱말 (규칙 분류에 씀) */
export interface ShelfKind {
  name: string;
  pick: string;
  color: string;
  wall: string;
  rug: string;
  words: string[];
}

export const KINDS: Record<string, ShelfKind> = {
  study: { name: '공부 서가', pick: '공부 · 자격증', color: '#c9822b', wall: '#7a5236', rug: '#a5642a', words: ['토익', '영어', '단어', '공부', '시험', '강의', '자격증', 'lc', 'rc'] },
  work: { name: '일 서가', pick: '일 · 커리어', color: '#2d694d', wall: '#4f5f4a', rug: '#2d694d', words: ['퇴사', '이력서', '포트폴리오', '면접', '회사', '업무', '경력', '커리어', '연봉', '퇴직'] },
  cook: { name: '요리 서가', pick: '요리 · 살림', color: '#9b2e1b', wall: '#6e4038', rug: '#8a3a2c', words: ['요리', '레시피', '밀프렙', '장보기', '반찬', '식단', '찌개', '볶음', 'recipe', 'cook'] },
  fit: { name: '운동 서가', pick: '운동 · 건강', color: '#3b6e8f', wall: '#4a5a6a', rug: '#3b6e8f', words: ['운동', '헬스', '러닝', '스트레칭', '요가', '필라테스', '홈트', '자세', '다이어트'] },
  trip: { name: '여행 서가', pick: '여행 · 나들이', color: '#7a5aa0', wall: '#5a4a6a', rug: '#7a5aa0', words: ['여행', '숙소', '항공', '맛집', '코스', '캠핑', 'trip', 'travel'] },
  money: { name: '돈 관리 서가', pick: '돈 관리', color: '#6b8f5e', wall: '#55603f', rug: '#6b8f5e', words: ['재테크', '저축', '가계부', '예산', '적금', '청약', '연말정산', '돈'] },
};

/** 할 일 갈래로 볼 낱말 */
export const TODO_WORDS = ['하기', '챙길', '체크리스트', '루틴', '따라하', '따라 하', '할 일'];
