import { CFG, KINDS, TEXT } from '../config';
import { isLit, stageOf, stampsOf } from '../domain/growth';
import { newBooks } from '../domain/library';
import type { Day, Library } from '../domain/schema';

/**
 * 도서관 지도 (캔버스, 384×232 픽셀을 키워서 그림).
 * 뼈대 단계: 방 · 빈 방 · 새로운 도서 방 · 사서 자리만. v2의 가구 · 걷는 사서는 다음 단계에 옮깁니다.
 */
export const W = 384;
export const H = 232;

export interface Room {
  id: string;
  x: number;
  y: number;
  w: number;
  h: number;
}

export const SLOT_RECTS = [
  { x: 12, y: 12, w: 112, h: 96 },
  { x: 136, y: 12, w: 112, h: 96 },
  { x: 260, y: 12, w: 112, h: 96 },
];
export const NEW_ROOM = { x: 12, y: 124, w: 150, h: 96 };
export const DESK = { x: 300, y: 150, w: 60, h: 40 };

/** 서가마다 자리가 정해져 있습니다. 창고에 보관한 서가의 자리는 "빈 자리"로 남습니다 */
export function layout(lib: Library): Room[] {
  return lib.shelves
    .slice(0, CFG.maxShelves)
    .map((s, i) => ({ id: s.id, ...SLOT_RECTS[i] }))
    .filter((r) => !lib.shelves.find((s) => s.id === r.id)!.stored);
}

export function hit(lib: Library, x: number, y: number): string | null {
  const inR = (r: { x: number; y: number; w: number; h: number }) => x >= r.x && x < r.x + r.w && y >= r.y && y < r.y + r.h;
  const room = layout(lib).find(inR);
  if (room) return `shelf:${room.id}`;
  if (SLOT_RECTS.some(inR)) return 'storage';
  if (inR(NEW_ROOM)) return 'new';
  if (inR(DESK)) return 'folder';
  return null;
}

export function draw(ctx: CanvasRenderingContext2D, lib: Library, today: Day) {
  const F = (x: number, y: number, w: number, h: number, c: string) => {
    ctx.fillStyle = c;
    ctx.fillRect(x, y, w, h);
  };
  F(0, 0, W, H, '#2a1e14');
  for (let y = 0; y < H; y += 8) for (let x = (y / 8) % 2 ? 4 : 0; x < W; x += 8) F(x, y, 4, 4, '#2f2218');
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';

  SLOT_RECTS.forEach((r, i) => {
    const s = lib.shelves[i];
    if (!s || s.stored) {
      F(r.x, r.y, r.w, r.h, '#1f1710');
      F(r.x + 2, r.y + 2, r.w - 4, r.h - 4, '#241a12');
      label(ctx, s ? '빈 자리' : '빈 방', r.x + r.w / 2, r.y + r.h / 2, '#9f8d83');
      return;
    }
    const k = KINDS[s.kind];
    const st = stageOf(stampsOf(lib, s.id).length);
    F(r.x, r.y, r.w, r.h, k?.wall ?? '#4a3a2c');
    F(r.x + 4, r.y + 28, r.w - 8, r.h - 32, '#6b4a2e');
    F(r.x + 16, r.y + 44, r.w - 32, r.h - 56, k?.rug ?? '#6b4a2e');
    // 책꽂이: 단계마다 하나씩 늘어남
    for (let b = 0; b <= st; b++) {
      F(r.x + 8 + b * 24, r.y + 6, 20, 20, '#5e330f');
      for (let j = 0; j < 4; j++) F(r.x + 10 + b * 24 + j * 4, r.y + 9, 3, 14, ['#c9822b', '#2d694d', '#9b2e1b', '#3b6e8f'][j]);
    }
    if (!isLit(lib, s.id, today)) F(r.x, r.y, r.w, r.h, 'rgba(6,4,12,.62)');
    label(ctx, `${s.name}  LV.${st + 1}`, r.x + r.w / 2, r.y + r.h - 10, '#fff8f5');
  });

  F(NEW_ROOM.x, NEW_ROOM.y, NEW_ROOM.w, NEW_ROOM.h, '#3a2a1c');
  F(NEW_ROOM.x + 4, NEW_ROOM.y + 4, NEW_ROOM.w - 8, NEW_ROOM.h - 8, '#4a3624');
  label(ctx, `${TEXT.newBooks} (${newBooks(lib).length})`, NEW_ROOM.x + NEW_ROOM.w / 2, NEW_ROOM.y + NEW_ROOM.h - 10, '#fff1c9');

  // 사서 자리
  F(214, 166, 12, 16, '#d49b35');
  F(216, 158, 8, 8, '#f1c9a5');
  label(ctx, lib.librarianName, 220, 192, '#fff1c9');

  F(DESK.x, DESK.y, DESK.w, DESK.h, '#5e330f');
  label(ctx, TEXT.folder, DESK.x + DESK.w / 2, DESK.y + DESK.h + 8, '#f1dfd2');
}

function label(ctx: CanvasRenderingContext2D, t: string, x: number, y: number, c: string) {
  ctx.font = '8px Galmuri11, sans-serif';
  const w = ctx.measureText(t).width + 8;
  ctx.fillStyle = 'rgba(18,12,8,.78)';
  ctx.fillRect(Math.round(x - w / 2), Math.round(y - 6), Math.round(w), 12);
  ctx.fillStyle = c;
  ctx.fillText(t, x, y + 0.5);
}
