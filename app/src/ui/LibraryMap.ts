import { SCREEN_TEXT, SHELF_KINDS } from '../config';
import type { GrowthKeeper } from '../domain/GrowthKeeper';
import { LibraryLookup } from '../domain/LibraryLookup';
import type { Library } from '../domain/model';
import type { ShelfRooms } from '../domain/ShelfRooms';

interface Rect {
  x: number;
  y: number;
  w: number;
  h: number;
}

/** 지도에서 누른 곳: 서가 방 · 빈 자리(창고) · 빈 방(새 서가 들이기) · 새로운 도서 방 · 소냐 폴더 책상 */
export type MapSpot = { kind: 'shelf'; shelfId: string } | { kind: 'storage' } | { kind: 'emptyRoom' } | { kind: 'newBooks' } | { kind: 'folder' } | null;

/**
 * 도서관 지도 (캔버스, 384×232 픽셀을 키워서 그림).
 * 방 자리는 서가 순서대로 정해져 있고, 창고에 보관한 서가의 자리는 "빈 자리"로 남습니다.
 * 뼈대 단계: 방 · 빈 방 · 새로운 도서 방 · 사서 자리만. v2의 가구 · 걷는 사서는 다음 단계에 옮깁니다.
 */
export class LibraryMap {
  static readonly width = 384;
  /** 서가 방은 한 줄에 3칸씩. 방 수(ShelfRooms.roomCount)가 늘면 줄이 늘고 지도도 길어집니다 */
  private static readonly roomsPerRow = 3;
  private static readonly roomRowHeight = 108;
  private static readonly bottomAreaHeight = 112;

  constructor(
    private readonly growth: GrowthKeeper,
    private readonly shelfRooms: ShelfRooms,
  ) {}

  /** 지도 높이: 서가 방 줄 수 + 아래쪽(새로운 도서 방 · 사서 자리 · 소냐 폴더 책상) */
  height(library: Library): number {
    return 12 + this.roomRows(library) * LibraryMap.roomRowHeight + LibraryMap.bottomAreaHeight;
  }

  private roomRows(library: Library): number {
    return Math.ceil(this.shelfRooms.roomCount(library) / LibraryMap.roomsPerRow);
  }

  private shelfRoomSlots(library: Library): Rect[] {
    return Array.from({ length: this.shelfRooms.roomCount(library) }, (_, index) => ({
      x: 12 + (index % LibraryMap.roomsPerRow) * 124,
      y: 12 + Math.floor(index / LibraryMap.roomsPerRow) * LibraryMap.roomRowHeight,
      w: 112,
      h: 96,
    }));
  }

  private newBooksRoom(library: Library): Rect {
    return { x: 12, y: 12 + this.roomRows(library) * LibraryMap.roomRowHeight, w: 150, h: 96 };
  }

  private folderDesk(library: Library): Rect {
    return { x: 300, y: this.newBooksRoom(library).y + 26, w: 60, h: 40 };
  }

  /** 지도 좌표(x, y)에 무엇이 있는지 */
  spotAt(library: Library, x: number, y: number): MapSpot {
    const contains = (r: Rect) => x >= r.x && x < r.x + r.w && y >= r.y && y < r.y + r.h;
    const slotIndex = this.shelfRoomSlots(library).findIndex(contains);
    if (slotIndex >= 0) {
      const shelf = this.shelvesOnMap(library)[slotIndex];
      if (!shelf) return { kind: 'emptyRoom' }; // 아직 서가가 없는 방 → 새 서가 들이기
      return shelf.stored ? { kind: 'storage' } : { kind: 'shelf', shelfId: shelf.id }; // 창고에 보관한 서가의 빈 자리 → 다시 배치하기
    }
    if (contains(this.newBooksRoom(library))) return { kind: 'newBooks' };
    if (contains(this.folderDesk(library))) return { kind: 'folder' };
    return null;
  }

  paint(ctx: CanvasRenderingContext2D, library: Library): void {
    const fill = (x: number, y: number, w: number, h: number, color: string) => {
      ctx.fillStyle = color;
      ctx.fillRect(x, y, w, h);
    };
    // 바닥: 체크무늬 나무 바닥
    const mapHeight = this.height(library);
    fill(0, 0, LibraryMap.width, mapHeight, '#2a1e14');
    for (let y = 0; y < mapHeight; y += 8) for (let x = (y / 8) % 2 ? 4 : 0; x < LibraryMap.width; x += 8) fill(x, y, 4, 4, '#2f2218');
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';

    const shelves = this.shelvesOnMap(library);
    this.shelfRoomSlots(library).forEach((room, index) => {
      const shelf = shelves[index];
      if (!shelf || shelf.stored) {
        fill(room.x, room.y, room.w, room.h, '#1f1710');
        fill(room.x + 2, room.y + 2, room.w - 4, room.h - 4, '#241a12');
        this.label(ctx, shelf ? '빈 자리' : '+ 빈 방', room.x + room.w / 2, room.y + room.h / 2, '#9f8d83');
        return;
      }
      const kind = SHELF_KINDS[shelf.kind];
      const stage = this.growth.shelfStageFor(this.growth.stampsOnShelf(library, shelf.id).length);
      fill(room.x, room.y, room.w, room.h, kind?.wallColor ?? '#4a3a2c');
      fill(room.x + 4, room.y + 28, room.w - 8, room.h - 32, '#6b4a2e');
      fill(room.x + 16, room.y + 44, room.w - 32, room.h - 56, kind?.rugColor ?? '#6b4a2e');
      // 책꽂이: 단계마다 하나씩 늘어남 (줄어들지 않음)
      for (let bookcase = 0; bookcase <= stage; bookcase++) {
        fill(room.x + 8 + bookcase * 24, room.y + 6, 20, 20, '#5e330f');
        for (let spine = 0; spine < 4; spine++) fill(room.x + 10 + bookcase * 24 + spine * 4, room.y + 9, 3, 14, ['#c9822b', '#2d694d', '#9b2e1b', '#3b6e8f'][spine]);
      }
      // 불 꺼진 서가: 어둡게 덮기만 함 (책 · 단계는 그대로)
      if (!this.growth.isShelfLit(library, shelf.id)) fill(room.x, room.y, room.w, room.h, 'rgba(6,4,12,.62)');
      this.label(ctx, `${shelf.name}  LV.${stage + 1}`, room.x + room.w / 2, room.y + room.h - 10, '#fff8f5');
    });

    const n = this.newBooksRoom(library);
    fill(n.x, n.y, n.w, n.h, '#3a2a1c');
    fill(n.x + 4, n.y + 4, n.w - 8, n.h - 8, '#4a3624');
    this.label(ctx, `${SCREEN_TEXT.newBooks} (${LibraryLookup.itemsWaitingInNewBooks(library).length})`, n.x + n.w / 2, n.y + n.h - 10, '#fff1c9');

    // 사서 자리
    const librarianY = n.y + 42;
    fill(214, librarianY, 12, 16, '#d49b35');
    fill(216, librarianY - 8, 8, 8, '#f1c9a5');
    this.label(ctx, library.librarianName, 220, librarianY + 26, '#fff1c9');

    const d = this.folderDesk(library);
    fill(d.x, d.y, d.w, d.h, '#5e330f');
    this.label(ctx, SCREEN_TEXT.soniaFolder, d.x + d.w / 2, d.y + d.h + 8, '#f1dfd2');
  }

  /** 지도에 자리를 받는 서가 (앞에서부터 방 수만큼) */
  private shelvesOnMap(library: Library) {
    return library.shelves.slice(0, this.shelfRooms.roomCount(library));
  }

  private label(ctx: CanvasRenderingContext2D, text: string, x: number, y: number, color: string) {
    ctx.font = '8px Galmuri11, sans-serif';
    const w = ctx.measureText(text).width + 8;
    ctx.fillStyle = 'rgba(18,12,8,.78)';
    ctx.fillRect(Math.round(x - w / 2), Math.round(y - 6), Math.round(w), 12);
    ctx.fillStyle = color;
    ctx.fillText(text, x, y + 0.5);
  }
}
