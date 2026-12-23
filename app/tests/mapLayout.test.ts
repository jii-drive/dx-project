import { describe, expect, it } from 'vitest';
import { MapLayout, type Rect } from '../src/ui/MapLayout';

const overlaps = (a: Rect, b: Rect) => a.x < b.x + b.w && b.x < a.x + a.w && a.y < b.y + b.h && b.y < a.y + a.h;
const room = (id: string, weight = 1) => ({ id, weight });

// 지도 배치 (V2, 12/23): 늘 같은 크기의 가로 직사각형. 서가는 무게(평수)만큼 서가 영역을 나눠 씀
describe('MapLayout', () => {
  const layout = new MapLayout();

  it('지도 크기는 서가 수 · 크기와 상관없이 같고, 가로로 길다', () => {
    const a = layout.arrange([room('a')], 5);
    const b = layout.arrange([room('a', 3), room('b', 1), room('c', 2), room('d'), room('e', 3), room('f')], 0);
    expect([a.width, a.height]).toEqual([b.width, b.height]);
    expect(a.width / a.height).toBeGreaterThan(2);
  });

  it('두 줄의 무게가 가장 비슷해지게 나누고, 무거운 서가가 넓다', () => {
    const result = layout.arrange([room('career', 3), room('fit'), room('money'), room('study', 2)], 2);
    const [career, fit, money, study] = ['career', 'fit', 'money', 'study'].map((id) => result.rooms.get(id)!);
    // 3 | 1+1+2 로 나뉨: 커리어 혼자 위 줄 전체, 나머지는 아래 줄
    expect(career.y).toBe(MapLayout.shelfTop);
    expect([fit.y, money.y, study.y].every((y) => y > career.y)).toBe(true);
    expect(study.w).toBeGreaterThan(fit.w * 1.8);
    expect(career.w).toBe(layout.shelfRight - MapLayout.shelfLeft);
    const rooms = [...result.rooms.values()];
    for (let i = 0; i < rooms.length; i++) for (let j = i + 1; j < rooms.length; j++) expect(overlaps(rooms[i], rooms[j])).toBe(false);
    for (const r of rooms) expect(r.x + r.w).toBeLessThanOrEqual(layout.shelfRight);
  });

  it('한 서가가 넓어지면 같은 줄의 다른 서가가 그만큼 좁아진다', () => {
    const before = layout.arrange([room('a'), room('b'), room('c'), room('d')], 0);
    const after = layout.arrange([room('a', 2), room('b'), room('c'), room('d')], 0);
    expect(after.rooms.get('a')!.w).toBeGreaterThan(before.rooms.get('a')!.w);
    expect(after.rooms.get('b')!.w).toBeLessThan(before.rooms.get('b')!.w);
  });

  it('서가가 하나면 두 줄을 다 쓰고, 없으면 안뜰', () => {
    expect(layout.arrange([room('only')], 5).rooms.get('only')!.h).toBeGreaterThan(layout.rowHeight);
    expect(layout.arrange([], 6).yards).toHaveLength(1);
  });

  it('격자: 1칸은 정수 기기 픽셀이고 ≈ 2 css px, 칸이 낮으면 1칸을 줄여 왼쪽 세 방이 들어간다', () => {
    const roomy = MapLayout.gridFor(1000, 700, 2);
    expect(roomy).toEqual({ cellPixels: 4, width: 500, height: 350 });
    const low = MapLayout.gridFor(1000, 500, 2);
    expect(Number.isInteger(low.cellPixels)).toBe(true);
    expect(low.height).toBeGreaterThanOrEqual(MapLayout.minHeight);
    expect(MapLayout.gridFor(1000, 700, 1).cellPixels).toBe(2);
  });

  it('지도 칸이 세로로 길면 서가 줄이 키가 커지고, 로비 자리는 그대로', () => {
    const tall = new MapLayout(840, 640);
    expect(tall.height).toBeGreaterThan(layout.height);
    expect(tall.rowHeight).toBeGreaterThan(layout.rowHeight);
    expect(tall.newBooksRoom.y + tall.newBooksRoom.h).toBe(tall.height - MapLayout.margin);
    expect(new MapLayout(100).height).toBe(MapLayout.minHeight);
    const rooms = [...tall.arrange([room('a'), room('b')], 0).rooms.values()];
    expect(rooms[1].y + rooms[1].h).toBe(tall.shelfBottom);
  });

  it('"+"는 오른쪽 끝에 세로로 쌓이고 지도 안에 든다', () => {
    const result = layout.arrange([], 6);
    expect(result.plusTiles.every((tile) => tile.x > layout.shelfRight)).toBe(true);
    expect(result.plusTiles[5].y + MapLayout.plusSize).toBeLessThanOrEqual(layout.height);
  });

  it('서가로 가는 길은 그 방 안에서 끝난다', () => {
    for (const requests of [[room('only')], [room('a', 3), room('b'), room('c')]]) {
      for (const r of layout.arrange(requests, 0).rooms.values()) {
        const [x, y] = layout.routeToRoom(r).at(-1)!;
        expect(x >= r.x && x <= r.x + r.w && y >= r.y && y <= r.y + r.h).toBe(true);
      }
    }
  });
});
