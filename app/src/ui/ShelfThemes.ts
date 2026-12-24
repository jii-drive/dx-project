import type { FloorPattern, ThemeScene } from '../domain/model';
import type { Rect } from './MapLayout';
import { SceneryPainter } from './Scenery';
import { TOPIC_THEMES } from './TopicThemes';

/**
 * 서가 테마 (V2, 12/23 기획자 결정). 서가 종류마다 방의 모습이 다릅니다.
 *
 *   커리어 = 오피스 · 공부 = 독서실 · 자기관리 = GYM · 여행 = 여행사 · 재무 = 은행 · 취미·문화 = 갤러리
 *
 * 테마는 "벽 · 바닥 색"과 "LV이 오를 때마다 하나씩 놓이는 소품 목록"으로 이루어집니다.
 * - 바닥 소품(floorProps)은 LV마다 하나씩 늘어 놓입니다 (LV.1 = 2개). 목록을 다 쓰면 앞의 기본 소품(책상 등)이 더 놓여
 *   "사람이 많아지는 사무실"처럼 자랍니다. 방에 자리가 없으면 거기서 멈춥니다 (방은 평수가 커질 때 넓어짐).
 * - 벽 소품(wallProps)은 LV 2마다 하나씩 걸립니다.
 * - 어느 테마든 왼쪽 벽에 책장 하나는 늘 둡니다. 서가에 꽂힌 책 수가 보여야 "자료가 내 것이 됐다"가 남아서.
 *
 * 그림은 이 파일 안에서 직접 칠하는 픽셀 그림입니다 (외부 그림 파일을 쓰지 않음).
 * 새 테마를 더하려면 ShelfTheme 하나를 만들어 SHELF_THEMES에 넣으면 됩니다. 서가 종류 이름이면 그 종류의 기본 테마가 되고,
 * 다른 이름이면(주방 · 온실 …, TopicThemes) 서가 설정에서 고르는 테마가 됩니다 (ThemeOfShelf).
 */

export type Fill = (x: number, y: number, w: number, h: number, color: string) => void;

/** 소품 하나: 이름 · 크기 · 그리는 법 (x, y는 왼쪽 위) */
export interface Prop {
  /** LEVEL UP 창에 "새 소품: 화이트보드"처럼 보여 줄 이름 (12/23) */
  name: string;
  w: number;
  h: number;
  draw: (F: Fill, x: number, y: number) => void;
}

export interface ShelfTheme {
  /** 화면에 보일 테마 이름 */
  label: string;
  wall: string;
  /** 벽 아래 걸레받이 · 띠 */
  wallTrim: string;
  floorA: string;
  floorB: string;
  /** 바닥 무늬: 마루(planks) · 타일(tiles) · 카펫(carpet) */
  floorPattern: FloorPattern;
  /** 있으면 벽 자리에 풍경과 날씨를 그림 (AI와 만든 테마) */
  scene?: ThemeScene;
  wallProps: Prop[];
  floorProps: Prop[];
}

const O = '#231a12';
const prop = (name: string, w: number, h: number, draw: Prop['draw']): Prop => ({ name, w, h, draw });

// ── 여러 테마가 함께 쓰는 소품 ────────────────────────────────

const plantPot = prop('화분', 9, 14, (F, x, y) => {
  F(x + 2, y + 9, 6, 5, '#a8613d');
  F(x + 2, y + 9, 6, 1, '#c27a50');
  F(x, y + 3, 9, 6, '#3f8a42');
  F(x + 2, y, 5, 4, '#5fb35a');
  F(x + 4, y + 4, 1, 5, '#2d6a32');
});
const wallClock = prop('벽시계', 10, 10, (F, x, y) => {
  F(x, y, 10, 10, O);
  F(x + 1, y + 1, 8, 8, '#f6f1e6');
  F(x + 4, y + 2, 1, 4, O);
  F(x + 4, y + 5, 3, 1, '#9b2e1b');
});
const globe = prop('지구본', 10, 15, (F, x, y) => {
  F(x + 1, y, 8, 8, '#2f6fa0');
  F(x + 2, y + 1, 3, 3, '#5fa35a');
  F(x + 5, y + 4, 3, 2, '#5fa35a');
  F(x, y + 3, 1, 3, '#b8862f');
  F(x + 4, y + 8, 2, 4, '#5e3a1e');
  F(x + 2, y + 12, 6, 3, '#5e3a1e');
});

// ── 커리어 = 오피스 ──────────────────────────────────────────

const officeDesk = prop('사무 책상', 28, 22, (F, x, y) => {
  // 모니터
  F(x + 8, y, 12, 9, '#3a3f4a');
  F(x + 9, y + 1, 10, 7, '#9fc7e8');
  F(x + 10, y + 2, 6, 1, '#e8f4fb');
  F(x + 13, y + 9, 2, 2, '#3a3f4a');
  // 책상
  F(x, y + 11, 28, 5, '#4a5060');
  F(x, y + 11, 28, 1, '#6a7284');
  F(x + 1, y + 16, 2, 4, '#3a3f4a');
  F(x + 25, y + 16, 2, 4, '#3a3f4a');
  F(x + 3, y + 12, 6, 2, '#e8e4dc'); // 키보드
  F(x + 21, y + 12, 3, 2, '#f1dfd2'); // 컵
  // 의자 (빨간 사무 의자)
  F(x + 10, y + 17, 8, 3, '#8a1f2c');
  F(x + 13, y + 20, 2, 2, '#3a3f4a');
});
const filingCabinet = prop('서류장', 12, 22, (F, x, y) => {
  F(x, y, 12, 22, '#3a3f4a');
  for (let d = 0; d < 3; d++) {
    F(x + 1, y + 1 + d * 7, 10, 6, '#5c6474');
    F(x + 4, y + 3 + d * 7, 4, 1, '#c9ccd2');
  }
  F(x + 1, y - 3, 8, 3, '#f6f1e6'); // 서류 더미
});
const printer = prop('프린터', 18, 16, (F, x, y) => {
  F(x + 1, y + 6, 16, 10, '#3a3f4a');
  F(x, y + 3, 18, 6, '#c9ccd2');
  F(x + 3, y, 12, 4, '#f6f1e6');
  F(x + 13, y + 5, 2, 1, '#5fb35a');
  F(x + 2, y + 10, 14, 1, '#5c6474');
});
const vendingMachine = prop('자판기', 16, 28, (F, x, y) => {
  F(x, y, 16, 28, '#7a1f2c');
  F(x + 1, y + 1, 14, 26, '#9b2e3c');
  F(x + 2, y + 3, 9, 16, '#3a4a5a');
  for (let r = 0; r < 3; r++) for (let c = 0; c < 2; c++) F(x + 3 + c * 4, y + 4 + r * 5, 3, 3, ['#f4c542', '#5fb35a', '#e8f4fb'][(r + c) % 3]);
  F(x + 12, y + 6, 2, 6, '#c9ccd2');
  F(x + 2, y + 21, 9, 3, O);
});
const waterCooler = prop('정수기', 9, 20, (F, x, y) => {
  F(x + 1, y, 7, 7, '#9fd3f0');
  F(x + 2, y + 1, 2, 4, '#e8f4fb');
  F(x, y + 7, 9, 13, '#e8e4dc');
  F(x + 3, y + 10, 3, 2, '#3b6e8f');
});
const corkBoard = prop('게시판', 16, 11, (F, x, y) => {
  F(x, y, 16, 11, '#5e3a1e');
  F(x + 1, y + 1, 14, 9, '#c9a06a');
  F(x + 2, y + 2, 4, 3, '#f6f1e6');
  F(x + 8, y + 3, 5, 4, '#f4c542');
  F(x + 3, y + 6, 4, 3, '#9fc7e8');
  F(x + 3, y + 2, 1, 1, '#9b2e1b');
});
const chartPoster = prop('차트 포스터', 12, 12, (F, x, y) => {
  F(x, y, 12, 12, '#f6f1e6');
  F(x, y, 12, 1, O);
  F(x + 2, y + 7, 2, 4, '#3b6e8f');
  F(x + 5, y + 4, 2, 7, '#9b2e1b');
  F(x + 8, y + 2, 2, 9, '#2d694d');
});

// ── 공부 = 독서실 ────────────────────────────────────────────

const studentDesk = prop('공부 책상', 16, 18, (F, x, y) => {
  F(x, y, 16, 5, '#c98a4f');
  F(x, y, 16, 1, '#e0a766');
  F(x, y + 5, 16, 2, '#8a5a3b');
  F(x + 1, y + 7, 2, 4, '#5e3a1e');
  F(x + 13, y + 7, 2, 4, '#5e3a1e');
  F(x + 3, y + 1, 5, 3, '#f6f1e6'); // 펼친 공책
  F(x + 5, y + 1, 1, 3, '#c9ccd2');
  // 의자
  F(x + 4, y + 11, 8, 2, '#a8703f');
  F(x + 4, y + 13, 8, 3, '#8a5a3b');
  F(x + 5, y + 16, 1, 2, '#5e3a1e');
  F(x + 10, y + 16, 1, 2, '#5e3a1e');
});
const podium = prop('교탁', 20, 16, (F, x, y) => {
  F(x, y, 20, 4, '#e0a766');
  F(x + 2, y + 4, 16, 12, '#b07a4f');
  F(x + 4, y + 6, 12, 1, '#8a5a3b');
  F(x + 8, y - 3, 5, 3, '#9b2e1b'); // 책
});
const lockers = prop('사물함', 18, 24, (F, x, y) => {
  F(x, y, 18, 24, '#5e6a5a');
  for (let i = 0; i < 3; i++) {
    F(x + 1 + i * 6, y + 1, 5, 22, '#7d8c78');
    F(x + 2 + i * 6, y + 3, 3, 1, O);
    F(x + 4 + i * 6, y + 12, 1, 2, '#c9ccd2');
  }
});
const bookStack = prop('책 더미', 12, 10, (F, x, y) => {
  ['#2f6fa0', '#9b2e1b', '#d49b35', '#2d694d'].forEach((c, i) => {
    F(x + (i % 2), y + 7 - i * 2, 11, 2, c);
    F(x + (i % 2), y + 7 - i * 2, 11, 1, '#f6f1e6');
  });
});
const chalkboard = prop('칠판', 34, 13, (F, x, y) => {
  F(x, y, 34, 13, '#6b4a2e');
  F(x + 1, y + 1, 32, 10, '#2f5a3a');
  F(x + 4, y + 3, 10, 1, '#e8f0e0');
  F(x + 4, y + 6, 14, 1, '#e8f0e0');
  F(x + 22, y + 4, 6, 4, '#e8f0e0');
  F(x + 23, y + 5, 4, 2, '#2f5a3a');
  F(x + 8, y + 11, 4, 1, '#f4c542');
});
const curtainWindow = prop('커튼 창', 16, 14, (F, x, y) => {
  F(x, y, 16, 14, '#e8d9bf');
  F(x + 2, y + 1, 12, 12, '#bfe0f2');
  F(x + 2, y + 9, 12, 4, '#d6ecf6');
  F(x + 8, y + 1, 1, 12, '#e8d9bf');
  F(x, y, 3, 14, '#d9732f');
  F(x + 13, y, 3, 14, '#d9732f');
});
const timetable = prop('시간표', 9, 12, (F, x, y) => {
  F(x, y, 9, 12, '#f6f1e6');
  F(x, y, 9, 2, '#9b2e1b');
  for (let r = 0; r < 4; r++) F(x + 1, y + 3 + r * 2, 7, 1, '#c9a06a');
});

// ── 자기관리 = GYM ───────────────────────────────────────────

const yogaMat = prop('요가 매트', 24, 12, (F, x, y) => {
  F(x, y, 24, 12, '#c88a1f');
  F(x + 1, y + 1, 22, 10, '#f0b43c');
  F(x + 1, y + 1, 22, 1, '#f6cf72');
});
const dumbbellRack = prop('덤벨 거치대', 24, 16, (F, x, y) => {
  F(x, y + 4, 24, 3, '#3a3f4a');
  F(x, y + 11, 24, 3, '#3a3f4a');
  F(x + 1, y + 7, 2, 9, '#2a2e36');
  F(x + 21, y + 7, 2, 9, '#2a2e36');
  for (let i = 0; i < 4; i++) {
    F(x + 2 + i * 5, y + 1, 2, 3, '#1e2128');
    F(x + 4 + i * 5, y + 2, 1, 1, '#8a8f99');
    F(x + 2 + i * 5, y + 8, 3, 3, '#1e2128');
  }
});
const benchPress = prop('벤치 프레스', 20, 18, (F, x, y) => {
  F(x + 2, y + 9, 14, 3, '#9b2e2e');
  F(x + 3, y + 12, 2, 4, '#3a3f4a');
  F(x + 13, y + 12, 2, 4, '#3a3f4a');
  F(x + 1, y, 2, 12, '#3a3f4a');
  F(x + 17, y, 2, 12, '#3a3f4a');
  F(x, y + 2, 20, 1, '#c9ccd2'); // 바벨
  F(x - 1, y, 3, 5, '#1e2128');
  F(x + 18, y, 3, 5, '#1e2128');
});
const powerRack = prop('파워 랙', 18, 26, (F, x, y) => {
  F(x, y, 2, 26, '#2a2e36');
  F(x + 16, y, 2, 26, '#2a2e36');
  F(x, y, 18, 2, '#2a2e36');
  F(x + 2, y + 8, 14, 1, '#c9ccd2');
  F(x + 3, y + 22, 12, 4, '#3a3f4a');
  F(x + 7, y + 10, 4, 10, '#1e2128'); // 케이블 추
});
const treadmill = prop('러닝머신', 26, 18, (F, x, y) => {
  F(x, y + 10, 26, 6, '#2a2e36');
  F(x + 2, y + 11, 20, 3, '#4a505a');
  F(x + 21, y, 3, 12, '#3a3f4a');
  F(x + 18, y, 8, 4, '#3a3f4a');
  F(x + 19, y + 1, 5, 2, '#5fd3c8');
});
const kettlebells = prop('케틀벨', 14, 8, (F, x, y) => {
  F(x, y + 2, 5, 6, '#1e2128');
  F(x + 1, y, 3, 2, '#1e2128');
  F(x + 8, y + 3, 6, 5, '#9b2e2e');
  F(x + 9, y + 1, 4, 2, '#9b2e2e');
});
const gymMirror = prop('운동 거울', 20, 13, (F, x, y) => {
  F(x, y, 20, 13, '#8a8f99');
  F(x + 1, y + 1, 18, 11, '#cfe6ee');
  F(x + 3, y + 2, 2, 8, '#eef8fb');
});
const gymPoster = prop('운동 포스터', 10, 13, (F, x, y) => {
  F(x, y, 10, 13, '#f4c542');
  F(x + 1, y + 1, 8, 11, '#9b2e2e');
  F(x + 2, y + 4, 6, 2, '#f6f1e6');
  F(x + 4, y + 7, 2, 4, '#f6f1e6');
});
const scoreBoard = prop('기록판', 12, 12, (F, x, y) => {
  F(x, y, 12, 12, '#d49b35');
  for (let r = 0; r < 3; r++) for (let c = 0; c < 3; c++) F(x + 1 + c * 4, y + 1 + r * 4, 3, 3, '#3a2416');
});

// ── 여행 = 여행사 ────────────────────────────────────────────

const travelCounter = prop('여행 상담 창구', 30, 18, (F, x, y) => {
  F(x + 10, y, 10, 7, '#3a3f4a');
  F(x + 11, y + 1, 8, 5, '#9fd3c8');
  F(x, y + 7, 30, 11, '#e9a04a');
  F(x, y + 7, 30, 2, '#f6cf72');
  F(x + 3, y + 11, 24, 1, '#c27a2f');
  F(x + 3, y + 14, 4, 2, '#5fb3a3');
});
const suitcase = prop('여행 가방', 11, 16, (F, x, y) => {
  F(x + 4, y, 3, 3, O);
  F(x, y + 3, 11, 12, '#e07b2f');
  F(x + 1, y + 4, 9, 1, '#f6cf72');
  F(x + 5, y + 3, 1, 12, '#b8561f');
  F(x + 1, y + 15, 2, 1, O);
  F(x + 8, y + 15, 2, 1, O);
});
const backpack = prop('배낭', 12, 14, (F, x, y) => {
  F(x + 2, y, 8, 3, '#3f9a8a');
  F(x, y + 3, 12, 11, '#e07b2f');
  F(x + 3, y + 7, 6, 5, '#7aa63a');
  F(x + 5, y + 8, 2, 1, '#f6cf72');
});
const camperVan = prop('캠핑카', 26, 16, (F, x, y) => {
  F(x + 4, y, 16, 3, '#3f9a8a');
  F(x, y + 3, 26, 9, '#f6f1e6');
  F(x, y + 8, 26, 4, '#e07b2f');
  F(x + 2, y + 4, 5, 3, '#7fc7d6');
  F(x + 9, y + 4, 4, 3, '#7fc7d6');
  F(x + 15, y + 4, 4, 3, '#7fc7d6');
  F(x + 3, y + 12, 5, 4, O);
  F(x + 18, y + 12, 5, 4, O);
});
const surfboard = prop('서핑보드', 14, 24, (F, x, y) => {
  F(x + 6, y, 6, 24, '#f6f1e6');
  F(x + 8, y + 2, 2, 20, '#e07b2f');
  F(x, y + 15, 8, 8, '#f0b43c');
  F(x + 2, y + 15, 3, 8, '#3f9a8a');
});
const lifeRing = prop('구명 튜브', 12, 12, (F, x, y) => {
  F(x, y + 3, 12, 6, '#e07b2f');
  F(x + 3, y, 6, 12, '#e07b2f');
  F(x + 1, y + 1, 10, 10, '#e07b2f');
  F(x + 1, y + 5, 3, 2, '#f6f1e6');
  F(x + 8, y + 5, 3, 2, '#f6f1e6');
  F(x + 5, y + 1, 2, 3, '#f6f1e6');
  F(x + 5, y + 8, 2, 3, '#f6f1e6');
  F(x + 4, y + 4, 4, 4, '#c9a873');
});
const worldMap = prop('세계 지도', 30, 14, (F, x, y) => {
  F(x, y, 30, 14, '#c9a873');
  F(x + 1, y + 1, 28, 12, '#7fc7d6');
  F(x + 3, y + 3, 6, 4, '#7aa63a');
  F(x + 6, y + 7, 3, 4, '#7aa63a');
  F(x + 12, y + 2, 5, 3, '#7aa63a');
  F(x + 13, y + 5, 4, 5, '#7aa63a');
  F(x + 19, y + 3, 8, 4, '#7aa63a');
  F(x + 24, y + 8, 3, 2, '#7aa63a');
  F(x + 15, y + 6, 1, 1, '#9b2e1b');
});
const planePoster = prop('비행기 포스터', 12, 12, (F, x, y) => {
  F(x, y, 12, 12, '#f6f1e6');
  F(x + 1, y + 1, 10, 10, '#bfe0f2');
  F(x + 2, y + 6, 8, 2, '#f6f1e6');
  F(x + 5, y + 3, 2, 7, '#f6f1e6');
  F(x + 9, y + 5, 1, 2, '#e07b2f');
});
const postcards = prop('엽서', 14, 10, (F, x, y) => {
  F(x, y, 6, 5, '#f6cf72');
  F(x + 7, y + 1, 6, 5, '#7fc7d6');
  F(x + 3, y + 5, 6, 5, '#f6f1e6');
  F(x + 4, y + 6, 3, 2, '#e07b2f');
});

// ── 재무 = 은행 ──────────────────────────────────────────────

const tellerCounter = prop('은행 창구', 30, 18, (F, x, y) => {
  F(x, y, 30, 8, 'rgba(191,226,240,.55)');
  F(x, y, 30, 1, '#c9ccd2');
  F(x + 14, y, 1, 8, '#c9ccd2');
  F(x, y + 8, 30, 10, '#5e3a1e');
  F(x, y + 8, 30, 2, '#d49b35');
  F(x + 3, y + 12, 24, 1, '#3a2416');
  F(x + 6, y + 5, 4, 3, '#5fb35a'); // 지폐
});
const vault = prop('금고', 20, 24, (F, x, y) => {
  F(x, y, 20, 24, '#5c6474');
  F(x + 1, y + 1, 18, 22, '#8a93a3');
  F(x + 6, y + 7, 8, 8, '#5c6474');
  F(x + 8, y + 9, 4, 4, '#d49b35');
  F(x + 15, y + 10, 2, 4, '#3a3f4a');
});
const coinPile = prop('동전 더미', 14, 10, (F, x, y) => {
  for (const [dx, dy, n] of [[0, 4, 3], [5, 1, 4], [10, 5, 2]] as const)
    for (let i = 0; i < n; i++) {
      F(x + dx, y + dy + 6 - i * 2, 5, 2, '#d49b35');
      F(x + dx, y + dy + 6 - i * 2, 5, 1, '#f4d36a');
    }
});
const moneyBag = prop('돈주머니', 11, 13, (F, x, y) => {
  F(x + 3, y, 5, 3, '#a8703f');
  F(x + 4, y + 3, 3, 1, '#5e3a1e');
  F(x, y + 4, 11, 9, '#c9935a');
  F(x + 1, y + 5, 9, 7, '#b07a4f');
  F(x + 5, y + 6, 1, 5, '#f4c542');
  F(x + 4, y + 7, 3, 1, '#f4c542');
  F(x + 4, y + 9, 3, 1, '#f4c542');
});
const treasureChest = prop('보물 상자', 18, 14, (F, x, y) => {
  F(x, y, 18, 5, '#8a5a3b');
  F(x + 1, y + 1, 16, 3, '#f4c542');
  F(x, y + 5, 18, 9, '#6e452c');
  F(x, y + 5, 18, 1, '#d49b35');
  F(x + 8, y + 7, 2, 3, '#d49b35');
});
const cashStack = prop('지폐 다발', 14, 8, (F, x, y) => {
  for (let i = 0; i < 3; i++) {
    F(x + (i % 2), y + 5 - i * 2, 13, 3, '#5fb35a');
    F(x + 5 + (i % 2), y + 5 - i * 2, 3, 3, '#3f8a42');
  }
});
const gemStand = prop('보석 진열대', 10, 16, (F, x, y) => {
  F(x + 3, y, 4, 4, '#4fa8e0');
  F(x + 4, y + 1, 2, 1, '#bfe6fa');
  F(x + 1, y + 5, 8, 2, '#d49b35');
  F(x + 3, y + 7, 4, 9, '#5c6474');
});
const growthBoard = prop('성장 그래프', 16, 12, (F, x, y) => {
  F(x, y, 16, 12, '#1e2620');
  F(x + 2, y + 9, 3, 1, '#5fb35a');
  F(x + 5, y + 7, 3, 1, '#5fb35a');
  F(x + 8, y + 5, 3, 1, '#5fb35a');
  F(x + 11, y + 2, 3, 1, '#5fb35a');
});
const bankSign = prop('은행 간판', 14, 10, (F, x, y) => {
  F(x, y, 14, 10, '#d49b35');
  F(x + 1, y + 1, 12, 8, '#3a2416');
  F(x + 6, y + 2, 2, 6, '#f4c542');
  F(x + 4, y + 3, 6, 1, '#f4c542');
  F(x + 4, y + 6, 6, 1, '#f4c542');
});

// ── 취미 · 문화 = 갤러리 ─────────────────────────────────────

const statue = prop('조각상', 10, 26, (F, x, y) => {
  F(x + 3, y, 4, 4, '#ecebe6');
  F(x + 2, y + 4, 6, 8, '#e2e0d8');
  F(x + 3, y + 12, 2, 4, '#d6d3ca');
  F(x + 6, y + 12, 1, 4, '#d6d3ca');
  F(x, y + 16, 10, 10, '#f2f0ea');
  F(x, y + 16, 10, 1, '#c9c6bd');
});
const bust = prop('흉상', 10, 20, (F, x, y) => {
  F(x + 3, y, 4, 5, '#ecebe6');
  F(x + 1, y + 5, 8, 4, '#e2e0d8');
  F(x + 1, y + 10, 8, 10, '#5e3a1e');
  F(x + 1, y + 10, 8, 1, '#8a5a3b');
});
const galleryBench = prop('관람 의자', 22, 9, (F, x, y) => {
  F(x, y, 22, 4, '#8a5a3b');
  F(x, y, 22, 1, '#b07a4f');
  F(x + 1, y + 4, 2, 5, '#3a2416');
  F(x + 19, y + 4, 2, 5, '#3a2416');
});
const easel = prop('이젤', 14, 22, (F, x, y) => {
  F(x + 1, y + 6, 2, 16, '#8a5a3b');
  F(x + 11, y + 6, 2, 16, '#8a5a3b');
  F(x + 6, y, 2, 22, '#8a5a3b');
  F(x + 1, y + 3, 12, 10, '#f6f1e6');
  F(x + 3, y + 6, 4, 4, '#e07b2f');
  F(x + 7, y + 8, 4, 3, '#3b6e8f');
});
const displayTable = prop('전시대', 22, 12, (F, x, y) => {
  F(x, y + 4, 22, 8, '#5e3a1e');
  F(x, y + 4, 22, 1, '#8a5a3b');
  F(x + 3, y, 4, 4, '#c97b9b');
  F(x + 13, y + 1, 6, 3, '#e8d9bf');
});
const goldFrame = (wide: boolean, sky: string, land: string) =>
  prop('그림 액자', wide ? 18 : 12, 14, (F, x, y) => {
    const w = wide ? 18 : 12;
    F(x, y, w, 14, '#c9962f');
    F(x + 1, y + 1, w - 2, 12, '#e0b84f');
    F(x + 2, y + 2, w - 4, 10, sky);
    F(x + 2, y + 8, w - 4, 4, land);
    F(x + w - 6, y + 4, 2, 2, '#f4d36a');
  });

// ── 테마 목록 ────────────────────────────────────────────────

export const SHELF_THEMES: Record<string, ShelfTheme> = {
  work: {
    label: '오피스',
    wall: '#cfcac0',
    wallTrim: '#8a8f99',
    floorA: '#6a7f9a',
    floorB: '#62778f',
    floorPattern: 'carpet',
    wallProps: [corkBoard, chartPoster, wallClock, corkBoard],
    floorProps: [officeDesk, filingCabinet, plantPot, printer, officeDesk, vendingMachine, waterCooler, filingCabinet],
  },
  study: {
    label: '독서실',
    wall: '#e8d9bf',
    wallTrim: '#a8703f',
    floorA: '#b07a4f',
    floorB: '#a36f47',
    floorPattern: 'planks',
    wallProps: [chalkboard, curtainWindow, wallClock, timetable],
    floorProps: [studentDesk, studentDesk, bookStack, podium, studentDesk, lockers, globe, studentDesk],
  },
  fit: {
    label: 'GYM',
    wall: '#e2d8c8',
    wallTrim: '#b5473f',
    floorA: '#3f8f8f',
    floorB: '#3a8585',
    floorPattern: 'tiles',
    wallProps: [gymMirror, gymPoster, scoreBoard, gymMirror],
    floorProps: [yogaMat, dumbbellRack, benchPress, plantPot, kettlebells, powerRack, treadmill, yogaMat],
  },
  trip: {
    label: '여행사',
    wall: '#f1e6d0',
    wallTrim: '#e07b2f',
    floorA: '#c9a873',
    floorB: '#bf9e69',
    floorPattern: 'planks',
    wallProps: [worldMap, planePoster, postcards, planePoster],
    floorProps: [travelCounter, suitcase, backpack, globe, camperVan, surfboard, lifeRing, plantPot],
  },
  money: {
    label: '은행',
    wall: '#4a5a4c',
    wallTrim: '#d49b35',
    floorA: '#cdbfa6',
    floorB: '#c2b398',
    floorPattern: 'tiles',
    wallProps: [bankSign, growthBoard, wallClock, growthBoard],
    floorProps: [tellerCounter, moneyBag, coinPile, vault, cashStack, treasureChest, gemStand, plantPot],
  },
  culture: {
    label: '갤러리',
    wall: '#f0ebe0',
    wallTrim: '#c9962f',
    floorA: '#6b4a33',
    floorB: '#5f4129',
    floorPattern: 'planks',
    wallProps: [goldFrame(true, '#7fa8c8', '#6b8f5e'), goldFrame(false, '#c97b5b', '#8a5a3b'), goldFrame(true, '#e8c98a', '#7aa63a'), goldFrame(false, '#5a6a8a', '#3a4a5a')],
    floorProps: [galleryBench, statue, plantPot, easel, bust, displayTable, statue, plantPot],
  },
  // 주제 테마 넷 (12/24): 서가 종류에 붙지 않고 서가마다 고름
  ...TOPIC_THEMES,
};

/** 방에 실제로 놓인 소품 하나 (어느 줄의 몇 번째인지와 지도 위 자리) */
export interface PlacedProp {
  where: 'wall' | 'floor';
  /** 그 줄(벽 · 바닥)에서 몇 번째 소품인지. LV이 오르면 번호가 하나씩 늘어남 */
  index: number;
  prop: Prop;
  rect: Rect;
}

/** LV이 오를 때 새로 생기는 소품 (방이 좁아 아직 못 놓였을 수도 있음) */
export interface AddedProp {
  where: 'wall' | 'floor';
  index: number;
  prop: Prop;
}

/** 테마 방 꾸미기: 벽 · 바닥 · 벽 소품 · 바닥 소품을 그 방 크기에 맞춰 놓습니다 */
export class ThemedRoomPainter {
  /** onPlaced: 소품을 놓을 때마다 알려 줌 (LEVEL UP 연출이 새 소품 자리를 찾으려고) */
  constructor(
    private readonly F: Fill,
    private readonly onPlaced: (placed: PlacedProp) => void = () => {},
  ) {}

  /** 벽에 놓는 소품 수: LV 2마다 하나 (LV.1 = 1개) */
  static wallPropCount(level: number): number {
    return Math.min(Math.ceil(level / 2), 12);
  }

  /** 바닥에 놓는 소품 수: LV마다 하나 (LV.1 = 2개) */
  static floorPropCount(level: number): number {
    return Math.min(level + 1, 40);
  }

  /**
   * fromLevel → toLevel로 오를 때 새로 생기는 소품들 (그리는 규칙과 같은 순서라, 그림과 이름이 늘 맞음).
   * 바닥 소품은 LV마다, 벽 소품은 LV 2마다 하나씩 늘어납니다.
   */
  static propsAddedBetween(theme: ShelfTheme, fromLevel: number, toLevel: number): AddedProp[] {
    const added: AddedProp[] = [];
    for (let i = ThemedRoomPainter.floorPropCount(fromLevel); i < ThemedRoomPainter.floorPropCount(toLevel); i++)
      added.push({ where: 'floor', index: i, prop: theme.floorProps[i % theme.floorProps.length] });
    if (theme.wallProps.length)
      for (let i = ThemedRoomPainter.wallPropCount(fromLevel); i < ThemedRoomPainter.wallPropCount(toLevel); i++)
      added.push({ where: 'wall', index: i, prop: theme.wallProps[i % theme.wallProps.length] });
    return added;
  }

  /**
   * 소품 크기 배율. 지도 전체가 한 배율(지도 1칸 = 그림 1픽셀, MapLayout.gridFor)로 그려지므로 늘 1입니다.
   * (12/23: 방마다 배율이 달라 에셋 크기가 들쭉날쭉해 보였던 것을 바로잡음) 방이 넓어지면 소품이 커지는 대신 더 많이 놓입니다.
   */
  static scaleFor(_r: Rect): number {
    return 1;
  }

  /** 소품 하나를 배율에 맞춰 (x, y)에 그림 */
  private drawProp(item: Prop, x: number, y: number, scale: number) {
    if (scale === 1) return item.draw(this.F, x, y);
    item.draw((px, py, w, h, color) => this.F(x + (px - x) * scale, y + (py - y) * scale, w * scale, h * scale, color), x, y);
  }

  /** 벽(24) · 바닥 무늬 */
  paintShell(r: Rect, theme: ShelfTheme) {
    const F = this.F;
    const wallH = ThemedRoomPainter.wallHeight(theme) * ThemedRoomPainter.scaleFor(r);
    F(r.x - 3, r.y - 3, r.w + 6, r.h + 6, '#120c08');
    F(r.x, r.y + wallH, r.w, r.h - wallH, theme.floorA);
    if (theme.floorPattern === 'planks')
      for (let yy = r.y + wallH; yy < r.y + r.h; yy += 5) {
        F(r.x, yy, r.w, 1, theme.floorB);
        const off = ((yy - r.y) / 5) % 2 ? 12 : 0;
        for (let xx = r.x + off; xx < r.x + r.w; xx += 24) F(xx, yy, 1, Math.min(5, r.y + r.h - yy), theme.floorB);
      }
    else if (theme.floorPattern === 'tiles')
      for (let yy = r.y + wallH; yy < r.y + r.h; yy += 10)
        for (let xx = r.x + (((yy - r.y - wallH) / 10) % 2 ? 10 : 0); xx < r.x + r.w; xx += 20) F(xx, yy, Math.min(10, r.x + r.w - xx), Math.min(10, r.y + r.h - yy), theme.floorB);
    else if (theme.floorPattern !== 'carpet') this.paintGround(r, wallH, theme);
    else for (let yy = r.y + wallH + 2; yy < r.y + r.h; yy += 3) for (let xx = r.x + ((yy / 3) % 2 ? 1 : 0); xx < r.x + r.w; xx += 4) F(xx, yy, 1, 1, theme.floorB);
    if (theme.scene) {
      const scenery = new SceneryPainter(F);
      scenery.paintBackdrop(r, theme.wall, theme.scene.land, theme.scene.landColor, theme.scene.weather);
      scenery.paintWeather(r, theme.scene.weather);
      return;
    }
    F(r.x, r.y, r.w, wallH, theme.wall);
    F(r.x, r.y + wallH - 3, r.w, 3, theme.wallTrim);
    F(r.x, r.y + wallH, r.w, 1, '#00000055');
  }

  /** 풍경이 있는 방은 뒤쪽을 더 높게 씀 */
  static wallHeight(theme: ShelfTheme): number {
    return theme.scene ? SceneryPainter.height : 24;
  }

  /** 바깥 땅: 눈 · 풀 · 모래 · 물의 결을 어긋나게 찍음 */
  private paintGround(r: Rect, wallH: number, theme: ShelfTheme) {
    const [stepX, stepY, w, h] = { snow: [22, 9, 8, 1], grass: [11, 7, 1, 3], sand: [13, 6, 2, 1], water: [20, 6, 10, 1] }[theme.floorPattern as 'snow' | 'grass' | 'sand' | 'water'];
    for (let yy = r.y + wallH + 3, line = 0; yy + h < r.y + r.h; yy += stepY, line++)
      for (let xx = r.x + 2 + ((line * 7) % stepX); xx + w < r.x + r.w; xx += stepX) this.F(xx, yy, w, h, theme.floorB);
  }

  /** 벽 소품: LV 2마다 하나 (LV.1 = 1개), 책장 오른쪽부터 */
  paintWall(r: Rect, theme: ShelfTheme, level: number, startX: number) {
    const count = theme.wallProps.length ? ThemedRoomPainter.wallPropCount(level) : 0;
    const scale = ThemedRoomPainter.scaleFor(r);
    let x = startX;
    for (let i = 0; i < count; i++) {
      const item = theme.wallProps[i % theme.wallProps.length];
      if (x + item.w * scale > r.x + r.w - 6) break;
      const y = r.y + Math.max(2, 20 - item.h) * scale;
      this.drawProp(item, x, y, scale);
      this.onPlaced({ where: 'wall', index: i, prop: item, rect: { x, y, w: item.w * scale, h: item.h * scale } });
      x += (item.w + 8) * scale;
    }
  }

  /**
   * 바닥 소품: LV마다 하나 (LV.1 = 2개). 줄을 지어 놓고, 각 줄은 가운데 맞춤.
   * bottomReserve: 이름표 자리라 비워 두는 아래쪽 높이
   */
  paintFloor(r: Rect, theme: ShelfTheme, level: number, bottomReserve = 22) {
    const want = ThemedRoomPainter.floorPropCount(level);
    const scale = ThemedRoomPainter.scaleFor(r);
    const gapX = 12 * scale;
    const gapY = 10 * scale;
    const floorTop = r.y + (ThemedRoomPainter.wallHeight(theme) + 8) * scale;
    const left = r.x + 26 * scale;
    const right = r.x + r.w - 8;
    const bottom = r.y + r.h - bottomReserve;
    const rows: { items: { prop: Prop; index: number }[]; width: number; height: number }[] = [];
    let row = { items: [] as { prop: Prop; index: number }[], width: 0, height: 0 };
    let y = floorTop;
    for (let i = 0; i < want; i++) {
      const item = theme.floorProps[i % theme.floorProps.length];
      if (item.w * scale > right - left) continue; // 좁은 방에 안 들어가는 큰 소품은 방이 넓어지면 놓임
      const gap = row.items.length ? gapX : 0;
      if (row.width + gap + item.w * scale > right - left) {
        rows.push(row);
        y += row.height + gapY;
        row = { items: [], width: 0, height: 0 };
      }
      if (y + item.h * scale > bottom) break;
      row.width += gap + item.w * scale;
      row.height = Math.max(row.height, item.h * scale);
      row.items.push({ prop: item, index: i });
    }
    if (row.items.length) rows.push(row);
    // 줄들을 방 바닥 세로 가운데쯤에 둠 (작은 방에서 위로 몰리지 않게)
    const used = rows.reduce((sum, r2) => sum + r2.height, 0) + Math.max(0, rows.length - 1) * gapY;
    let top = floorTop + Math.max(0, Math.floor((bottom - floorTop - used) / 3));
    for (const line of rows) {
      let x = left + Math.floor((right - left - line.width) / 2);
      for (const { prop: item, index } of line.items) {
        const y = top + (line.height - item.h * scale);
        this.drawProp(item, x, y, scale);
        this.onPlaced({ where: 'floor', index, prop: item, rect: { x, y, w: item.w * scale, h: item.h * scale } });
        x += item.w * scale + gapX;
      }
      top += line.height + gapY;
    }
  }
}
