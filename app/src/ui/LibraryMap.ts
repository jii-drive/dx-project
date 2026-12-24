import { SCREEN_TEXT, SHELF_KINDS } from '../config';
import type { GrowthKeeper } from '../domain/GrowthKeeper';
import { LibraryLookup } from '../domain/LibraryLookup';
import type { Library, Shelf } from '../domain/model';
import type { ShelfRooms } from '../domain/ShelfRooms';
import { MapLayout, type Layout, type Point, type Rect } from './MapLayout';
import { ThemeOfShelf } from './ThemeOfShelf';
import { ThemedRoomPainter, type PlacedProp, type Prop, type ShelfTheme } from './ShelfThemes';

export type { Point, Rect } from './MapLayout';

/** 지도에서 누른 곳: 서가 방 · 창고(방과 문) · 빈 방("+", 새 서가 들이기 · 다시 배치) · 새로운 도서 방 · 폴더 PC · 사서 책상 · 오늘 추천 책상 */
export type MapSpot =
  | { kind: 'shelf'; shelfId: string }
  | { kind: 'storage' }
  | { kind: 'emptyRoom' }
  | { kind: 'newBooks' }
  | { kind: 'folder' }
  | { kind: 'librarian' }
  | { kind: 'recommendations' }
  | null;

/**
 * 지도 위 이름표 (캔버스가 아니라 화면 글자로 그림: 서비스의 글자 체계와 같게, 12/23).
 * x, y는 지도 칸 좌표(이름표 가운데). tone: 서가 · 서가(불 꺼짐) · 사서 · 오늘 추천 · 폴더 PC · 새로운 도서
 */
export interface MapLabel {
  key: string;
  x: number;
  y: number;
  name: string;
  /** 이름 옆 작은 글자 (예: "LV.1 · 1평") */
  detail?: string;
  tone: 'shelf' | 'shelfDark' | 'librarian' | 'recommend' | 'core' | 'newBooks';
  /** x가 이름표의 어디인지. 없으면 가운데. start = 왼쪽 끝, end = 오른쪽 끝 (좁은 사서 방에서 이름표가 벽을 넘지 않게) */
  align?: 'start' | 'end';
  /** 이름표가 넘지 않을 폭 (지도 칸 단위, 방 폭). 좁은 화면에서 옆 방 이름표와 겹치지 않게 */
  maxWidth?: number;
}

/** 사서가 걸어갈 수 있는 곳 */
export type WalkTarget = { kind: 'desk' } | { kind: 'newBooks' } | { kind: 'folder' } | { kind: 'storage' } | { kind: 'shelf'; shelfId: string } | { kind: 'emptyRoom' };

/** 그림 한 장 위에 칠하는 도구 (1칸 = 지도 1픽셀) */
type Fill = (x: number, y: number, w: number, h: number, color: string) => void;

const BOOK_COLORS = ['#2d694d', '#e8dcc4', '#3b6e8f', '#d49b35', '#6b8f5e', '#9b2e1b', '#7a5aa0', '#c9822b'];

/**
 * 도서관 지도 (캔버스). 프로토타입 v2의 픽셀 그림을 옮겨 왔고, V2(12/23)에서 서가 평수에 따라 방이 커지게 바꿨습니다.
 * 자리 계산은 MapLayout(순수 계산)에 있고, 이 클래스는 그 자리에 방 · 가구 · 이름표를 그립니다.
 *
 * 서가 방의 가구는 LV에 따라 하나씩 늘고(줄지 않음), 방 크기는 평수(1~4평)에 따라 커집니다.
 *   LV.1 작은 책꽂이 · 깔개 · 의자 · 상자 → LV.2 창문과 책장 줄 → LV.3 책상과 의자 → LV.4 이름표 · 스탠드 · 화분
 *   → LV.5 안락의자와 독서등 → LV.6~ 트로피. 넓은 방(3평 이상)에는 아래쪽에 열람 자리가 하나 더 생깁니다.
 * 불 꺼진 서가는 어둡게 덮고 달 모양만 띄웁니다 (책 · LV은 그대로).
 */
export class LibraryMap {
  private readonly layoutMaker: MapLayout;

  /** width · height: 지도 가로 · 세로 칸 수 (지도 칸의 화면 크기에서 MapLayout.gridFor로 구함) */
  constructor(
    private readonly growth: GrowthKeeper,
    private readonly shelfRooms: ShelfRooms,
    width = 840,
    height: number = MapLayout.minHeight,
  ) {
    this.layoutMaker = new MapLayout(width, height);
  }

  /** 사서가 서 있는 자리 (지도 크기에 따라 달라짐) */
  get librarianHome(): Point {
    return this.layoutMaker.librarianHome;
  }

  // ── 자리 계산 ─────────────────────────────────────────────

  /** 지도에 나와 있는 서가 (창고에 보관한 서가는 빠짐) */
  shelvesOnMap(library: Library): Shelf[] {
    return this.shelfRooms.shelvesOnMap(library);
  }

  /** 이 도서관의 배치 (서가마다 평수에 맞는 방 크기) */
  layout(library: Library): Layout {
    const requests = this.shelvesOnMap(library).map((shelf) => ({
      id: shelf.id,
      weight: this.growth.roomWeightForSize(this.growth.shelfSizeFor(this.growth.stampsOnShelf(library, shelf.id).length)),
    }));
    return this.layoutMaker.arrange(requests, this.shelfRooms.emptyRoomCount(library));
  }

  /** 지도 크기: 높이는 늘 같고, 서가가 많아지거나 넓어지면 오른쪽으로 길어짐 */
  width(library: Library): number {
    return this.layout(library).width;
  }

  height(library: Library): number {
    return this.layout(library).height;
  }

  /** 걸어갈 곳의 방 (반짝임 · 테두리를 그릴 자리) */
  roomOf(library: Library, target: WalkTarget): Rect | null {
    if (target.kind === 'desk') return this.layoutMaker.lobby;
    if (target.kind === 'folder') return this.layoutMaker.folderPc;
    if (target.kind === 'storage') return this.layoutMaker.storageRoom;
    const layout = this.layout(library);
    if (target.kind === 'newBooks') return layout.newBooksRoom;
    if (target.kind === 'emptyRoom') return layout.plusTiles[0] ?? null;
    return layout.rooms.get(target.shelfId) ?? null;
  }

  /** 책상에서 target까지 걸어갈 길 (복도를 따라 꺾어 가는 점들) */
  routeFromDesk(library: Library, target: WalkTarget): Point[] {
    if (target.kind === 'desk') return [];
    if (target.kind === 'newBooks') return this.layoutMaker.routeToNewBooks(this.layout(library));
    if (target.kind === 'folder') return this.layoutMaker.routeToFolderPc();
    if (target.kind === 'storage') return this.layoutMaker.routeToStorage();
    const room = this.roomOf(library, target);
    if (!room) return [];
    if (target.kind === 'emptyRoom') return this.layoutMaker.routeToPlusTile(room);
    return this.layoutMaker.routeToRoom(room, this.layout(library));
  }

  /** 지도 좌표(x, y)에 무엇이 있는지 */
  spotAt(library: Library, x: number, y: number): MapSpot {
    const contains = (r: Rect, pad = 0) => x >= r.x - pad && x < r.x + r.w + pad && y >= r.y - pad && y < r.y + r.h + pad;
    const layout = this.layout(library);
    for (const [shelfId, room] of layout.rooms) if (contains(room)) return { kind: 'shelf', shelfId };
    if (layout.plusTiles.some((tile) => contains(tile, 3))) return { kind: 'emptyRoom' };
    if (contains(layout.newBooksRoom)) return { kind: 'newBooks' };
    const { storageRoom, storageDoor, folderPc, recommendationDesk, lobby } = this.layoutMaker;
    if (contains(storageRoom) || contains(storageDoor, 2)) return { kind: 'storage' };
    if (contains(folderPc)) return { kind: 'folder' };
    if (contains(recommendationDesk)) return { kind: 'recommendations' };
    // 나머지(사서 책상 둘레) = 사서에게 맡기기
    if (contains(lobby)) return { kind: 'librarian' };
    return null;
  }

  // ── 그리기 ───────────────────────────────────────────────

  /** 움직이지 않는 부분 (방 · 가구 · 이름표). 도서관이 바뀔 때만 다시 그립니다 */
  /**
   * 그 서가 방에 지금 놓인 테마 소품과 자리 (그리지는 않고 자리만 셈).
   * LEVEL UP 연출이 "새 소품이 놓일 자리"를 찾으려고 씁니다 (12/23).
   */
  placedPropsOf(library: Library, shelfId: string): PlacedProp[] {
    const shelf = LibraryLookup.findShelf(library, shelfId);
    const theme = shelf && ThemeOfShelf.resolve(shelf);
    const r = this.layout(library).rooms.get(shelfId);
    if (!shelf || !theme || !r) return [];
    const placed: PlacedProp[] = [];
    const level = this.growth.shelfLevelFor(this.growth.stampsOnShelf(library, shelfId).length);
    this.placeThemeProps(new ThemedRoomPainter(() => {}, (p) => placed.push(p)), r, theme, level);
    return placed;
  }

  /**
   * LV이 fromLevel → toLevel로 오르며 새로 생긴 소품과 그 자리.
   * 방이 좁아 아직 못 놓인 소품은 rect가 null입니다 (방이 넓어지면 놓임).
   */
  addedPropsOf(library: Library, shelfId: string, fromLevel: number, toLevel: number): { prop: Prop; rect: Rect | null }[] {
    const shelf = LibraryLookup.findShelf(library, shelfId);
    const theme = shelf && ThemeOfShelf.resolve(shelf);
    if (!theme) return [];
    const placed = this.placedPropsOf(library, shelfId);
    return ThemedRoomPainter.propsAddedBetween(theme, fromLevel, toLevel).map((added) => ({
      prop: added.prop,
      rect: placed.find((p) => p.where === added.where && p.index === added.index)?.rect ?? null,
    }));
  }

  /** 벽 소품 · 바닥 소품 놓기 (그리기와 자리 세기가 같은 규칙을 쓰게 한곳에) */
  private placeThemeProps(painter: ThemedRoomPainter, r: Rect, theme: ShelfTheme, level: number) {
    painter.paintWall(r, theme, level, r.x + 28);
    painter.paintFloor(r, theme, level);
  }

  paint(ctx: CanvasRenderingContext2D, library: Library): void {
    const fill: Fill = (x, y, w, h, color) => {
      ctx.fillStyle = color;
      ctx.fillRect(Math.floor(x), Math.floor(y), Math.floor(w), Math.floor(h));
    };
    const pieces = new Furniture(fill, ctx);
    const layout = this.layout(library);
    fill(0, 0, layout.width, layout.height, '#120c08');
    this.paintCorridors(pieces, layout);
    for (const yard of layout.yards) pieces.yard(yard);
    for (const shelf of this.shelvesOnMap(library)) this.paintShelfRoom(pieces, library, shelf, layout.rooms.get(shelf.id)!);
    this.paintHall(pieces, library);
    this.paintStorageRoom(pieces, library);
    this.paintNewBooksRoom(pieces, library, layout.newBooksRoom);
    this.paintDoors(pieces, layout);
    for (const tile of layout.plusTiles) pieces.plusTile(tile);
  }

  /** 가운데 기둥 양옆 세로 복도와, 날개마다 두 줄 사이 가로 복도 (MapLayout의 그림 참고) */
  private paintCorridors(p: Furniture, layout: Layout) {
    const top = MapLayout.margin;
    for (const side of ['left', 'right'] as const) {
      const x = this.layoutMaker.corridorX(side);
      const wing = layout[side];
      p.floor(x - 5, top, 10, layout.height - top * 2, '#6b4a33', '#5c3f2b');
      if (wing.corridorY === null) continue;
      const from = side === 'left' ? wing.x : x;
      p.floor(from, wing.corridorY - 5, side === 'left' ? x - from : wing.x + wing.w - from, 10, '#6b4a33', '#5c3f2b');
    }
  }

  private paintDoors(p: Furniture, layout: Layout) {
    const door = (r: Rect) => p.floor(r.x, r.y, r.w, r.h, '#6b4a33', '#5c3f2b');
    for (const room of layout.rooms.values()) door(this.layoutMaker.doorOf(room, layout));
    // 사서 방: 위(창고) · 아래(새로운 도서) · 양옆(복도로)
    const { lobby, librarianHome, lobbyDoorY } = this.layoutMaker;
    const [hx] = librarianHome;
    door({ x: hx - 6, y: lobby.y - MapLayout.gap, w: 12, h: MapLayout.gap });
    door({ x: hx - 31, y: lobby.y + lobby.h, w: 12, h: MapLayout.gap });
    door({ x: lobby.x - 4, y: lobbyDoorY - 6, w: 4, h: 12 });
    door({ x: lobby.x + lobby.w, y: lobbyDoorY - 6, w: 4, h: 12 });
  }

  private paintShelfRoom(p: Furniture, library: Library, shelf: Shelf, r: Rect) {
    const kind = SHELF_KINDS[shelf.kind];
    const stamps = this.growth.stampsOnShelf(library, shelf.id).length;
    const level = this.growth.shelfLevelFor(stamps);
    const lit = this.growth.isShelfLit(library, shelf.id);
    const seed = [...shelf.id].reduce((sum, ch) => sum + ch.charCodeAt(0), 0);
    const theme = ThemeOfShelf.resolve(shelf);
    if (theme) {
      // 테마 방 (V2): 벽 · 바닥 · 소품은 테마가, 책장 하나와 불 꺼짐은 모든 방이 같게
      const painter = new ThemedRoomPainter(p.fill);
      const shelved = library.items.filter((item) => item.shelfId === shelf.id && item.where === 'shelf').length;
      painter.paintShell(r, theme);
      p.bookcase(r.x + 4, r.y + 3, 18, 30, seed, Math.min(1, 0.2 + shelved * 0.08));
      this.placeThemeProps(painter, r, theme, level);
      if (!lit) {
        p.fill(r.x, r.y, r.w, r.h, 'rgba(6,4,12,.66)');
        p.glyph(r.x + r.w - 16, r.y + 5, ['.##..', '#....', '#....', '#....', '.##..'], '#e8e0f0');
      }
      return;
    }
    p.walls(r, kind?.wallColor ?? '#4a3a2c');
    p.floor(r.x, r.y + 18, r.w, r.h - 18, '#8a5e3e', '#7a5236');
    const left = r.x + 6;
    // 위쪽 열람 자리는 첫 칸(120폭 × 96높이) 기준으로 그려, 방이 넓어져도 같은 모양이 유지되게
    const center = r.x + Math.min(r.w, 120) / 2;
    const shelvedBooks = library.items.filter((item) => item.shelfId === shelf.id && item.where === 'shelf').length;
    // 책장 줄: LV.1은 작은 책꽂이 하나, LV.2부터 벽을 따라 늘어남 (넓은 방일수록 많이)
    if (level === 1) p.bookcase(left, r.y + 6, 26, 8, seed, Math.min(1, 0.3 + shelvedBooks * 0.15));
    else {
      const perRow = Math.floor((r.w - 30) / 19);
      const cases = Math.min(perRow, level >= 4 ? perRow : 3 + (r.w > 130 ? 2 : 0));
      for (let i = 0; i < cases; i++) p.bookcase(left + i * 19, r.y + 3, 18, 24, i * 13 + seed, Math.min(1, 0.55 + shelvedBooks * 0.06));
      p.window(r.x + r.w - 22, r.y + 3);
    }
    p.rug(center - 22, r.y + 40, 44, level >= 4 ? 30 : level >= 2 ? 22 : 16, kind?.rugColor ?? '#6b4a2e');
    if (level >= 3) {
      p.table(center - 12, r.y + 48, 24);
      p.chair(center - 16, r.y + 58);
      p.chair(center + 10, r.y + 58);
    } else {
      p.chair(center - 3, r.y + 44);
      p.fill(center + 8, r.y + 30, 3, 4, '#f1dfd2');
      p.fill(center + 9, r.y + 28, 1, 2, '#f4c542');
    }
    if (level <= 2) {
      p.crate(left + 6, r.y + r.h - 18);
      p.crate(left + 18, r.y + r.h - 14);
    }
    if (level >= 4) {
      p.bookcase(r.x + 3, r.y + 34, 10, 30, 99 + seed, 1);
      p.plant(r.x + r.w - 12, r.y + r.h - 12);
      p.lamp(r.x + r.w - 14, r.y + 28, lit);
      if (lit) p.glow(r.x + r.w - 11, r.y + 34, 26);
      // 이름표: 서가 색 띠
      p.fill(center - 14, r.y + 1, 28, 6, '#120c08');
      p.fill(center - 13, r.y + 2, 26, 4, '#f1dfd2');
      p.fill(center - 9, r.y + 3, 18, 2, kind?.color ?? '#5e330f');
    }
    if (level >= 5) {
      p.armchair(r.x + 16, r.y + 72, '#9b2e1b');
      p.lamp(r.x + 32, r.y + 62, lit);
      if (lit) p.glow(r.x + 34, r.y + 68, 22);
    }
    if (level >= 6) p.trophy(r.x + r.w - 30, r.y + 76);
    // 넓은 방: 오른쪽 · 아래 칸에도 가구 (2평 = 오른쪽 열람 책상, 3평 이상 = 아래쪽 열람실)
    if (r.w > 240) {
      const x2 = r.x + Math.max(128, r.w / 2 - 10);
      p.rug(x2 + 16, r.y + 40, 70, 30, kind?.rugColor ?? '#6b4a2e');
      p.table(x2 + 24, r.y + 46, 26);
      p.table(x2 + 54, r.y + 46, 26);
      for (let i = 0; i < 4; i++) p.chair(x2 + 26 + i * 14, r.y + 58);
      p.plant(x2 + 96, r.y + 72);
    }
    // 방 아래쪽 (지도 높이를 두 줄이 나눠 쓰므로 방은 위 가구 자리보다 키가 큼): LV이 오를수록 열람 자리가 채워짐
    const y2 = r.y + 92;
    const lower = r.y + r.h - y2;
    if (lower > 40) {
      if (level >= 2) p.rug(r.x + 14, y2 + 4, r.w - 28, Math.min(30, lower - 20), kind?.rugColor ?? '#6b4a2e');
      const groups = level >= 3 ? Math.max(1, Math.floor((r.w - 40) / 44)) : 0;
      for (let i = 0; i < groups; i++) {
        p.table(r.x + 26 + i * 44, y2 + 10, 26);
        p.chair(r.x + 28 + i * 44, y2 + 22);
        p.chair(r.x + 42 + i * 44, y2 + 22);
      }
      if (r.h > 200) {
        // 두 줄을 다 쓰는 큰 방: 아래에 책장 줄을 하나 더
        for (let i = 0; i < Math.floor((r.w - 12) / 19); i++) p.bookcase(r.x + 6 + i * 19, r.y + r.h - 70, 18, 24, i * 7 + seed + 3, 1);
      }
      p.plant(r.x + 6, r.y + r.h - 22);
      if (level >= 4) p.armchair(r.x + r.w - 26, r.y + r.h - 30, '#2d694d');
    }
    if (!lit) {
      p.fill(r.x, r.y, r.w, r.h, 'rgba(6,4,12,.66)');
      p.glyph(r.x + r.w - 16, r.y + 5, ['.##..', '#....', '#....', '#....', '.##..'], '#e8e0f0');
    }
  }

  private paintHall(p: Furniture, library: Library) {
    const r = this.layoutMaker.lobby;
    p.walls(r, '#5e4a3a');
    p.floor(r.x, r.y + 18, r.w, r.h - 18, '#c9b8a0', '#b8a68e');
    for (let yy = r.y + 18; yy < r.y + r.h; yy += 8) for (let xx = r.x + ((yy / 8) % 2 ? 8 : 0); xx < r.x + r.w; xx += 16) p.fill(xx, yy, Math.min(8, r.x + r.w - xx), Math.min(8, r.y + r.h - yy), '#dccbb2');
    p.bookcase(r.x + 6, r.y + 2, 18, 24, 7, 1);
    p.bookcase(r.x + r.w - 24, r.y + 2, 18, 24, 9, 1);
    // 도서관 LV에 따라 로비가 꾸며짐: LV.2 시계, LV.3 액자, LV.4 샹들리에 불빛
    const libraryLevel = this.growth.libraryLevelFor(library.stamps.length);
    if (libraryLevel >= 1) p.clock(r.x + 30, r.y + 4);
    if (libraryLevel >= 2) p.frame(r.x + r.w - 42, r.y + 4);
    if (libraryLevel >= 3) p.glow(r.x + r.w / 2, r.y + 24, 34);
    const [dx, dy] = this.layoutMaker.desk;
    p.rug(dx - 22, dy + 4, 44, 22, '#7a1606');
    p.fill(dx - 22, dy - 14, 44, 4, '#b07a4f');
    p.fill(dx - 22, dy - 10, 44, 8, '#5e330f');
    p.fill(dx - 16, dy - 17, 6, 3, '#e8dcc4');
    p.fill(dx + 10, dy - 18, 6, 4, '#2d694d');
    p.fill(dx - 2, dy - 18, 3, 5, '#d49b35'); // 도장
    // 왼쪽 아래 책상 = 오늘 추천 (추천한 수만큼 책이 펼쳐져 있음)
    p.table(r.x + 8, r.y + r.h - 32, 30);
    library.recommendations.picks.slice(0, 3).forEach((_, i) => p.fill(r.x + 11 + i * 8, r.y + r.h - 36, 6, 4, i % 2 ? '#e8dcc4' : '#f1dfd2'));
    this.paintFolderPc(p);
    this.paintStorageDoor(p, library);
  }

  /** 창고 문 (12/23 V2). 창고에 무언가 있으면 문 옆에 상자가 쌓이고 문틈으로 불빛이 새어 나옴 */
  private paintStorageDoor(p: Furniture, library: Library) {
    const d = this.layoutMaker.storageDoor;
    p.fill(d.x, d.y, d.w, d.h, '#2a1a0e'); // 문틀
    p.fill(d.x + 2, d.y + 2, d.w - 4, d.h - 2, '#7a4f2c'); // 문짝
    p.fill(d.x + 3, d.y + 3, d.w - 6, 5, '#8d5f38');
    p.fill(d.x + 3, d.y + 10, d.w - 6, 6, '#8d5f38');
    p.fill(d.x + d.w - 5, d.y + 9, 2, 2, '#d49b35'); // 손잡이
    const somethingStored = library.shelves.some((shelf) => shelf.stored) || LibraryLookup.booksInStorage(library).length > 0;
    if (!somethingStored) return;
    p.fill(d.x + 2, d.y + d.h - 1, d.w - 4, 1, '#e8c37a'); // 문틈 불빛
  }

  /**
   * 창고 방 (12/24): 사서 뒤 문 너머. 보관한 서가는 벽에 책장으로, 치워 둔 책은 상자로 쌓임.
   * 가운데는 사서가 드나드는 길이라 비워 둠.
   */
  private paintStorageRoom(p: Furniture, library: Library) {
    const r = this.layoutMaker.storageRoom;
    p.walls(r, '#4b4038');
    p.floor(r.x, r.y + 18, r.w, r.h - 18, '#6f5b48', '#5f4d3c');
    const middle = r.x + r.w / 2;
    p.lamp(middle - 2, r.y + 2, true);
    p.glow(middle, r.y + 10, 30);
    // 벽 선반 자리 넷: 보관한 서가만큼 책장이 차고, 나머지는 빈 선반
    const stored = library.shelves.filter((shelf) => shelf.stored);
    [r.x + 6, r.x + r.w - 24, r.x + 26, r.x + r.w - 44].forEach((x, i) => {
      if (stored[i]) p.bookcase(x, r.y + 4, 18, 24, i * 17 + 5, 0.9);
      else if (i < 2) p.bookcase(x, r.y + 4, 18, 24, 1, 0);
    });
    // 바닥 상자: 치워 둔 책 두 권에 하나씩, 양옆부터 (빈 창고에도 하나는 둠)
    const spots: Point[] = [];
    for (let y = r.y + r.h - 12; y >= r.y + 30; y -= 11) for (const x of [8, r.w - 18, 20, r.w - 30]) spots.push([r.x + x, y]);
    const crates = Math.max(1, Math.ceil(LibraryLookup.booksInStorage(library).length / 2) + Math.max(0, stored.length - 4));
    for (const [x, y] of spots.slice(0, crates).reverse()) p.crate(x, y);
  }

  /** 폴더 PC (12/24): 사서 방 오른쪽 아래 책상. 누르면 내 마크다운 파일을 봄 */
  private paintFolderPc(p: Furniture) {
    const { lobby: r } = this.layoutMaker;
    const x = r.x + r.w - 36;
    const y = r.y + r.h - 32;
    p.fill(x, y + 6, 2, 4, '#3a2416');
    p.fill(x + 28, y + 6, 2, 4, '#3a2416');
    p.fill(x, y, 30, 6, '#8a5a3b');
    p.fill(x, y, 30, 1, '#b07a4f');
    p.fill(x, y + 5, 30, 1, '#5e330f');
    // 모니터: 파일 목록이 떠 있음
    p.fill(x + 6, y - 13, 18, 13, '#2a2a30');
    p.fill(x + 7, y - 12, 16, 10, '#9fc7e8');
    p.fill(x + 8, y - 11, 5, 3, '#d49b35'); // 폴더
    p.fill(x + 8, y - 12, 2, 1, '#d49b35');
    p.fill(x + 15, y - 11, 7, 1, '#2f4a63');
    p.fill(x + 15, y - 9, 5, 1, '#2f4a63');
    p.fill(x + 8, y - 6, 12, 1, '#2f4a63');
    p.fill(x + 13, y, 4, 1, '#2a2a30');
    p.fill(x + 9, y + 2, 12, 2, '#e8dcc4'); // 자판
    p.fill(x + 24, y + 2, 2, 2, '#e8dcc4'); // 마우스
  }

  private paintNewBooksRoom(p: Furniture, library: Library, r: Rect) {
    p.walls(r, '#4a4f5a');
    p.floor(r.x, r.y + 18, r.w, r.h - 18, '#8a5e3e', '#7a5236');
    p.fill(r.x + r.w / 2 - 16, r.y + 3, 32, 10, '#120c08');
    p.fill(r.x + r.w / 2 - 15, r.y + 4, 30, 8, '#d49b35');
    p.fill(r.x + r.w / 2 - 11, r.y + 7, 22, 2, '#7a1606');
    // 새로운 도서 수레: 책이 쌓인 만큼 보임 (12권까지)
    const x = r.x + r.w / 2 - 22;
    const y = r.y + 56;
    p.fill(x, y, 44, 14, '#120c08');
    p.fill(x + 1, y + 1, 42, 12, '#8a5a3b');
    p.fill(x + 1, y + 1, 42, 2, '#b07a4f');
    p.fill(x + 3, y + 14, 4, 4, '#2a1d16');
    p.fill(x + 37, y + 14, 4, 4, '#2a1d16');
    p.fill(x + 42, y - 12, 2, 14, '#5e330f');
    const waiting = LibraryLookup.itemsWaitingInNewBooks(library);
    waiting.slice(0, 12).forEach((item, i) => {
      const col = i % 6;
      const row = Math.floor(i / 6);
      // 할 일은 따뜻한 색, 지식은 차분한 색, 확인 필요는 금색 띠
      const color = item.branch === 'todo' ? BOOK_COLORS[(i * 3) % 4 === 1 ? 5 : 3] : BOOK_COLORS[(i * 3) % 2 ? 2 : 0];
      p.fill(x + 3 + col * 6, y - 7 - row * 8, 5, 8, color);
      p.fill(x + 3 + col * 6, y - 7 - row * 8, 5, 1, item.branchCheck === 'ask' ? '#f4c542' : '#f1dfd2');
    });
    if (waiting.length > 12) p.bookPile(r.x + 8, r.y + 30, Math.min(5, waiting.length - 12));
    p.crate(r.x + 8, r.y + r.h - 14);
    p.plant(r.x + r.w - 12, r.y + r.h - 14);
    p.bookcase(r.x + r.w - 16, r.y + 22, 10, 24, 41, 1);
  }

  /**
   * 지도 위 이름표 목록. 화면(Home)이 지도 위에 글자로 얹습니다.
   * 서가 이름표는 방 아래쪽 가운데: 방이 넓어지면 이름표도 함께 옮겨 가 "커졌다"가 한눈에 보이게.
   */
  labels(library: Library): MapLabel[] {
    const layout = this.layout(library);
    const labels: MapLabel[] = this.shelvesOnMap(library).map((shelf) => {
      const room = layout.rooms.get(shelf.id)!;
      const stamps = this.growth.stampsOnShelf(library, shelf.id).length;
      const lit = this.growth.isShelfLit(library, shelf.id);
      return {
        key: shelf.id,
        x: room.x + room.w / 2,
        y: room.y + room.h - 10,
        name: lit ? shelf.name : `${shelf.name} · 불 꺼짐`,
        detail: `LV.${this.growth.shelfLevelFor(stamps)} · ${this.growth.shelfSizeFor(stamps) + 1}평`,
        tone: lit ? 'shelf' : 'shelfDark',
        maxWidth: room.w - 8,
      };
    });
    const { lobby, desk } = this.layoutMaker;
    const n = layout.newBooksRoom;
    labels.push(
      { key: 'librarian', x: desk[0], y: desk[1] + 4, name: `사서 ${library.librarianName}`, tone: 'librarian' },
      { key: 'recommend', x: lobby.x + 2, y: lobby.y + lobby.h - 9, align: 'start', name: SCREEN_TEXT.todayPicks, detail: String(library.recommendations.picks.length), tone: 'recommend' },
      { key: 'newBooks', x: n.x + n.w / 2, y: n.y + n.h - 10, name: SCREEN_TEXT.newBooks, detail: String(LibraryLookup.itemsWaitingInNewBooks(library).length), tone: 'newBooks' },
      // 사서 방 안이라 짧게. 온전한 이름은 위쪽 메뉴의 "{도서관 이름} 폴더"
      { key: 'folder', x: lobby.x + lobby.w - 2, y: lobby.y + lobby.h - 9, align: 'end', name: '폴더', tone: 'core' },
    );
    // 창고에는 이름표를 붙이지 않음 (12/24 기획자 요청). 보관 수는 도서관 현황의 "창고" 줄에
    return labels;
  }
}

/** 픽셀 가구 그리기 도구 (프로토타입 v2의 그림 함수들) */
class Furniture {
  constructor(
    readonly fill: Fill,
    private readonly ctx: CanvasRenderingContext2D,
  ) {}

  private static random(seed: number) {
    let s = seed >>> 0;
    return () => (s = (s * 1664525 + 1013904223) >>> 0) / 4294967296;
  }

  /** 책장: fullness(0~1)만큼 책이 꽂혀 있음 */
  bookcase(x: number, y: number, w: number, h: number, seed: number, fullness: number) {
    const F = this.fill;
    F(x, y, w, h, '#3a2416');
    F(x + 1, y + 1, w - 2, h - 2, '#1e130b');
    F(x, y, w, 1, '#7a4924');
    const r = Furniture.random(seed);
    const rows = Math.max(1, Math.floor((h - 2) / 7));
    for (let k = 0; k < rows; k++) {
      const by = y + 1 + k * 7;
      let bx = x + 1;
      const end = x + 1 + (w - 3) * fullness;
      while (bx < end) {
        const bw = 1 + ((r() * 2) | 0);
        const bh = 4 + ((r() * 3) | 0);
        if (bx + bw > x + w - 1) break;
        F(bx, by + 6 - bh, bw, bh, BOOK_COLORS[(r() * BOOK_COLORS.length) | 0]);
        bx += bw + (r() < 0.15 ? 1 : 0);
      }
      F(x + 1, by + 6, w - 2, 1, '#5e330f');
    }
  }
  bookPile(x: number, y: number, count: number) {
    for (let i = 0; i < count; i++) {
      this.fill(x - (i % 2), y - i * 3, 10, 3, BOOK_COLORS[(i * 5) % BOOK_COLORS.length]);
      this.fill(x - (i % 2), y - i * 3, 10, 1, '#f1dfd2');
    }
  }
  table(x: number, y: number, w: number) {
    const F = this.fill;
    F(x, y + 6, 2, 4, '#3a2416');
    F(x + w - 2, y + 6, 2, 4, '#3a2416');
    F(x, y, w, 6, '#8a5a3b');
    F(x, y, w, 1, '#b07a4f');
    F(x, y + 5, w, 1, '#5e330f');
    F(x + 3, y + 1, 5, 3, '#e8dcc4');
    F(x + w - 8, y + 1, 4, 4, '#9b2e1b');
  }
  chair(x: number, y: number) {
    this.fill(x, y, 6, 6, '#5e330f');
    this.fill(x + 1, y + 1, 4, 2, '#7a4924');
  }
  plant(x: number, y: number) {
    this.fill(x + 1, y + 6, 5, 4, '#a8613d');
    this.fill(x, y + 2, 7, 4, '#4f9a4a');
    this.fill(x + 2, y, 3, 3, '#6fbf5f');
  }
  lamp(x: number, y: number, on: boolean) {
    this.fill(x + 2, y + 4, 1, 10, '#3a3040');
    this.fill(x, y + 14, 5, 2, '#3a3040');
    this.fill(x - 1, y, 7, 4, on ? '#f4c542' : '#6a6070');
  }
  glow(x: number, y: number, radius: number) {
    const g = this.ctx.createRadialGradient(x, y, 1, x, y, radius);
    g.addColorStop(0, 'rgba(244,197,66,.32)');
    g.addColorStop(1, 'rgba(244,197,66,0)');
    this.ctx.fillStyle = g;
    this.ctx.fillRect(x - radius, y - radius, radius * 2, radius * 2);
  }
  rug(x: number, y: number, w: number, h: number, color: string) {
    const F = this.fill;
    F(x, y, w, h, color);
    F(x + 2, y + 2, w - 4, h - 4, 'rgba(255,255,255,.12)');
    F(x + 3, y + 3, w - 6, h - 6, color);
    for (let i = x + 3; i < x + w - 3; i += 4) {
      F(i, y + 1, 2, 1, '#f1dfd2');
      F(i, y + h - 2, 2, 1, '#f1dfd2');
    }
  }
  window(x: number, y: number) {
    const F = this.fill;
    F(x, y, 16, 11, '#2a1d16');
    F(x + 1, y + 1, 14, 9, '#9fc7e8');
    F(x + 1, y + 6, 14, 4, '#c7e2f2');
    F(x + 8, y + 1, 1, 9, '#2a1d16');
    F(x + 1, y + 5, 14, 1, '#2a1d16');
  }
  armchair(x: number, y: number, color: string) {
    this.fill(x, y, 12, 9, '#3a2416');
    this.fill(x + 1, y + 1, 10, 7, color);
    this.fill(x + 3, y + 3, 6, 4, '#f1dfd2');
  }
  crate(x: number, y: number) {
    const F = this.fill;
    F(x, y, 10, 8, '#6e452c');
    F(x, y, 10, 1, '#9a6a44');
    F(x + 1, y + 3, 8, 1, '#4a2e1f');
    F(x + 4, y, 1, 8, '#4a2e1f');
  }
  trophy(x: number, y: number) {
    const F = this.fill;
    F(x + 1, y, 8, 5, '#f4c542');
    F(x + 3, y + 5, 4, 3, '#d49b35');
    F(x + 1, y + 8, 8, 2, '#5e330f');
  }
  clock(x: number, y: number) {
    const F = this.fill;
    F(x, y, 10, 10, '#3a2416');
    F(x + 1, y + 1, 8, 8, '#f1dfd2');
    F(x + 4, y + 2, 1, 4, '#231a12');
    F(x + 4, y + 5, 3, 1, '#231a12');
  }
  frame(x: number, y: number) {
    const F = this.fill;
    F(x, y, 14, 10, '#d49b35');
    F(x + 1, y + 1, 12, 8, '#3b6e8f');
    F(x + 1, y + 6, 12, 3, '#4f9a4a');
    F(x + 9, y + 2, 2, 2, '#f4c542');
  }
  floor(x: number, y: number, w: number, h: number, a: string, b: string) {
    const F = this.fill;
    F(x, y, w, h, a);
    for (let yy = y; yy < y + h; yy += 4) {
      F(x, yy, w, 1, b);
      const off = ((yy - y) / 4) % 2 ? 10 : 0;
      for (let xx = x + off; xx < x + w; xx += 20) F(xx, yy, 1, Math.min(4, y + h - yy), b);
    }
  }
  walls(r: Rect, wall: string) {
    const F = this.fill;
    F(r.x - 3, r.y - 3, r.w + 6, r.h + 6, '#120c08');
    F(r.x, r.y, r.w, 18, wall);
    F(r.x, r.y + 16, r.w, 2, '#00000044');
    F(r.x, r.y + 18, r.w, 1, '#2a1d16');
  }
  /** 서가가 들어가지 못해 남은 칸: 안뜰 (잔디와 나무). 빈 방처럼 보이지 않게 바깥 공간으로 그림 */
  yard(r: Rect) {
    const F = this.fill;
    F(r.x, r.y, r.w, r.h, '#4f6136');
    for (let yy = r.y; yy < r.y + r.h; yy += 6) for (let xx = r.x + ((yy / 6) % 2 ? 3 : 0); xx < r.x + r.w; xx += 9) F(xx, yy, 2, 1, '#5f7440');
    // 돌길과 나무 두 그루
    F(r.x + r.w / 2 - 6, r.y, 12, r.h, '#8a7a62');
    for (let yy = r.y + 2; yy < r.y + r.h; yy += 8) F(r.x + r.w / 2 - 5, yy, 10, 1, '#6f6150');
    for (const tx of [r.x + 18, r.x + r.w - 30]) {
      F(tx + 4, r.y + r.h / 2 + 2, 4, 10, '#5e3a1e');
      F(tx, r.y + r.h / 2 - 12, 12, 14, '#2f4a24');
      F(tx + 2, r.y + r.h / 2 - 14, 8, 4, '#3d5e2e');
    }
  }
  /** 빈 방: 새로운 도서 아래의 작은 "+" (누르면 새 서가 들이기 · 창고의 서가 다시 배치) */
  plusTile(r: Rect) {
    const F = this.fill;
    F(r.x - 1, r.y - 1, r.w + 2, r.h + 2, '#120c08');
    F(r.x, r.y, r.w, r.h, '#2c241e');
    for (let i = r.x; i < r.x + r.w; i += 4) {
      F(i, r.y, 2, 1, '#7a6a60');
      F(i, r.y + r.h - 1, 2, 1, '#7a6a60');
    }
    for (let j = r.y; j < r.y + r.h; j += 4) {
      F(r.x, j, 1, 2, '#7a6a60');
      F(r.x + r.w - 1, j, 1, 2, '#7a6a60');
    }
    const cx = Math.floor(r.x + r.w / 2);
    const cy = Math.floor(r.y + r.h / 2);
    const arm = Math.min(6, Math.floor(r.w / 2) - 3);
    F(cx - 1, cy - arm, 3, arm * 2 + 1, '#c9b8a0');
    F(cx - arm, cy - 1, arm * 2 + 1, 3, '#c9b8a0');
  }
  glyph(x: number, y: number, rows: string[], color: string) {
    rows.forEach((row, j) => {
      for (let i = 0; i < row.length; i++) if (row[i] === '#') this.fill(x + i, y + j, 1, 1, color);
    });
  }
}
