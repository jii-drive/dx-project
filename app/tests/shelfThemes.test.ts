import { describe, expect, it } from 'vitest';
import { SHELF_KINDS_TO_OFFER } from '../src/config';
import { SHELF_THEMES, ThemedRoomPainter } from '../src/ui/ShelfThemes';

// 서가 테마 (V2, 12/23): 고를 수 있는 서가 종류마다 테마가 있고, 소품은 방 밖으로 나가지 않는다
describe('ShelfThemes', () => {
  it('고를 수 있는 서가 종류는 모두 테마가 있다', () => {
    for (const kind of SHELF_KINDS_TO_OFFER) expect(SHELF_THEMES[kind], kind).toBeDefined();
    expect(SHELF_THEMES.work.label).toBe('오피스');
    expect(SHELF_THEMES.fit.label).toBe('GYM');
  });

  it('LV이 오를수록 소품이 늘고, 모든 칠은 방 안에 든다', () => {
    const room = { x: 100, y: 50, w: 300, h: 170 };
    const paintCount = (level: number) => {
      let count = 0;
      let outside = 0;
      const painter = new ThemedRoomPainter((x, y, w, h) => {
        count++;
        if (x < room.x - 3 || y < room.y - 3 || x + w > room.x + room.w + 3 || y + h > room.y + room.h + 3) outside++;
      });
      for (const kind of Object.keys(SHELF_THEMES)) {
        painter.paintShell(room, SHELF_THEMES[kind]);
        painter.paintWall(room, SHELF_THEMES[kind], level, room.x + 28);
        painter.paintFloor(room, SHELF_THEMES[kind], level);
      }
      return { count, outside };
    };
    const low = paintCount(1);
    const high = paintCount(6);
    expect(high.count).toBeGreaterThan(low.count);
    expect(low.outside + high.outside).toBe(0);
  });
});
