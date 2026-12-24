/**
 * 도서관 지도의 자리 배치 (12/24 기획자 결정: 사서 방이 가운데). 브라우저 API를 모르는 순수 계산이라 시험으로 확인합니다.
 *
 * 지도는 가로로 긴 직사각형이고 지도 칸에 꼭 맞습니다 (스크롤 없이). 가운데 기둥은 폭이 늘 같고,
 * 양옆 날개에 서가가 두 줄씩 들어갑니다. 서가는 정해진 px이 아니라 평수(무게)만큼 날개를 나눠 써서,
 * LV이 높은 서가는 폭과 높이가 함께 커집니다.
 *
 *   ┌──────────────┐║┌──────┐║┌──────┬──────┐
 *   │   2평 서가    │║│ 창고  │║│ 1평   │ 1평   │
 *   ├──────────────┤║├─문───┤║│      │      │
 *   │              │═│사서 방 │═├──────┼──────┤   ← 날개마다 두 줄 사이가 복도 (높이는 날개마다 다름)
 *   │   4평 서가    │║├──────┤║│ 1평   │ 1평   │
 *   │              │║│새로운  │║│      │      │
 *   │              │║│도서   │║│      │      │
 *   └──────────────┘║│[+][+] │║└──────┴──────┘
 *
 * - 가운데 기둥: 창고 · 사서 방(책상 · 오늘 추천 · 폴더 PC) · 새로운 도서 · 빈 방("+")이 위에서 아래로.
 *   사서 뒤 문을 열면 바로 창고라서, 문 너머가 어디인지 보입니다. 도서관 폴더는 방이 아니라 사서 방의 PC입니다.
 * - 서가는 만든 순서대로 왼쪽 날개부터. 웬만하면 반씩 나누고, 크기가 많이 어긋날 때만 옮깁니다(arrange).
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

/** 가운데 기둥의 한쪽 옆 */
export interface Wing extends Rect {
  /** 두 줄 사이 복도의 y. 줄이 하나뿐이면 null (방이 세로 복도 쪽으로 문을 냄) */
  corridorY: number | null;
}

export interface Layout {
  width: number;
  height: number;
  left: Wing;
  right: Wing;
  /** 서가 id → 방 */
  rooms: Map<string, Rect>;
  /** 서가가 없는 날개를 채우는 안뜰 */
  yards: Rect[];
  /** 새로운 도서 방. 빈 방("+")이 없으면 그 자리까지 길어짐 */
  newBooksRoom: Rect;
  /** 빈 방: 새로운 도서 아래의 작은 "+" 한 줄 */
  plusTiles: Rect[];
}

export class MapLayout {
  /**
   * 지도 1칸 = 그림 1픽셀 (12/23 기획자 요청: 에셋 크기가 중구난방이지 않게 지도 전체를 한 배율로).
   * 화면에서 1칸이 늘 같은 정수 개의 기기 픽셀이 되도록(gridFor) 지도 칸 크기에서 가로 · 세로 칸 수를 정합니다.
   * 그래서 방 · 가구 · 소품 · 사서가 모두 같은 크기의 픽셀로 보이고, 흐려지지 않습니다.
   */
  static readonly cssPixelsPerCell = 2;
  static readonly minWidth = 420;
  /** 세로의 가장 작은 값: 가운데 기둥이 다 들어가는 높이. 흔한 노트북 화면에서 1칸 = 2 css px가 되도록 작게 잡음 */
  static readonly minHeight = 306;
  static readonly margin = 8;
  static readonly gap = 10;
  /** 가운데 기둥의 폭 · 사서 방 높이(책상 · 추천 책상 · PC와 이름표가 서로 가리지 않는 크기) · 새로운 도서 방의 가장 작은 높이 */
  static readonly coreWidth = 132;
  static readonly coreHeight = 108;
  static readonly smallestNewBooks = 86;
  /** 가운데 기둥과 날개 사이 (세로 복도 자리) */
  static readonly corridorWidth = 16;
  /** 날개의 두 줄 사이 (가로 복도 자리) */
  static readonly rowGap = 12;
  /** 방의 가장 좁은 폭: 테마의 첫 소품(책상)이 들어가는 폭 · 가장 낮은 높이: 풍경 · 소품 한 줄 · 이름표 */
  static readonly minRoomWidth = 62;
  static readonly minRoomHeight = 105;
  static readonly plusSize = 22;
  /** 창고 방이 너무 높아지지 않게 */
  static readonly tallestStorage = 84;
  /** 반씩 나눈 것보다 크기가 이만큼(배) 더 잘 맞아야 서가를 다른 날개로 옮김: LV이 오를 때마다 자리가 바뀌지 않게 */
  static readonly worthMovingShelf = 1.35;

  readonly width: number;
  readonly height: number;
  readonly storageRoom: Rect;
  readonly lobby: Rect;
  /** 사서가 서 있는 책상 뒤 자리 · 사서 책상(사서 앞) */
  readonly librarianHome: Point;
  readonly desk: Point;
  /** 창고 문: 사서 방 뒷벽 가운데, 사서 바로 뒤. 문 너머가 창고 방 */
  readonly storageDoor: Rect;
  /** 도서관 폴더를 여는 PC (사서 방 오른쪽 아래, 12/24 기획자 결정: 폴더는 방으로 두지 않음) */
  readonly folderPc: Rect;
  /** 오늘 추천 책상 (사서 방 왼쪽 아래) */
  readonly recommendationDesk: Rect;

  constructor(width: number = 840, height: number = MapLayout.minHeight) {
    const M = MapLayout;
    this.width = Math.max(M.minWidth, Math.round(width));
    this.height = Math.max(M.minHeight, Math.round(height));
    const x = Math.round((this.width - M.coreWidth) / 2);
    // 사서 방이 세로로도 가운데에 가깝게 창고 높이를 정하되, 아래의 새로운 도서와 "+" 자리는 남김
    const whenCentered = Math.round(this.height / 2) - M.coreHeight / 2 - M.gap - M.margin;
    const whatFits = this.height - M.margin * 2 - M.coreHeight - M.smallestNewBooks - M.gap * 3 - M.plusSize;
    this.storageRoom = { x, y: M.margin, w: M.coreWidth, h: Math.min(whenCentered, whatFits, M.tallestStorage) };
    const y = M.margin + this.storageRoom.h + M.gap;
    this.lobby = { x, y, w: M.coreWidth, h: M.coreHeight };
    const middle = x + M.coreWidth / 2;
    this.librarianHome = [middle, y + 44];
    this.desk = [middle, y + 62];
    this.storageDoor = { x: middle - 8, y: y + 2, w: 16, h: 18 };
    this.recommendationDesk = { x, y: y + M.coreHeight - 46, w: 50, h: 46 };
    this.folderPc = { x: x + M.coreWidth - 40, y: y + M.coreHeight - 50, w: 40, h: 50 };
  }

  /**
   * 지도 칸의 화면 크기(css px)와 기기 배율(devicePixelRatio)에서 지도 격자를 정함.
   * cellPixels = 지도 1칸이 차지하는 기기 픽셀 수 (정수: 픽셀이 고르고 또렷하게).
   * 화면에서 1칸 ≈ 2 css px를 목표로 하고, 칸이 낮아 가운데 세 방이 안 들어가면 1칸을 작게 합니다.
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

  // ── 서가 놓기 ─────────────────────────────────────────────

  /** 서가들과 빈 방 수로 배치를 계산 */
  arrange(requests: RoomRequest[], emptyRoomCount: number): Layout {
    const M = MapLayout;
    const h = this.height - M.margin * 2;
    const leftArea: Rect = { x: M.margin, y: M.margin, w: this.lobby.x - M.corridorWidth - M.margin, h };
    const rightX = this.lobby.x + M.coreWidth + M.corridorWidth;
    const rightArea: Rect = { x: rightX, y: M.margin, w: this.width - M.margin - rightX, h };

    // 만든 순서를 지키며 왼쪽 · 오른쪽으로 나눔. 반씩이 기본이고, 크기가 훨씬 잘 맞는 곳이 있을 때만 그쪽
    const n = requests.length;
    const half = Math.ceil(n / 2);
    const mostInWing = Math.max(4, half);
    const plan = (leftOnes: RoomRequest[], rightOnes: RoomRequest[]) => {
      const wings = [M.fillWing(leftArea, leftOnes), M.fillWing(rightArea, rightOnes)];
      return { wings, unevenness: M.unevenness([...wings[0].rooms, ...wings[1].rooms]) };
    };
    let chosen = plan(requests.slice(0, half), requests.slice(half));
    const usual = chosen.unevenness;
    const others: [RoomRequest[], RoomRequest[]][] = [];
    for (let count = 1; count < n; count++) if (count <= mostInWing && n - count <= mostInWing) others.push([requests.slice(0, count), requests.slice(count)]);
    // 셋 중 가운데 것만 크면, 순서대로 나눠서는 1평 서가가 한쪽을 통째로 써서 더 커 보임 → 큰 서가가 한쪽을 혼자 쓰게
    if (n === 3) others.push([[requests[0], requests[2]], [requests[1]]]);
    for (const [leftOnes, rightOnes] of others) {
      const other = plan(leftOnes, rightOnes);
      if (other.unevenness * M.worthMovingShelf < usual && other.unevenness < chosen.unevenness) chosen = other;
    }

    const [left, right] = chosen.wings;
    const rooms = new Map([...left.rooms, ...right.rooms].map(({ id, rect }) => [id, rect] as const));
    const yards = chosen.wings.filter((wing) => !wing.rooms.length).map((wing) => wing.area);
    const bottom = this.height - M.margin;
    const newBooksY = this.lobby.y + M.coreHeight + M.gap;
    const newBooksRoom = { x: this.lobby.x, y: newBooksY, w: M.coreWidth, h: bottom - newBooksY - (emptyRoomCount ? M.plusSize + M.gap : 0) };
    return {
      width: this.width,
      height: this.height,
      left: { ...left.area, corridorY: left.corridorY },
      right: { ...right.area, corridorY: right.corridorY },
      rooms,
      yards,
      newBooksRoom,
      plusTiles: this.plusRow(emptyRoomCount, bottom - M.plusSize),
    };
  }

  /** "+" 한 줄: 왼쪽부터. 많으면 칸을 좁혀 기둥 폭 안에 넣음 */
  private plusRow(count: number, y: number): Rect[] {
    const pitch = Math.min(MapLayout.plusSize + 2, Math.floor((MapLayout.coreWidth + 2) / Math.max(1, count)));
    const start = this.lobby.x + Math.floor((MapLayout.coreWidth - (pitch * count - 2)) / 2);
    return Array.from({ length: count }, (_, i) => ({ x: start + i * pitch, y, w: pitch - 2, h: MapLayout.plusSize }));
  }

  /**
   * 날개 하나에 서가를 놓음: 둘 이상이면 두 줄, 한 줄에 둘까지(기기 합치기로 더 많아지면 되는 만큼 고르게).
   * 줄 높이도 줄 안의 폭도 무게만큼 나누고, 줄을 나누는 곳은 넓이가 평수에 가장 잘 맞는 곳.
   */
  private static fillWing(area: Rect, requests: RoomRequest[]): { area: Rect; corridorY: number | null; rooms: PlacedRoom[] } {
    const M = MapLayout;
    if (requests.length <= 1) return { area, corridorY: null, rooms: requests.map((r) => ({ ...r, rect: { ...area } })) };
    const mostInRow = Math.max(2, Math.ceil(requests.length / 2));
    const usable = area.h - M.rowGap;
    let best: { corridorY: number; rooms: PlacedRoom[]; unevenness: number } | null = null;
    for (let split = 1; split < requests.length; split++) {
      if (split > mostInRow || requests.length - split > mostInRow) continue;
      const [top, bottom] = [requests.slice(0, split), requests.slice(split)];
      const share = M.totalWeight(top) / M.totalWeight(requests);
      const topHeight = Math.max(M.minRoomHeight, Math.min(usable - M.minRoomHeight, Math.round(usable * share)));
      const rooms = [
        ...M.fillRow({ ...area, h: topHeight }, top),
        ...M.fillRow({ ...area, y: area.y + topHeight + M.rowGap, h: usable - topHeight }, bottom),
      ];
      const unevenness = M.unevenness(rooms);
      if (!best || unevenness < best.unevenness - 1e-9) best = { corridorY: area.y + topHeight + M.rowGap / 2, rooms, unevenness };
    }
    return { area, corridorY: best!.corridorY, rooms: best!.rooms };
  }

  /** 한 줄의 폭을 무게만큼 나눔. 너무 좁아지는 방은 가장 좁은 폭을 먼저 주고, 반올림 오차는 마지막 방이 받음 */
  private static fillRow(row: Rect, requests: RoomRequest[]): PlacedRoom[] {
    const usable = row.w - MapLayout.gap * (requests.length - 1);
    const narrowest = Math.min(MapLayout.minRoomWidth, Math.floor(usable / requests.length));
    const narrow = new Set<string>();
    let total = 0;
    let shared = usable;
    for (let changed = true; changed; ) {
      const others = requests.filter((r) => !narrow.has(r.id));
      total = MapLayout.totalWeight(others);
      shared = usable - narrowest * narrow.size;
      const tooNarrow = others.filter((r) => (shared * r.weight) / total < narrowest);
      changed = tooNarrow.length > 0;
      for (const r of tooNarrow) narrow.add(r.id);
    }
    let x = row.x;
    return requests.map((request, i) => {
      const w = i === requests.length - 1 ? row.x + row.w - x : narrow.has(request.id) ? narrowest : Math.round((shared * request.weight) / total);
      const rect = { x, y: row.y, w, h: row.h };
      x += w + MapLayout.gap;
      return { ...request, rect };
    });
  }

  private static totalWeight(requests: RoomRequest[]): number {
    return requests.reduce((sum, r) => sum + r.weight, 0);
  }

  /** 넓이가 평수에서 어긋난 정도 (1 = 꼭 맞음): "무게 하나당 넓이"가 가장 큰 방 ÷ 가장 작은 방 */
  private static unevenness(rooms: PlacedRoom[]): number {
    if (!rooms.length) return 1;
    const areaPerWeight = rooms.map(({ rect, weight }) => (rect.w * rect.h) / weight);
    return Math.max(...areaPerWeight) / Math.min(...areaPerWeight);
  }

  // ── 사서가 걷는 길 ─────────────────────────────────────────

  /** 사서 방 양옆 문의 y: 사서가 서 있는 높이라 책상을 돌지 않고 바로 나감 */
  get lobbyDoorY(): number {
    return this.librarianHome[1];
  }

  /** 그 날개 앞 세로 복도의 가운데 x */
  corridorX(side: 'left' | 'right'): number {
    return side === 'left' ? this.lobby.x - MapLayout.corridorWidth / 2 : this.lobby.x + this.lobby.w + MapLayout.corridorWidth / 2;
  }

  /** 책상에서 창고 안으로 (사서 뒤 문을 지나) */
  routeToStorage(): Point[] {
    const [hx] = this.librarianHome;
    return [[hx, this.storageRoom.y + this.storageRoom.h - 6]];
  }

  /** 책상에서 새로운 도서 방으로 (사서 방 아래 문) */
  routeToNewBooks(layout: Layout): Point[] {
    const [hx, hy] = this.librarianHome;
    const room = layout.newBooksRoom;
    return [[hx - 25, hy], [hx - 25, room.y + 40], [room.x + room.w / 2, room.y + 82]];
  }

  /** 책상에서 폴더 PC 앞으로 */
  routeToFolderPc(): Point[] {
    const [hx, hy] = this.librarianHome;
    return [[hx + 28, hy], [hx + 28, this.folderPc.y + 14]];
  }

  /** 책상에서 서가 방으로: 옆문 → 세로 복도 → 날개의 가로 복도 → 방 문 → 방 안 */
  routeToRoom(room: Rect, layout: Layout): Point[] {
    const { side, wing } = this.wingOf(room, layout);
    const corridorX = this.corridorX(side);
    const exit: Point[] = [[corridorX, this.lobbyDoorY]];
    if (wing.corridorY === null) return [...exit, [side === 'left' ? room.x + room.w - 30 : room.x + 30, this.lobbyDoorY]];
    const doorX = MapLayout.doorX(room);
    return [...exit, [corridorX, wing.corridorY], [doorX, wing.corridorY], [doorX, room.y < wing.corridorY ? room.y + room.h - 40 : room.y + 50]];
  }

  /** 책상에서 빈 방("+")으로: 오른쪽 복도를 따라 내려가 "+" 옆에 섬 */
  routeToPlusTile(tile: Rect): Point[] {
    const x = this.corridorX('right');
    return [[x, this.lobbyDoorY], [x, tile.y + tile.h / 2]];
  }

  /** 방의 문 자리 */
  doorOf(room: Rect, layout: Layout): Rect {
    const { side, wing } = this.wingOf(room, layout);
    if (wing.corridorY === null) return { x: side === 'left' ? room.x + room.w - 1 : room.x - 3, y: this.lobbyDoorY - 6, w: 4, h: 12 };
    const x = MapLayout.doorX(room) - 6;
    return room.y < wing.corridorY ? { x, y: room.y + room.h - 1, w: 12, h: 4 } : { x, y: room.y - 3, w: 12, h: 4 };
  }

  private wingOf(room: Rect, layout: Layout): { side: 'left' | 'right'; wing: Wing } {
    return room.x < this.lobby.x ? { side: 'left', wing: layout.left } : { side: 'right', wing: layout.right };
  }

  /** 문이 나는 x: 방 앞쪽(왼쪽에서 60) 또는 좁은 방이면 가운데 */
  private static doorX(room: Rect): number {
    return Math.round(room.x + Math.min(60, room.w / 2));
  }
}

interface PlacedRoom extends RoomRequest {
  rect: Rect;
}
