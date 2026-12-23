import { SCREEN_TEXT, SHELF_KINDS } from '../config';
import type { GrowthKeeper } from '../domain/GrowthKeeper';
import { LibraryLookup } from '../domain/LibraryLookup';
import type { Library, Shelf } from '../domain/model';
import type { ShelfRooms } from '../domain/ShelfRooms';

export interface Rect {
  x: number;
  y: number;
  w: number;
  h: number;
}
export type Point = [number, number];

/** 지도에서 누른 곳: 서가 방 · 빈 자리(창고) · 빈 방(새 서가 들이기) · 새로운 도서 방 · 소냐 폴더 방 · 사서 책상 · 오늘 추천 책상 */
export type MapSpot =
  | { kind: 'shelf'; shelfId: string }
  | { kind: 'storage' }
  | { kind: 'emptyRoom' }
  | { kind: 'newBooks' }
  | { kind: 'folder' }
  | { kind: 'librarian' }
  | { kind: 'recommendations' }
  | null;

/** 사서가 걸어갈 수 있는 곳 */
export type WalkTarget = { kind: 'desk' } | { kind: 'newBooks' } | { kind: 'folder' } | { kind: 'shelf'; shelfId: string } | { kind: 'room'; index: number };

/** 그림 한 장 위에 칠하는 도구 (1칸 = 지도 1픽셀) */
type Fill = (x: number, y: number, w: number, h: number, color: string) => void;

const BOOK_COLORS = ['#2d694d', '#e8dcc4', '#3b6e8f', '#d49b35', '#6b8f5e', '#9b2e1b', '#7a5aa0', '#c9822b'];

/**
 * 도서관 지도 (캔버스, 384 × 지도 높이 픽셀을 키워서 그림). 프로토타입 v2의 픽셀 그림을 옮겨 왔습니다.
 *
 * 배치 (방 6칸일 때):
 *   [서가 1] [서가 2] [서가 3]
 *   [서가 4] [  로비: 사서 책상 · 오늘 추천  ] [새로운 도서]
 *   [서가 5] [서가 6] [소냐 폴더]
 * 방이 6칸보다 늘면(C 단계, 사서의 새 서가 제안) 아래로 3칸씩 줄이 늘고 지도도 길어집니다.
 *
 * 서가 방은 단계(도장 수)에 따라 가구가 늘어납니다. 줄어드는 그림은 없습니다 (성장 규칙).
 *   LV.1 작은 책꽂이: 책꽂이 하나와 상자 두 개
 *   LV.2 책장: 책장 줄 · 창문 · 깔개 · 책상과 의자
 *   LV.3 이름표와 조명: 책장이 더 늘고 이름표 · 스탠드 조명 · 화분 · 옆 책장
 *   LV.4 열람 코너: 안락의자와 독서등
 * 불 꺼진 서가는 어둡게 덮고 달 모양만 띄웁니다 (책 · 단계는 그대로).
 *
 * 이 클래스는 "그리기"와 "어디를 눌렀나 · 어디로 걸어가나"만 압니다. 걷는 사서의 상태는 LibrarianWalker에 있습니다.
 */
export class LibraryMap {
  static readonly width = 384;
  private static readonly columnX = [8, 136, 256];
  private static readonly columnW = [120, 112, 120];
  private static readonly topRowY = 8;
  private static readonly topRowH = 84;
  private static readonly middleRowY = 104;
  private static readonly middleRowH = 120;
  private static readonly lowerRowH = 84;
  private static readonly rowGap = 12;

  /** 사서가 서 있는 책상 뒤 자리 */
  static readonly librarianHome: Point = [190, 132];
  private static readonly hall: Rect = { x: 120, y: 104, w: 140, h: 120 };
  private static readonly newBooksRoom: Rect = { x: 272, y: 104, w: 104, h: 120 };
  private static readonly desk: Point = [190, 150];

  constructor(
    private readonly growth: GrowthKeeper,
    private readonly shelfRooms: ShelfRooms,
  ) {}

  // ── 자리 계산 ─────────────────────────────────────────────

  /** 서가 방 자리 (앞에서부터: 위 줄 3칸 → 왼쪽 가운데 1칸 → 아래 줄 2칸 → 그 아래 3칸씩) */
  roomSlots(library: Library): Rect[] {
    const count = this.shelfRooms.roomCount(library);
    const slots: Rect[] = [];
    for (let index = 0; index < count; index++) {
      if (index < 3) slots.push({ x: LibraryMap.columnX[index], y: LibraryMap.topRowY, w: LibraryMap.columnW[index], h: LibraryMap.topRowH });
      else if (index === 3) slots.push({ x: 8, y: LibraryMap.middleRowY, w: 100, h: LibraryMap.middleRowH });
      else {
        // 아래 줄: 4·5번은 소냐 폴더 방 옆 두 칸, 6번부터는 그 아래 줄마다 3칸
        const lowerIndex = index - 4;
        const row = lowerIndex < 2 ? 0 : 1 + Math.floor((lowerIndex - 2) / 3);
        const column = lowerIndex < 2 ? lowerIndex : (lowerIndex - 2) % 3;
        slots.push({ x: LibraryMap.columnX[column], y: this.lowerRowY(row), w: LibraryMap.columnW[column], h: LibraryMap.lowerRowH });
      }
    }
    return slots;
  }

  private lowerRowY(row: number): number {
    return LibraryMap.middleRowY + LibraryMap.middleRowH + LibraryMap.rowGap + row * (LibraryMap.lowerRowH + LibraryMap.rowGap);
  }

  private lowerRowCount(library: Library): number {
    const extra = Math.max(0, this.shelfRooms.roomCount(library) - 6);
    return 1 + Math.ceil(extra / 3);
  }

  /** 소냐 폴더 방: 아래 첫 줄 오른쪽 칸 */
  private folderRoom(): Rect {
    return { x: LibraryMap.columnX[2], y: this.lowerRowY(0), w: LibraryMap.columnW[2], h: LibraryMap.lowerRowH };
  }

  height(library: Library): number {
    return this.lowerRowY(this.lowerRowCount(library) - 1) + LibraryMap.lowerRowH + 8;
  }

  /** 지도에 자리를 받는 서가 (앞에서부터 방 수만큼) */
  shelvesOnMap(library: Library): Shelf[] {
    return library.shelves.slice(0, this.shelfRooms.roomCount(library));
  }

  /** 걸어갈 곳의 방 (반짝임 · 테두리를 그릴 자리) */
  roomOf(library: Library, target: WalkTarget): Rect | null {
    if (target.kind === 'desk') return LibraryMap.hall;
    if (target.kind === 'newBooks') return LibraryMap.newBooksRoom;
    if (target.kind === 'folder') return this.folderRoom();
    const index = target.kind === 'room' ? target.index : this.shelvesOnMap(library).findIndex((shelf) => shelf.id === target.shelfId);
    return this.roomSlots(library)[index] ?? null;
  }

  /**
   * 책상에서 target까지 걸어갈 길 (복도를 따라 꺾어 가는 점들).
   * 로비 왼쪽 문 → 세로 복도(x=114) → 가로 복도 → 방 문 → 방 안, 오른쪽 방은 로비 오른쪽 문(x=266)으로.
   */
  routeFromDesk(library: Library, target: WalkTarget): Point[] {
    if (target.kind === 'desk') return [];
    const leftExit: Point[] = [[160, 132], [160, 170], [114, 170]];
    const rightExit: Point[] = [[222, 132], [222, 170], [266, 170]];
    if (target.kind === 'newBooks') return [...rightExit, [280, 170], [318, 186]];
    const room = this.roomOf(library, target);
    if (!room) return [];
    const doorX = Math.round(room.x + room.w / 2);
    if (room.y === LibraryMap.topRowY) return [...leftExit, [114, 98], [doorX, 98], [doorX, room.y + room.h - 4], [doorX, room.y + 58]];
    if (room.y === LibraryMap.middleRowY) return [...leftExit, [104, 170], [58, 180]];
    // 아래 줄: 방 바로 위 복도까지 내려가서 들어감 (오른쪽 칸은 로비 오른쪽 문으로)
    const corridorY = room.y - 6;
    const exit = room.x >= LibraryMap.columnX[2] ? rightExit : leftExit;
    const corridorX = exit[2][0];
    return [...exit, [corridorX, corridorY], [doorX, corridorY], [doorX, room.y + 50]];
  }

  /** 지도 좌표(x, y)에 무엇이 있는지 */
  spotAt(library: Library, x: number, y: number): MapSpot {
    const contains = (r: Rect) => x >= r.x && x < r.x + r.w && y >= r.y && y < r.y + r.h;
    const slotIndex = this.roomSlots(library).findIndex(contains);
    if (slotIndex >= 0) {
      const shelf = this.shelvesOnMap(library)[slotIndex];
      if (!shelf) return { kind: 'emptyRoom' }; // 아직 서가가 없는 방 → 새 서가 들이기
      return shelf.stored ? { kind: 'storage' } : { kind: 'shelf', shelfId: shelf.id }; // 창고에 보관한 서가의 빈 자리 → 다시 배치하기
    }
    if (contains(LibraryMap.newBooksRoom)) return { kind: 'newBooks' };
    if (contains(this.folderRoom())) return { kind: 'folder' };
    const hall = LibraryMap.hall;
    if (contains(hall)) {
      // 로비 왼쪽 아래 책상 = 오늘 추천, 나머지(사서 책상 둘레) = 사서에게 맡기기
      if (x < hall.x + 50 && y > hall.y + hall.h - 40) return { kind: 'recommendations' };
      if (x > hall.x + hall.w - 50 && y > hall.y + hall.h - 40) return { kind: 'folder' };
      return { kind: 'librarian' };
    }
    return null;
  }

  // ── 그리기 ───────────────────────────────────────────────

  /** 움직이지 않는 부분 (방 · 가구 · 이름표). 도서관이 바뀔 때만 다시 그립니다 */
  paint(ctx: CanvasRenderingContext2D, library: Library): void {
    const fill: Fill = (x, y, w, h, color) => {
      ctx.fillStyle = color;
      ctx.fillRect(Math.floor(x), Math.floor(y), Math.floor(w), Math.floor(h));
    };
    const pieces = new Furniture(fill, ctx);
    const mapHeight = this.height(library);
    fill(0, 0, LibraryMap.width, mapHeight, '#120c08');
    this.paintCorridors(pieces, library);

    const shelves = this.shelvesOnMap(library);
    this.roomSlots(library).forEach((room, index) => {
      const shelf = shelves[index];
      if (!shelf) return pieces.emptyRoom(room, true);
      if (shelf.stored) return pieces.emptyRoom(room, false);
      this.paintShelfRoom(pieces, library, shelf, room);
    });
    this.paintHall(pieces, library);
    this.paintNewBooksRoom(pieces, library);
    this.paintFolderRoom(pieces);
    this.paintDoors(pieces, library);
    this.paintLabels(ctx, library);
  }

  private paintCorridors(p: Furniture, library: Library) {
    const bottom = this.height(library) - 8;
    p.floor(4, 94, 376, 8, '#6b4a33', '#5c3f2b');
    p.floor(110, 102, 8, bottom - 102, '#6b4a33', '#5c3f2b');
    p.floor(262, 102, 8, bottom - 102, '#6b4a33', '#5c3f2b');
    for (let row = 0; row < this.lowerRowCount(library); row++) p.floor(4, this.lowerRowY(row) - 10, 376, 8, '#6b4a33', '#5c3f2b');
  }

  private paintDoors(p: Furniture, library: Library) {
    // 방과 복도 사이 문턱 (복도 바닥으로 이어 그림)
    this.roomSlots(library).forEach((room) => {
      const doorX = Math.round(room.x + room.w / 2) - 6;
      if (room.y === LibraryMap.topRowY) p.floor(doorX, room.y + room.h, 12, 4, '#6b4a33', '#5c3f2b');
      else if (room.y === LibraryMap.middleRowY) p.floor(room.x + room.w, 164, 4, 12, '#6b4a33', '#5c3f2b');
      else p.floor(doorX, room.y - 3, 12, 4, '#6b4a33', '#5c3f2b');
    });
    const folder = this.folderRoom();
    p.floor(folder.x + folder.w / 2 - 6, folder.y - 3, 12, 4, '#6b4a33', '#5c3f2b');
    p.floor(116, 164, 4, 12, '#6b4a33', '#5c3f2b');
    p.floor(260, 164, 4, 12, '#6b4a33', '#5c3f2b');
    p.floor(268, 164, 4, 12, '#6b4a33', '#5c3f2b');
  }

  private paintShelfRoom(p: Furniture, library: Library, shelf: Shelf, r: Rect) {
    const kind = SHELF_KINDS[shelf.kind];
    const stage = this.growth.shelfStageFor(this.growth.stampsOnShelf(library, shelf.id).length);
    const lit = this.growth.isShelfLit(library, shelf.id);
    const seed = [...shelf.id].reduce((sum, ch) => sum + ch.charCodeAt(0), 0);
    p.walls(r, kind?.wallColor ?? '#4a3a2c');
    p.floor(r.x, r.y + 18, r.w, r.h - 18, '#8a5e3e', '#7a5236');
    const left = r.x + 6;
    const center = r.x + r.w / 2;
    // 서가에 꽂힌 책 수만큼 책꽂이가 채워져 보이게 (단계가 같아도 책이 늘면 조금씩 달라짐)
    const shelvedBooks = library.items.filter((item) => item.shelfId === shelf.id && item.where === 'shelf').length;
    if (stage >= 1) p.window(r.x + r.w - 22, r.y + 3);
    if (stage === 0) {
      // 막 생긴 서가: 작은 책꽂이 · 작은 깔개와 의자 하나 · 풀지 않은 상자 (도장이 모이면 가구가 들어옴)
      p.bookcase(left, r.y + 6, 26, 8, seed, Math.min(1, 0.3 + shelvedBooks * 0.15));
      p.rug(center - 16, r.y + 40, 32, 16, kind?.rugColor ?? '#6b4a2e');
      p.chair(center - 3, r.y + 44);
      p.fill(center + 8, r.y + 30, 3, 4, '#f1dfd2');
      p.fill(center + 9, r.y + 28, 1, 2, '#f4c542');
      p.crate(left + 6, r.y + r.h - 18);
      p.crate(left + 18, r.y + r.h - 14);
      if (shelvedBooks > 2) p.bookPile(left + 34, r.y + r.h - 16, Math.min(4, shelvedBooks - 2));
    } else {
      const cases = Math.min(stage >= 2 ? 5 : 3, Math.floor((r.w - 30) / 19));
      for (let i = 0; i < cases; i++) p.bookcase(left + i * 19, r.y + 3, 18, 24, i * 13 + seed, 1);
      const rugH = stage >= 2 ? 30 : 22;
      p.rug(center - 22, r.y + 40, 44, Math.min(rugH, r.h - 46), kind?.rugColor ?? '#6b4a2e');
      p.table(center - 12, r.y + 48, 24);
      p.chair(center - 16, r.y + 58);
      p.chair(center + 10, r.y + 58);
      if (stage >= 2) {
        p.bookcase(r.x + 3, r.y + 34, 10, Math.min(30, r.h - 40), 99 + seed, 1);
        p.plant(r.x + r.w - 12, r.y + r.h - 12);
        p.lamp(r.x + r.w - 14, r.y + 28, lit);
        if (lit) p.glow(r.x + r.w - 11, r.y + 34, 26);
        // 이름표: 서가 색 띠
        p.fill(center - 14, r.y + 1, 28, 6, '#120c08');
        p.fill(center - 13, r.y + 2, 26, 4, '#f1dfd2');
        p.fill(center - 9, r.y + 3, 18, 2, kind?.color ?? '#5e330f');
      }
      if (stage >= 3) {
        p.armchair(r.x + 16, r.y + r.h - 16, '#9b2e1b');
        p.lamp(r.x + 32, r.y + r.h - 26, lit);
        if (lit) p.glow(r.x + 34, r.y + r.h - 20, 22);
      }
      if (stage >= 4) p.trophy(r.x + r.w - 30, r.y + r.h - 16);
    }
    if (!lit) {
      p.fill(r.x, r.y, r.w, r.h, 'rgba(6,4,12,.66)');
      p.glyph(r.x + r.w - 16, r.y + 5, ['.##..', '#....', '#....', '#....', '.##..'], '#e8e0f0');
    }
  }

  private paintHall(p: Furniture, library: Library) {
    const r = LibraryMap.hall;
    p.walls(r, '#5e4a3a');
    p.floor(r.x, r.y + 18, r.w, r.h - 18, '#c9b8a0', '#b8a68e');
    for (let yy = r.y + 18; yy < r.y + r.h; yy += 8) for (let xx = r.x + ((yy / 8) % 2 ? 8 : 0); xx < r.x + r.w; xx += 16) p.fill(xx, yy, 8, Math.min(8, r.y + r.h - yy), '#dccbb2');
    p.bookcase(r.x + 6, r.y + 2, 18, 24, 7, 1);
    p.bookcase(r.x + r.w - 24, r.y + 2, 18, 24, 9, 1);
    // 도서관 LV에 따라 로비가 꾸며짐: LV.2 시계, LV.3 액자, LV.4 샹들리에 불빛
    const libraryLevel = this.growth.libraryLevelFor(library.stamps.length);
    if (libraryLevel >= 1) p.clock(r.x + 34, r.y + 4);
    if (libraryLevel >= 2) p.frame(r.x + r.w - 44, r.y + 4);
    if (libraryLevel >= 3) p.glow(r.x + r.w / 2, r.y + 26, 34);
    p.rug(r.x + r.w / 2 - 26, r.y + 32, 52, 26, '#7a1606');
    const [dx, dy] = LibraryMap.desk;
    p.fill(dx - 22, dy - 14, 44, 4, '#b07a4f');
    p.fill(dx - 22, dy - 10, 44, 8, '#5e330f');
    p.fill(dx - 16, dy - 17, 6, 3, '#e8dcc4');
    p.fill(dx + 10, dy - 18, 6, 4, '#2d694d');
    p.fill(dx - 2, dy - 18, 3, 5, '#d49b35'); // 도장
    // 왼쪽 아래 책상 = 오늘 추천 (추천한 수만큼 책이 펼쳐져 있음)
    p.table(r.x + 12, r.y + r.h - 30, 30);
    library.recommendations.picks.slice(0, 3).forEach((_, i) => p.fill(r.x + 15 + i * 8, r.y + r.h - 34, 6, 4, i % 2 ? '#e8dcc4' : '#f1dfd2'));
    p.chair(r.x + 14, r.y + r.h - 20);
    p.chair(r.x + 34, r.y + r.h - 20);
    p.plant(r.x + 4, r.y + r.h - 12);
    p.plant(r.x + r.w - 11, r.y + r.h - 12);
    p.fill(r.x + r.w / 2 - 10, r.y + r.h - 3, 20, 3, '#3a2416');
  }

  private paintNewBooksRoom(p: Furniture, library: Library) {
    const r = LibraryMap.newBooksRoom;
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
    p.bookcase(r.x + 6, r.y + 22, 10, 24, 41, 1);
  }

  private paintFolderRoom(p: Furniture) {
    const r = this.folderRoom();
    p.walls(r, '#3f4a55');
    p.floor(r.x, r.y + 18, r.w, r.h - 18, '#7a6a58', '#6a5a4a');
    // 파일 서랍장 · 컴퓨터 책상: 내 마크다운 파일이 사는 방
    for (let i = 0; i < 3; i++) {
      p.fill(r.x + 8 + i * 14, r.y + 4, 12, 22, '#2a2a30');
      for (let d = 0; d < 3; d++) {
        p.fill(r.x + 9 + i * 14, r.y + 5 + d * 7, 10, 6, '#5a6470');
        p.fill(r.x + 13 + i * 14, r.y + 7 + d * 7, 2, 1, '#c9ccd2');
      }
    }
    p.window(r.x + r.w - 22, r.y + 3);
    p.table(r.x + r.w / 2 - 10, r.y + 44, 32);
    p.fill(r.x + r.w / 2, r.y + 36, 14, 10, '#3a3040');
    p.fill(r.x + r.w / 2 + 1, r.y + 37, 12, 7, '#9fc7e8');
    p.fill(r.x + r.w / 2 + 3, r.y + 39, 6, 1, '#2d694d');
    p.fill(r.x + r.w / 2 + 3, r.y + 41, 4, 1, '#2d694d');
    p.chair(r.x + r.w / 2 + 2, r.y + 56);
    p.plant(r.x + 6, r.y + r.h - 12);
  }

  private paintLabels(ctx: CanvasRenderingContext2D, library: Library) {
    const shelves = this.shelvesOnMap(library);
    this.roomSlots(library).forEach((room, index) => {
      const shelf = shelves[index];
      if (!shelf) return this.label(ctx, '+ 빈 방', room.x + room.w / 2, room.y + room.h / 2 + 14, '#c9b8a0', 'rgba(18,12,8,.7)');
      if (shelf.stored) return this.label(ctx, '빈 자리 · 창고', room.x + room.w / 2, room.y + room.h / 2 + 14, '#c9b8a0', 'rgba(18,12,8,.7)');
      const stage = this.growth.shelfStageFor(this.growth.stampsOnShelf(library, shelf.id).length);
      const lit = this.growth.isShelfLit(library, shelf.id);
      this.label(ctx, `${shelf.name}${lit ? '' : ' · 불 꺼짐'}  LV.${stage + 1}`, room.x + room.w / 2, room.y + room.h - 9, lit ? '#231a12' : '#c9b8a0', lit ? '#fff8f0' : 'rgba(18,12,8,.8)');
    });
    const hall = LibraryMap.hall;
    this.label(ctx, `! 사서 ${library.librarianName}`, LibraryMap.desk[0], LibraryMap.desk[1] + 6, '#231a12', '#d49b35');
    this.label(ctx, `오늘 추천 · ${library.recommendations.picks.length}`, hall.x + 27, hall.y + hall.h - 10, '#fff8f0', '#2d694d');
    const n = LibraryMap.newBooksRoom;
    this.label(ctx, `${SCREEN_TEXT.newBooks} (${LibraryLookup.itemsWaitingInNewBooks(library).length})`, n.x + n.w / 2, n.y + n.h - 10, '#231a12', '#d49b35');
    const f = this.folderRoom();
    this.label(ctx, SCREEN_TEXT.soniaFolder, f.x + f.w / 2, f.y + f.h - 9, '#231a12', '#fff8f0');
  }

  private label(ctx: CanvasRenderingContext2D, text: string, x: number, y: number, color: string, background: string) {
    ctx.font = '8px Galmuri11, sans-serif';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    const w = Math.round(ctx.measureText(text).width + 8);
    const left = Math.round(x - w / 2);
    ctx.fillStyle = '#120c08';
    ctx.fillRect(left - 1, Math.round(y - 7), w + 2, 14);
    ctx.fillStyle = background;
    ctx.fillRect(left, Math.round(y - 6), w, 12);
    ctx.fillStyle = color;
    ctx.fillText(text, x, y + 0.5);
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
  /** 빈 방(새 서가를 들일 수 있음)은 자물쇠 대신 "+" 표시, 창고에 보관한 자리는 상자만 */
  emptyRoom(r: Rect, canAddShelf: boolean) {
    const F = this.fill;
    F(r.x - 3, r.y - 3, r.w + 6, r.h + 6, '#120c08');
    this.floor(r.x, r.y, r.w, r.h, '#2c241e', '#252019');
    for (let i = r.x; i < r.x + r.w; i += 6) {
      F(i, r.y, 3, 1, '#5a4a40');
      F(i, r.y + r.h - 1, 3, 1, '#5a4a40');
    }
    const cx = r.x + r.w / 2;
    const cy = r.y + r.h / 2 - 8;
    if (canAddShelf) {
      F(cx - 1, cy - 6, 3, 13, '#7a6a60');
      F(cx - 6, cy - 1, 13, 3, '#7a6a60');
    } else {
      this.crate(cx - 12, cy - 2);
      this.crate(cx + 2, cy + 1);
    }
  }
  glyph(x: number, y: number, rows: string[], color: string) {
    rows.forEach((row, j) => {
      for (let i = 0; i < row.length; i++) if (row[i] === '#') this.fill(x + i, y + j, 1, 1, color);
    });
  }
}
