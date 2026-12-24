import { describe, expect, it } from 'vitest';
import { MapLayout, type Rect } from '../src/ui/MapLayout';

const overlaps = (a: Rect, b: Rect) => a.x < b.x + b.w && b.x < a.x + a.w && a.y < b.y + b.h && b.y < a.y + a.h;
const room = (id: string, weight = 1) => ({ id, weight });

const WEIGHTS = [1, 1.6, 2.3, 3];
const area = (r: Rect) => r.w * r.h;

// 지도 배치 (12/24): 사서 방이 가운데, 서가는 양옆 날개를 무게(평수)만큼 나눠 씀
describe('MapLayout', () => {
  const layout = new MapLayout(560, 356);

  it('지도 크기는 서가 수 · 크기와 상관없이 같고, 사서 방은 늘 가로 가운데 같은 자리다', () => {
    for (const [w, h] of [[420, 306], [480, 306], [560, 356], [840, 640]]) {
      const map = new MapLayout(w, h);
      expect(Math.abs(map.lobby.x + map.lobby.w / 2 - map.width / 2)).toBeLessThanOrEqual(1);
      const a = map.arrange([room('a')], 5);
      const b = map.arrange(Array.from({ length: 8 }, (_, i) => room(`s${i}`, 3)), 0);
      expect([a.width, a.height]).toEqual([b.width, b.height]);
      // 새로운 도서 수레가 들어갈 높이는 "+"가 있어도 남음
      expect(a.newBooksRoom.h).toBeGreaterThanOrEqual(MapLayout.smallestNewBooks);
      expect(map.storageRoom.h).toBeGreaterThanOrEqual(44);
    }
  });

  it('서가 0~8개, 어떤 평수든 방이 겹치지 않고 지도 안에 든다', () => {
    for (const [w, h] of [[420, 306], [560, 356]]) {
      const map = new MapLayout(w, h);
      for (let n = 0; n <= 8; n++)
        for (let seed = 0; seed < 40; seed++) {
          const requests = Array.from({ length: n }, (_, i) => room(`s${i}`, WEIGHTS[(seed * 7 + i * i * 3 + (seed >> i)) % 4]));
          const result = map.arrange(requests, 8 - n);
          const all = [...result.rooms.values(), ...result.yards, result.newBooksRoom, ...result.plusTiles, map.lobby, map.storageRoom];
          expect(result.rooms.size).toBe(n);
          for (let i = 0; i < all.length; i++) {
            expect(all[i].x >= MapLayout.margin && all[i].y >= MapLayout.margin && all[i].x + all[i].w <= map.width - MapLayout.margin && all[i].y + all[i].h <= map.height - MapLayout.margin).toBe(true);
            for (let j = i + 1; j < all.length; j++) expect(overlaps(all[i], all[j])).toBe(false);
          }
          for (const r of result.rooms.values()) expect(r.h).toBeGreaterThanOrEqual(MapLayout.minRoomHeight);
        }
    }
  });

  it('평수가 큰 서가가 넓고, 한 서가가 커지면 같은 날개의 다른 서가가 작아진다', () => {
    const rooms = layout.arrange([room('career', 1.6), room('study', 3), room('trip'), room('money'), room('fit'), room('cook')], 0).rooms;
    expect(area(rooms.get('study')!)).toBeGreaterThan(area(rooms.get('career')!) * 1.5);
    expect(area(rooms.get('career')!)).toBeGreaterThan(area(rooms.get('trip')!));
    const before = layout.arrange([room('a'), room('b'), room('c'), room('d')], 0).rooms;
    const after = layout.arrange([room('a', 1.6), room('b'), room('c'), room('d')], 0).rooms;
    expect(area(after.get('a')!)).toBeGreaterThan(area(before.get('a')!));
    expect(area(after.get('b')!)).toBeLessThan(area(before.get('b')!));
  });

  it('서가가 셋이면 어느 서가가 커져도 가장 큰 방이 된다', () => {
    for (let big = 0; big < 3; big++) {
      const rooms = [...layout.arrange([0, 1, 2].map((i) => room(`s${i}`, i === big ? 2.3 : 1)), 3).rooms];
      const largest = rooms.sort((a, b) => area(b[1]) - area(a[1]))[0][0];
      expect(largest).toBe(`s${big}`);
    }
  });

  it('평수가 한 단계 오른다고 서가가 반대쪽으로 옮겨지지 않는다', () => {
    const side = (weights: number[]) => {
      const { rooms } = layout.arrange(weights.map((w, i) => room(`s${i}`, w)), 0);
      return [...rooms.values()].map((r) => (r.x < layout.lobby.x ? 'L' : 'R')).join('');
    };
    for (let i = 0; i < 6; i++) expect(side([1, 1, 1, 1, 1, 1].map((w, j) => (i === j ? 1.6 : w)))).toBe('LLLRRR');
  });

  it('서가가 없는 날개는 안뜰', () => {
    expect(layout.arrange([], 6).yards).toHaveLength(2);
    expect(layout.arrange([room('only')], 5).yards).toHaveLength(1);
  });

  it('격자: 1칸은 정수 기기 픽셀이고 ≈ 2 css px, 칸이 낮으면 1칸을 줄여 가운데 방들이 들어간다', () => {
    const roomy = MapLayout.gridFor(1000, 700, 2);
    expect(roomy).toEqual({ cellPixels: 4, width: 500, height: 350 });
    const low = MapLayout.gridFor(1000, 500, 2);
    expect(Number.isInteger(low.cellPixels)).toBe(true);
    expect(low.height).toBeGreaterThanOrEqual(MapLayout.minHeight);
    expect(MapLayout.gridFor(1000, 700, 1).cellPixels).toBe(2);
  });

  it('"+"가 없으면 새로운 도서 방이 그 자리까지 쓴다', () => {
    expect(layout.arrange([], 0).newBooksRoom.h).toBeGreaterThan(layout.arrange([], 6).newBooksRoom.h);
  });

  it('서가로 가는 길은 그 방 안에서 끝나고, 다른 방을 가로지르지 않는다', () => {
    for (const n of [1, 2, 3, 5, 8]) {
      const result = layout.arrange(Array.from({ length: n }, (_, i) => room(`s${i}`, WEIGHTS[i % 4])), 0);
      for (const [id, r] of result.rooms) {
        const points = [layout.librarianHome, ...layout.routeToRoom(r, result)];
        const [x, y] = points.at(-1)!;
        expect(x >= r.x && x <= r.x + r.w && y >= r.y && y <= r.y + r.h).toBe(true);
        for (let i = 1; i < points.length; i++)
          for (let t = 0; t <= 1; t += 0.05) {
            const px = points[i - 1][0] + (points[i][0] - points[i - 1][0]) * t;
            const py = points[i - 1][1] + (points[i][1] - points[i - 1][1]) * t;
            for (const [otherId, other] of result.rooms)
              if (otherId !== id) expect(px > other.x && px < other.x + other.w && py > other.y && py < other.y + other.h, `${id} → ${otherId}`).toBe(false);
          }
      }
    }
  });
});
