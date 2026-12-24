import type { Prop, ShelfTheme } from './ShelfThemes';

/**
 * 12/24에 더한 테마 넷: 주방 · 온실 · 공방 · 연구실 (기획자 결정).
 * 서가 종류에 붙지 않고, 사서의 새 서가 제안이나 서가 설정에서 고릅니다. 그리는 법은 ShelfThemes와 같습니다
 * (1칸 = 지도 1픽셀, 코드로 칠하는 그림, 외부 그림 없음).
 */
const O = '#231a12';
const prop = (name: string, w: number, h: number, draw: Prop['draw']): Prop => ({ name, w, h, draw });

// ── 주방 ─────────────────────────────────────────────────────

const stove = prop('화덕', 22, 22, (F, x, y) => {
  F(x + 5, y, 9, 6, '#b0563c'); // 냄비
  F(x + 4, y + 1, 11, 1, '#d98a6a');
  F(x + 3, y + 2, 1, 2, O);
  F(x + 15, y + 2, 1, 2, O);
  F(x, y + 6, 22, 16, '#4a4f58');
  F(x, y + 6, 22, 2, '#8a919c');
  F(x + 3, y + 11, 16, 9, '#20242a');
  F(x + 5, y + 15, 12, 4, '#e07b2f'); // 불빛
  F(x + 8, y + 13, 5, 4, '#f4c542');
  F(x + 3, y + 9, 2, 1, '#f1dfd2');
  F(x + 17, y + 9, 2, 1, '#f1dfd2');
});
const kitchenCounter = prop('조리대', 28, 18, (F, x, y) => {
  F(x + 4, y + 1, 8, 3, '#c9a873'); // 도마
  F(x + 5, y, 3, 2, '#6fae4f');
  F(x + 9, y, 2, 2, '#d9483b');
  F(x + 18, y - 1, 6, 5, '#e8e4dc'); // 볼
  F(x + 19, y, 4, 1, '#f4c542');
  F(x, y + 4, 28, 4, '#e8dcc4');
  F(x, y + 7, 28, 1, '#b8a68e');
  F(x + 1, y + 8, 26, 10, '#7a9e8e');
  F(x + 9, y + 8, 1, 10, '#5e8272');
  F(x + 18, y + 8, 1, 10, '#5e8272');
  F(x + 6, y + 12, 2, 1, '#f1dfd2');
  F(x + 15, y + 12, 2, 1, '#f1dfd2');
  F(x + 24, y + 12, 2, 1, '#f1dfd2');
});
const fridge = prop('냉장고', 14, 28, (F, x, y) => {
  F(x, y, 14, 28, '#5a6a70');
  F(x + 1, y + 1, 12, 9, '#cfe0e0');
  F(x + 1, y + 11, 12, 15, '#cfe0e0');
  F(x + 2, y + 2, 1, 6, '#f6fbfb');
  F(x + 11, y + 4, 1, 4, '#5a6a70');
  F(x + 11, y + 13, 1, 6, '#5a6a70');
  F(x + 4, y + 14, 4, 4, '#f4c542'); // 메모지
  F(x + 5, y + 5, 3, 2, '#d9483b');
});
const diningTable = prop('식탁', 24, 18, (F, x, y) => {
  F(x, y + 3, 24, 7, '#a8703f');
  F(x, y + 3, 24, 1, '#c99760');
  F(x + 2, y + 10, 2, 7, '#7a4924');
  F(x + 20, y + 10, 2, 7, '#7a4924');
  F(x + 3, y + 4, 6, 3, '#f6f1e6');
  F(x + 15, y + 4, 6, 3, '#f6f1e6');
  F(x + 11, y, 3, 5, '#3f8a42');
  F(x + 11, y, 2, 2, '#d9483b');
});
const breadBasket = prop('빵 바구니', 14, 11, (F, x, y) => {
  F(x + 2, y, 3, 6, '#d9a05a');
  F(x + 6, y + 1, 3, 5, '#c98a3f');
  F(x + 9, y, 3, 6, '#d9a05a');
  F(x, y + 4, 14, 7, '#8a5a3b');
  F(x, y + 4, 14, 1, '#b07a4f');
  for (let i = 0; i < 6; i++) F(x + 1 + i * 2, y + 6 + (i % 2) * 2, 1, 2, '#6b4423');
});
const potRack = prop('냄비 선반', 26, 13, (F, x, y) => {
  F(x, y, 26, 2, '#7a4924');
  F(x + 4, y + 2, 1, 3, O);
  F(x + 1, y + 5, 7, 5, '#b0563c');
  F(x + 13, y + 2, 1, 2, O);
  F(x + 10, y + 4, 7, 7, '#5c6474');
  F(x + 11, y + 5, 5, 5, '#7d8696');
  F(x + 22, y + 2, 1, 8, '#c9ccd2');
  F(x + 21, y + 9, 3, 3, '#c9ccd2');
});
const spiceShelf = prop('양념 선반', 18, 11, (F, x, y) => {
  ['#d9483b', '#f4c542', '#6fae4f', '#8a5a3b'].forEach((c, i) => {
    F(x + 1 + i * 4, y + 2, 3, 6, c);
    F(x + 1 + i * 4, y + 1, 3, 1, '#f1dfd2');
  });
  F(x, y + 8, 18, 2, '#7a4924');
});

// ── 온실 ─────────────────────────────────────────────────────

const plantStand = prop('화분 선반', 24, 22, (F, x, y) => {
  F(x, y + 9, 24, 2, '#a8703f');
  F(x, y + 19, 24, 2, '#a8703f');
  F(x, y + 9, 2, 13, '#7a4924');
  F(x + 22, y + 9, 2, 13, '#7a4924');
  for (let i = 0; i < 3; i++) {
    F(x + 2 + i * 7, y + 6, 5, 3, '#b0563c');
    F(x + 1 + i * 7, y + 1 + (i % 2) * 2, 7, 5 - (i % 2) * 2, ['#4f9a4a', '#7cc26a', '#3f8a5a'][i]);
    F(x + 4 + i * 7, y + 16, 5, 3, '#c98a5a');
    F(x + 4 + i * 7, y + 13, 5, 3, ['#7cc26a', '#3f8a5a', '#4f9a4a'][i]);
  }
});
const smallPond = prop('작은 연못', 26, 14, (F, x, y) => {
  F(x + 3, y, 20, 14, '#8a8f88');
  F(x, y + 3, 26, 8, '#8a8f88');
  F(x + 4, y + 2, 18, 10, '#3f8fb0');
  F(x + 2, y + 4, 22, 6, '#3f8fb0');
  F(x + 6, y + 4, 6, 1, '#9fd6e8');
  F(x + 14, y + 7, 5, 3, '#5fb35a');
  F(x + 16, y + 6, 2, 2, '#f0a0b8');
  F(x + 7, y + 8, 3, 1, '#e07b2f');
});
const wateringCan = prop('물뿌리개', 15, 12, (F, x, y) => {
  F(x + 5, y + 3, 8, 9, '#4f8a9a');
  F(x + 5, y + 3, 8, 1, '#8fc4d0');
  F(x + 2, y + 5, 3, 2, '#4f8a9a');
  F(x, y + 3, 3, 3, '#4f8a9a');
  F(x + 7, y, 6, 1, '#356a78');
  F(x + 13, y + 1, 1, 7, '#356a78');
});
const palmTree = prop('야자나무', 18, 28, (F, x, y) => {
  F(x + 8, y + 7, 3, 14, '#8a5a3b');
  F(x + 8, y + 11, 3, 1, '#6b4423');
  F(x + 8, y + 16, 3, 1, '#6b4423');
  F(x + 1, y + 3, 7, 2, '#4f9a4a');
  F(x, y + 5, 3, 4, '#3f8a42');
  F(x + 10, y + 3, 7, 2, '#4f9a4a');
  F(x + 15, y + 5, 3, 4, '#3f8a42');
  F(x + 7, y, 4, 7, '#7cc26a');
  F(x + 4, y + 20, 11, 8, '#b0563c');
  F(x + 4, y + 20, 11, 1, '#d98a6a');
});
const flowerBed = prop('꽃밭', 26, 12, (F, x, y) => {
  F(x, y + 7, 26, 5, '#7a4924');
  F(x + 1, y + 6, 24, 2, '#4a2f1c');
  ['#d9483b', '#f4c542', '#f0a0b8', '#f6f1e6', '#9a6fc0'].forEach((c, i) => {
    F(x + 3 + i * 5, y + 3, 1, 4, '#3f8a42');
    F(x + 2 + i * 5, y + (i % 2), 3, 3, c);
  });
});
const gardenBench = prop('정원 의자', 22, 13, (F, x, y) => {
  F(x, y, 22, 2, '#e8dcc4');
  F(x, y + 3, 22, 2, '#e8dcc4');
  F(x, y + 7, 22, 2, '#cbbd9f');
  F(x + 1, y, 2, 13, '#a89a7c');
  F(x + 19, y, 2, 13, '#a89a7c');
});
const glassWindow = prop('온실 유리창', 24, 16, (F, x, y) => {
  F(x, y, 24, 16, '#e8efe8');
  for (let i = 0; i < 3; i++) for (let j = 0; j < 2; j++) F(x + 1 + i * 8, y + 1 + j * 7 + j, 6, 6, '#a8dcea');
  F(x + 2, y + 2, 2, 1, '#ffffff');
  F(x + 10, y + 11, 3, 4, '#7cc26a');
});
const hangingPlant = prop('걸이 화분', 10, 14, (F, x, y) => {
  F(x + 4, y, 1, 4, O);
  F(x + 1, y + 4, 8, 4, '#c98a5a');
  F(x, y + 7, 3, 5, '#4f9a4a');
  F(x + 4, y + 7, 2, 7, '#7cc26a');
  F(x + 7, y + 7, 3, 4, '#3f8a5a');
});

// ── 공방 ─────────────────────────────────────────────────────

const workbench = prop('작업대', 28, 19, (F, x, y) => {
  F(x + 3, y + 2, 7, 3, '#c9ccd2'); // 톱
  F(x + 1, y + 2, 3, 3, '#9b2e1b');
  F(x + 14, y + 1, 5, 4, '#d9a05a');
  F(x + 22, y, 3, 5, '#5c6474');
  F(x, y + 5, 28, 4, '#b8824a');
  F(x, y + 5, 28, 1, '#d9a86a');
  F(x + 2, y + 9, 3, 10, '#7a4924');
  F(x + 23, y + 9, 3, 10, '#7a4924');
  F(x + 5, y + 13, 18, 2, '#8a5a3b');
  F(x + 20, y + 8, 5, 4, '#3a3f4a'); // 바이스
});
const sewingMachine = prop('재봉틀', 22, 20, (F, x, y) => {
  F(x + 3, y, 15, 4, '#2d3f5a');
  F(x + 14, y + 2, 5, 9, '#2d3f5a');
  F(x + 3, y + 4, 4, 4, '#2d3f5a');
  F(x + 4, y + 8, 1, 3, '#c9ccd2');
  F(x + 18, y + 3, 3, 4, '#d49b35');
  F(x + 1, y + 9, 9, 2, '#f0a0b8'); // 천
  F(x, y + 11, 22, 3, '#a8703f');
  F(x + 2, y + 14, 2, 6, O);
  F(x + 18, y + 14, 2, 6, O);
  F(x + 4, y + 18, 14, 1, O);
});
const yarnBasket = prop('실타래 바구니', 16, 13, (F, x, y) => {
  F(x + 1, y + 2, 5, 5, '#d9483b');
  F(x + 5, y, 6, 6, '#f4c542');
  F(x + 10, y + 2, 5, 5, '#4f8a9a');
  F(x + 6, y + 2, 4, 1, '#c98a1f');
  F(x + 2, y + 4, 3, 1, '#9b2e1b');
  F(x, y + 6, 16, 7, '#c9a873');
  for (let i = 0; i < 7; i++) F(x + 1 + i * 2, y + 8 + (i % 2) * 2, 1, 2, '#9a7a4a');
});
const dressForm = prop('마네킹', 12, 26, (F, x, y) => {
  F(x + 4, y, 4, 3, '#a8703f');
  F(x + 1, y + 3, 10, 6, '#e8c9a8');
  F(x + 3, y + 9, 6, 3, '#e8c9a8');
  F(x + 1, y + 12, 10, 5, '#9a6fc0');
  F(x + 5, y + 4, 1, 12, '#f1dfd2');
  F(x + 5, y + 17, 2, 7, '#7a4924');
  F(x + 2, y + 24, 8, 2, '#7a4924');
});
const potteryWheel = prop('물레', 18, 18, (F, x, y) => {
  F(x + 6, y, 6, 2, '#d98a5a');
  F(x + 5, y + 2, 8, 4, '#c27a50');
  F(x + 7, y, 4, 1, '#7a4030');
  F(x + 2, y + 6, 14, 2, '#8a919c');
  F(x + 8, y + 8, 2, 6, '#5c6474');
  F(x, y + 14, 18, 4, '#7a4924');
});
const lumberStack = prop('목재 더미', 22, 12, (F, x, y) => {
  for (let r = 0; r < 3; r++) {
    F(x + r, y + 8 - r * 4, 22 - r * 2, 4, ['#a8703f', '#c08a50', '#d9a86a'][r]);
    F(x + r, y + 8 - r * 4, 2, 4, '#f1d8a8');
    F(x + r, y + 11 - r * 4, 22 - r * 2, 1, '#7a4924');
  }
});
const toolBoard = prop('공구판', 26, 14, (F, x, y) => {
  F(x, y, 26, 14, '#c9a873');
  F(x, y, 26, 1, '#7a4924');
  F(x, y + 13, 26, 1, '#7a4924');
  F(x + 3, y + 3, 5, 2, '#5c6474');
  F(x + 5, y + 5, 1, 6, '#9b2e1b');
  F(x + 11, y + 3, 1, 5, '#8a919c');
  F(x + 11, y + 8, 1, 3, '#d49b35');
  F(x + 15, y + 3, 8, 3, '#c9ccd2');
  F(x + 15, y + 8, 3, 3, '#3b6e8f');
  F(x + 20, y + 8, 3, 3, '#3b6e8f');
});
const quilt = prop('조각보', 16, 14, (F, x, y) => {
  const colors = ['#d9483b', '#f4c542', '#4f8a9a', '#f0a0b8', '#6fae4f', '#9a6fc0'];
  for (let i = 0; i < 4; i++) for (let j = 0; j < 3; j++) F(x + i * 4, y + 1 + j * 4, 4, 4, colors[(i * 2 + j * 3) % 6]);
  F(x, y, 16, 1, '#7a4924');
});

// ── 연구실 ───────────────────────────────────────────────────

const labBench = prop('실험대', 28, 20, (F, x, y) => {
  F(x + 3, y + 3, 5, 5, '#6fd0c0'); // 플라스크
  F(x + 4, y, 3, 3, '#dff3f0');
  F(x + 11, y + 1, 2, 7, '#f0a0b8');
  F(x + 14, y + 1, 2, 7, '#f4c542');
  F(x + 17, y + 1, 2, 7, '#7fa8e8');
  F(x + 10, y + 4, 10, 1, '#8a919c');
  F(x + 22, y + 2, 2, 5, '#3a3f4a'); // 현미경
  F(x + 21, y + 7, 5, 1, '#3a3f4a');
  F(x, y + 8, 28, 3, '#f1f4f6');
  F(x + 1, y + 11, 26, 9, '#8fa3b0');
  F(x + 13, y + 11, 1, 9, '#6d818e');
  F(x + 10, y + 14, 2, 1, '#f1f4f6');
  F(x + 16, y + 14, 2, 1, '#f1f4f6');
});
const serverRack = prop('서버', 14, 28, (F, x, y) => {
  F(x, y, 14, 28, '#20262e');
  for (let r = 0; r < 5; r++) {
    F(x + 1, y + 2 + r * 5, 12, 4, '#3a4450');
    F(x + 2, y + 3 + r * 5, 1, 1, r % 2 ? '#f4c542' : '#5fe08a');
    F(x + 4, y + 3 + r * 5, 1, 1, '#5fe08a');
    F(x + 7, y + 3 + r * 5, 5, 1, '#6d7a88');
  }
});
const codingDesk = prop('코딩 책상', 26, 21, (F, x, y) => {
  F(x + 2, y, 10, 8, '#20262e');
  F(x + 13, y, 10, 8, '#20262e');
  F(x + 3, y + 1, 8, 6, '#14303a');
  F(x + 14, y + 1, 8, 6, '#14303a');
  F(x + 4, y + 2, 4, 1, '#5fe08a');
  F(x + 5, y + 4, 5, 1, '#7fd0e8');
  F(x + 15, y + 2, 5, 1, '#f0a0b8');
  F(x + 15, y + 4, 3, 1, '#5fe08a');
  F(x, y + 9, 26, 4, '#d8dee4');
  F(x, y + 12, 26, 1, '#9aa6b2');
  F(x + 1, y + 13, 2, 7, '#6d818e');
  F(x + 23, y + 13, 2, 7, '#6d818e');
  F(x + 9, y + 15, 8, 4, '#3b6e8f');
  F(x + 12, y + 19, 2, 2, '#3a3f4a');
});
const helperRobot = prop('도우미 로봇', 14, 20, (F, x, y) => {
  F(x + 6, y, 1, 3, '#8a919c');
  F(x + 5, y, 3, 1, '#d9483b');
  F(x + 2, y + 3, 10, 7, '#c9d4dc');
  F(x + 4, y + 5, 2, 2, '#2f6fa0');
  F(x + 8, y + 5, 2, 2, '#2f6fa0');
  F(x + 3, y + 11, 8, 6, '#9fb0bc');
  F(x + 6, y + 13, 2, 2, '#f4c542');
  F(x, y + 11, 2, 5, '#8a919c');
  F(x + 12, y + 11, 2, 5, '#8a919c');
  F(x + 3, y + 17, 3, 3, '#3a3f4a');
  F(x + 8, y + 17, 3, 3, '#3a3f4a');
});
const telescope = prop('망원경', 18, 22, (F, x, y) => {
  F(x + 10, y, 6, 5, '#3b4f8f');
  F(x + 15, y, 2, 5, '#d49b35');
  F(x + 5, y + 4, 7, 4, '#3b4f8f');
  F(x + 2, y + 7, 4, 3, '#2a3866');
  F(x + 8, y + 8, 2, 5, '#8a919c');
  F(x + 5, y + 13, 2, 9, '#7a4924');
  F(x + 8, y + 13, 2, 9, '#7a4924');
  F(x + 11, y + 13, 2, 9, '#7a4924');
});
const formulaBoard = prop('수식 칠판', 30, 14, (F, x, y) => {
  F(x, y, 30, 14, '#8a919c');
  F(x + 1, y + 1, 28, 11, '#274a45');
  F(x + 3, y + 3, 6, 1, '#dfeee8');
  F(x + 11, y + 3, 1, 3, '#f4c542');
  F(x + 10, y + 4, 3, 1, '#f4c542');
  F(x + 15, y + 3, 8, 1, '#dfeee8');
  F(x + 3, y + 7, 9, 1, '#dfeee8');
  F(x + 15, y + 9, 3, 1, '#f0a0b8');
  F(x + 18, y + 7, 3, 1, '#f0a0b8');
  F(x + 21, y + 5, 4, 1, '#f0a0b8');
});
const wallScreen = prop('벽 모니터', 18, 12, (F, x, y) => {
  F(x, y, 18, 12, '#20262e');
  F(x + 1, y + 1, 16, 10, '#143a4a');
  [3, 5, 4, 7, 6].forEach((h, i) => F(x + 3 + i * 3, y + 10 - h, 2, h, i % 2 ? '#7fd0e8' : '#5fe08a'));
});
const elementChart = prop('원소 표', 18, 12, (F, x, y) => {
  F(x, y, 18, 12, '#f1f4f6');
  const colors = ['#d9483b', '#f4c542', '#6fae4f', '#7fa8e8'];
  for (let r = 0; r < 3; r++) for (let c = 0; c < 5; c++) if (r || c === 0 || c === 4) F(x + 2 + c * 3, y + 2 + r * 3, 2, 2, colors[(r + c) % 4]);
});

export const TOPIC_THEMES: Record<string, ShelfTheme> = {
  kitchen: {
    label: '주방', wall: '#f3e3c3', wallTrim: '#c4573a', floorA: '#b98f6a', floorB: '#ad835f', floorPattern: 'tiles',
    wallProps: [potRack, spiceShelf],
    floorProps: [stove, kitchenCounter, breadBasket, diningTable, fridge, stove, diningTable, kitchenCounter],
  },
  greenhouse: {
    label: '온실', wall: '#cfe6d2', wallTrim: '#5f9468', floorA: '#8f9a6a', floorB: '#849060', floorPattern: 'tiles',
    wallProps: [glassWindow, hangingPlant],
    floorProps: [plantStand, wateringCan, flowerBed, palmTree, gardenBench, smallPond, plantStand, flowerBed],
  },
  workshop: {
    label: '공방', wall: '#e2cba6', wallTrim: '#7a4f2c', floorA: '#8a6a4c', floorB: '#7e5f43', floorPattern: 'planks',
    wallProps: [toolBoard, quilt],
    floorProps: [workbench, yarnBasket, sewingMachine, dressForm, lumberStack, potteryWheel, workbench, yarnBasket],
  },
  lab: {
    label: '연구실', wall: '#dbe5ec', wallTrim: '#3b6e8f', floorA: '#6d7d8c', floorB: '#647382', floorPattern: 'tiles',
    wallProps: [formulaBoard, wallScreen, elementChart],
    floorProps: [labBench, serverRack, codingDesk, helperRobot, telescope, labBench, serverRack, codingDesk],
  },
};
