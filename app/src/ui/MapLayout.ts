/**
 * 도서관 지도의 자리 배치 (V2, 12/23 기획자 결정). 브라우저 API를 모르는 순수 계산이라 시험으로 확인합니다.
 *
 * 지도는 가로로 긴 직사각형이고 지도 칸에 꼭 맞습니다 (12/23 기획자 요청: 스크롤 없이).
 * 가로는 늘 840이고, 세로는 화면의 지도 칸 비율에 따라 정해집니다(height, 366 이상). 세로가 길어지면
 * 서가 두 줄이 그만큼 키가 커지고, 왼쪽 칸은 소냐 폴더 · 로비 자리는 그대로 두고 새로운 도서 방이 길어집니다
 * (사서가 서 있는 로비 자리가 바뀌지 않게).
 * 서가 방은 정해진 px을 차지하지 않고, 서가 영역을 평수(무게)만큼 나눠 씁니다.
 * 그래서 LV이 높은 서가는 넓게, 낮은 서가는 좁게 보이고, 한 서가가 넓어지면 다른 서가가 그만큼 좁아집니다.
 *
 *   ┌────────┐║┌──────────────┬──────┬────────┐  [+]
 *   │소냐 폴더│║│   3평 서가    │ 1평  │  2평   │  [+]
 *   ├────────┤║├──────────────┴──────┴────────┤
 *   │ 로비   │═══════════ 가운데 복도 ═══════════║
 *   ├────────┤║├────────┬───────────────────────┤
 *   │새로운도서│║│  1평    │        4평 서가        │
 *   └────────┘║└────────┴───────────────────────┘
 *
 * - 왼쪽 칸: 소냐 폴더 · 로비(사서 책상) · 새로운 도서가 위에서 아래로. 자리가 바뀌지 않습니다.
 * - 서가는 2줄. 만든 순서를 지키면서 두 줄의 무게가 가장 비슷해지는 곳에서 나눕니다.
 *   서가가 하나뿐이면 두 줄을 다 쓰는 큰 방 하나가 됩니다.
 * - 빈 방(새 서가를 들일 자리)은 오른쪽 끝의 작은 "+"로 세로로 쌓습니다.
 */

export interface Rect {
  x: number;
  y: number;
  w: number;
  h: number;
}
export type Point = [number, number];

/** 배치할 서가 하나: id와 무게(평수가 클수록 무거움 = 넓게) */
export interface RoomRequest {
  id: string;
  weight: number;
}

export interface Layout {
  width: number;
  height: number;
  /** 서가 영역의 오른쪽 끝 x */
  buildingRight: number;
  /** 서가 id → 방 */
  rooms: Map<string, Rect>;
  /** 서가가 하나도 없을 때 서가 영역을 채우는 안뜰 */
  yards: Rect[];
  /** 빈 방 (지도 오른쪽의 작은 "+") */
  plusTiles: Rect[];
}

export class MapLayout {
  /** 지도 가로 (늘 같음). 세로는 인스턴스마다 (지도 칸 비율에 맞춤) */
  /**
   * 지도 1칸 = 그림 1픽셀 (12/23 기획자 요청: 에셋 크기가 중구난방이지 않게 지도 전체를 한 배율로).
   * 화면에서 1칸이 늘 같은 정수 개의 기기 픽셀이 되도록(gridFor) 지도 칸 크기에서 가로 · 세로 칸 수를 정합니다.
   * 그래서 방 · 가구 · 소품 · 사서가 모두 같은 크기의 픽셀로 보이고, 흐려지지 않습니다.
   */
  static readonly cssPixelsPerCell = 2;
  static readonly minWidth = 420;
  /** 세로의 가장 작은 값: 왼쪽 칸 세 방이 다 들어가는 높이 */
  /** 세로의 가장 작은 값: 왼쪽 칸 세 방(90)이 다 들어가는 높이. 흔한 노트북 화면에서 1칸 = 2 css px가 되도록 작게 잡음 */
  static readonly minHeight = 306;
  static readonly margin = 8;
  static readonly gap = 10;
  /** 왼쪽 칸 (소냐 폴더 · 로비 · 새로운 도서) */
  static readonly coreWidth = 120;
  static readonly coreHeight = 90;
  /** 왼쪽 칸과 서가 사이의 세로 복도 가운데 x */
  static readonly leftCorridorX = MapLayout.margin + MapLayout.coreWidth + 8;
  static readonly shelfLeft = MapLayout.margin + MapLayout.coreWidth + 16;
  /** 한 줄에 놓는 서가 수의 한계 (12/24: 방이 8칸까지 늘어나므로). 넘으면 방이 이름표도 못 담게 좁아짐 */
  static readonly maxRoomsPerRow = 4;
  /** 방의 가장 좁은 폭: 테마의 첫 소품(책상)이 들어가는 폭. 넓은 서가가 옆에 있어도 이보다 좁아지지 않음 */
  static readonly minRoomWidth = 66;
  static readonly plusSize = 22;
  static readonly plusGap = 6;
  /** 서가 영역 오른쪽 끝 ("+" 띠와 오른쪽 세로 복도를 뺀 자리) */
  static readonly shelfTop = MapLayout.margin;

  static readonly folderRoom: Rect = MapLayout.coreCell(0);
  static readonly lobby: Rect = MapLayout.coreCell(1);

  // ── 지도 크기에 따라 달라지는 자리 ──────────────────────────
  readonly width: number;
  readonly height: number;
  /** 서가 영역 오른쪽 끝 · 그 앞 세로 복도 ("+" 칸 앞) */
  readonly shelfRight: number;
  readonly rightCorridorX: number;
  readonly shelfBottom: number;
  /** 서가 한 줄의 높이 (두 줄 사이 복도 12) */
  readonly rowHeight: number;
  readonly middleCorridorY: number;
  /** 새로운 도서 방: 왼쪽 칸 맨 아래, 지도 아래 끝까지 */
  readonly newBooksRoom: Rect;

  constructor(width: number = 840, height: number = MapLayout.minHeight) {
    this.width = Math.max(MapLayout.minWidth, Math.round(width));
    this.height = Math.max(MapLayout.minHeight, Math.round(height));
    this.shelfRight = this.width - MapLayout.margin - MapLayout.plusSize - 16;
    this.rightCorridorX = this.shelfRight + 6;
    this.shelfBottom = this.height - MapLayout.margin;
    this.rowHeight = Math.floor((this.shelfBottom - MapLayout.shelfTop - 12) / 2);
    this.middleCorridorY = MapLayout.shelfTop + this.rowHeight + 6;
    const bottomCell = MapLayout.coreCell(2);
    this.newBooksRoom = { ...bottomCell, h: this.shelfBottom - bottomCell.y };
  }

  /**
   * 지도 칸의 화면 크기(css px)와 기기 배율(devicePixelRatio)에서 지도 격자를 정함.
   * cellPixels = 지도 1칸이 차지하는 기기 픽셀 수 (정수: 픽셀이 고르고 또렷하게).
   * 화면에서 1칸 ≈ 2 css px를 목표로 하고, 칸이 낮아 왼쪽 세 방이 안 들어가면 1칸을 작게 합니다.
   */
  static gridFor(boxWidth: number, boxHeight: number, devicePixelRatio = 1): { cellPixels: number; width: number; height: number } {
    const dpr = devicePixelRatio > 0 ? devicePixelRatio : 1;
    if (boxWidth <= 0 || boxHeight <= 0) return { cellPixels: Math.max(1, Math.round(MapLayout.cssPixelsPerCell * dpr)), width: 840, height: MapLayout.minHeight };
    let cellPixels = Math.max(1, Math.round(MapLayout.cssPixelsPerCell * dpr));
    while (cellPixels > 1 && (boxHeight * dpr) / cellPixels < MapLayout.minHeight) cellPixels--;
    return {
      cellPixels,
      width: Math.max(MapLayout.minWidth, Math.floor((boxWidth * dpr) / cellPixels)),
      height: Math.max(MapLayout.minHeight, Math.floor((boxHeight * dpr) / cellPixels)),
    };
  }

  private static coreCell(index: number): Rect {
    return { x: MapLayout.margin, y: MapLayout.margin + index * (MapLayout.coreHeight + MapLayout.gap), w: MapLayout.coreWidth, h: MapLayout.coreHeight };
  }

  /** 서가들과 빈 방 수로 배치를 계산 */
  arrange(requests: RoomRequest[], emptyRoomCount: number): Layout {
    const rooms = new Map<string, Rect>();
    const yards: Rect[] = [];
    const areaWidth = this.shelfRight - MapLayout.shelfLeft;
    const fullHeight = this.shelfBottom - MapLayout.shelfTop;
    if (requests.length === 0) yards.push({ x: MapLayout.shelfLeft, y: MapLayout.shelfTop, w: areaWidth, h: fullHeight });
    else if (requests.length === 1) rooms.set(requests[0].id, { x: MapLayout.shelfLeft, y: MapLayout.shelfTop, w: areaWidth, h: fullHeight });
    else {
      const split = MapLayout.balancedSplit(requests.map((r) => r.weight));
      this.fillRow(rooms, requests.slice(0, split), MapLayout.shelfTop);
      this.fillRow(rooms, requests.slice(split), this.shelfBottom - this.rowHeight);
    }
    const plusTiles: Rect[] = Array.from({ length: emptyRoomCount }, (_, i) => ({
      x: this.width - MapLayout.margin - MapLayout.plusSize,
      y: MapLayout.shelfTop + i * (MapLayout.plusSize + MapLayout.plusGap),
      w: MapLayout.plusSize,
      h: MapLayout.plusSize,
    }));
    return { width: this.width, height: this.height, buildingRight: this.shelfRight, rooms, yards, plusTiles };
  }

  /** 만든 순서를 지키며 두 줄로 나눌 곳: 두 줄 무게의 차가 가장 작은 곳 (두 줄 모두 한 개 이상) */
  static balancedSplit(weights: number[]): number {
    const total = weights.reduce((a, b) => a + b, 0);
    let best = 1;
    let bestDiff = Infinity;
    let running = 0;
    // 한 줄이 maxRoomsPerRow를 넘지 않는 곳에서만 나눔 (기기 합치기로 더 많아졌으면 되는 만큼 고르게)
    const mostInRow = Math.max(MapLayout.maxRoomsPerRow, Math.ceil(weights.length / 2));
    for (let i = 1; i < weights.length; i++) {
      running += weights[i - 1];
      if (i > mostInRow || weights.length - i > mostInRow) continue;
      const diff = Math.abs(total - 2 * running);
      if (diff < bestDiff - 1e-9) {
        best = i;
        bestDiff = diff;
      }
    }
    return best;
  }

  /** 한 줄의 폭을 무게만큼 나눠 방을 놓음 (반올림 오차는 마지막 방이 받음) */
  private fillRow(rooms: Map<string, Rect>, row: RoomRequest[], y: number) {
    const usable = this.shelfRight - MapLayout.shelfLeft - MapLayout.gap * (row.length - 1);
    // 무게대로 나누면 너무 좁아지는 방은 가장 좁은 폭을 먼저 주고, 남은 폭을 나머지가 무게만큼 나눔
    const narrowest = Math.min(MapLayout.minRoomWidth, Math.floor(usable / row.length));
    const narrow = new Set<string>();
    let total = 0;
    let shared = usable;
    for (let changed = true; changed; ) {
      const others = row.filter((r) => !narrow.has(r.id));
      total = others.reduce((sum, r) => sum + r.weight, 0);
      shared = usable - narrowest * narrow.size;
      const tooNarrow = others.filter((r) => (shared * r.weight) / total < narrowest);
      changed = tooNarrow.length > 0;
      for (const r of tooNarrow) narrow.add(r.id);
    }
    let x = MapLayout.shelfLeft;
    row.forEach((request, i) => {
      const w = i === row.length - 1 ? this.shelfRight - x : narrow.has(request.id) ? narrowest : Math.round((shared * request.weight) / total);
      rooms.set(request.id, { x, y, w, h: this.rowHeight });
      x += w + MapLayout.gap;
    });
  }

  // ── 사서가 걷는 길 ─────────────────────────────────────────

  /** 사서가 서 있는 책상 뒤 자리 */
  static readonly librarianHome: Point = [MapLayout.lobby.x + MapLayout.lobby.w / 2, MapLayout.lobby.y + 44];
  /** 사서 책상 (사서 앞) */
  static readonly desk: Point = [MapLayout.lobby.x + MapLayout.lobby.w / 2, MapLayout.lobby.y + 62];
  /**
   * 창고 문 (12/23 V2): 로비 뒷벽 가운데, 사서 바로 뒤.
   * 창고는 지도에 방을 차지하지 않고 이 문 너머에 있다고 봅니다 (서가 방 수를 줄이지 않으려고).
   */
  static readonly storageDoor: Rect = { x: MapLayout.lobby.x + MapLayout.lobby.w / 2 - 8, y: MapLayout.lobby.y + 2, w: 16, h: 18 };

  /** 책상에서 창고 문 앞까지 (사서 뒤로 몇 걸음) */
  static routeToStorageDoor(): Point[] {
    const [hx] = MapLayout.librarianHome;
    return [[hx, MapLayout.storageDoor.y + MapLayout.storageDoor.h + 4]];
  }

  /** 로비 오른쪽 문의 y (가운데 복도와 같은 높이) */
  static readonly lobbyDoorY = MapLayout.lobby.y + 74;

  /** 로비 오른쪽 문을 지나 왼쪽 세로 복도로 */
  private exitToCorridor(): Point[] {
    const [hx, hy] = MapLayout.librarianHome;
    return [[hx + 28, hy], [hx + 28, MapLayout.lobbyDoorY], [MapLayout.leftCorridorX, MapLayout.lobbyDoorY], [MapLayout.leftCorridorX, this.middleCorridorY]];
  }

  /** 책상에서 새로운 도서 방으로 (로비 아래 문) */
  routeToNewBooks(): Point[] {
    const [hx, hy] = MapLayout.librarianHome;
    const room = this.newBooksRoom;
    return [[hx - 30, hy], [hx - 30, room.y + 40], [room.x + room.w / 2, room.y + 82]];
  }

  /** 책상에서 소냐 폴더 방으로 (로비 위 문) */
  static routeToFolder(): Point[] {
    const [hx, hy] = MapLayout.librarianHome;
    const room = MapLayout.folderRoom;
    return [[hx - 30, hy], [hx - 30, room.y + 80], [room.x + room.w / 2, room.y + 80]];
  }

  /** 방이 어디서 문을 내는지: 위 줄 = 아래쪽, 아래 줄 = 위쪽, 두 줄을 다 쓰는 방 = 왼쪽 */
  doorSide(room: Rect): 'bottom' | 'top' | 'left' {
    if (room.h > this.rowHeight) return 'left';
    return room.y === MapLayout.shelfTop ? 'bottom' : 'top';
  }

  /** 문이 나는 x: 방 앞쪽(왼쪽에서 60) 또는 좁은 방이면 가운데 */
  private static doorX(room: Rect): number {
    return Math.round(room.x + Math.min(60, room.w / 2));
  }

  /** 책상에서 서가 방으로: 로비 오른쪽 문 → 세로 복도 → 가운데 복도 → 방 문 → 방 안 */
  routeToRoom(room: Rect): Point[] {
    const exit = this.exitToCorridor();
    const side = this.doorSide(room);
    const mid = this.middleCorridorY;
    if (side === 'left') return [...exit, [room.x + 40, mid]];
    const doorX = MapLayout.doorX(room);
    return [...exit, [doorX, mid], [doorX, side === 'bottom' ? room.y + room.h - 40 : room.y + 50]];
  }

  /** 책상에서 빈 방("+")으로: 가운데 복도 끝 → 오른쪽 세로 복도 → "+" 앞 */
  routeToPlusTile(tile: Rect): Point[] {
    const x = this.rightCorridorX;
    return [...this.exitToCorridor(), [x, this.middleCorridorY], [x, tile.y + tile.h / 2]];
  }

  /** 방의 문 자리 */
  doorOf(room: Rect): Rect {
    const side = this.doorSide(room);
    if (side === 'left') return { x: room.x - 3, y: this.middleCorridorY - 6, w: 4, h: 12 };
    const x = MapLayout.doorX(room) - 6;
    return side === 'bottom' ? { x, y: room.y + room.h - 1, w: 12, h: 4 } : { x, y: room.y - 3, w: 12, h: 4 };
  }
}
