import { describe, expect, it } from 'vitest';
import { SHELF_TOPICS } from '../src/config';
import { ThemeDesign } from '../src/domain/ThemeDesign';
import { MapLayout } from '../src/ui/MapLayout';
import { SHELF_THEMES } from '../src/ui/ShelfThemes';
import { ThemeOfShelf } from '../src/ui/ThemeOfShelf';

const catalog = ThemeOfShelf.catalog();
const good = {
  label: '비 오는 캠핑장', wall: '#8fa3a8', wallTrim: '#4a5f58', floorA: '#4f5b3a', floorB: '#485334', floorPattern: 'planks',
  wallProps: ['세계 지도'], floorProps: ['캠핑카', '배낭', '화분', '없는 소품'],
};

describe('AI 테마 검사', () => {
  it('목록에 없는 소품은 버리고, 그릴 수 있는 테마가 된다', () => {
    const made = ThemeDesign.check(good, catalog)!;
    expect(made.floorProps).toEqual(['캠핑카', '배낭', '화분']);
    const theme = ThemeOfShelf.resolve({ kind: 'trip', theme: { id: 'made' }, madeTheme: made })!;
    expect(theme.label).toBe('비 오는 캠핑장');
    expect(theme.floorProps.map((p) => p.name)).toEqual(['캠핑카', '배낭', '화분']);
  });

  it('색이 이상하거나 소품이 모자라면 받지 않고, 벽과 바닥이 비슷하면 바닥을 바꾼다', () => {
    expect(ThemeDesign.check({ ...good, wall: 'red' }, catalog)).toBeNull();
    expect(ThemeDesign.check({ ...good, floorProps: ['화분', '화분', '배낭'] }, catalog)).toBeNull();
    expect(ThemeDesign.check({}, catalog)).toBeNull();
    const fixed = ThemeDesign.check({ ...good, floorA: '#8fa3a8' }, catalog)!;
    expect(Math.abs(ThemeDesign.brightness(fixed.wall) - ThemeDesign.brightness(fixed.floorA))).toBeGreaterThan(ThemeDesign.minContrast);
  });

  it('저장된 테마가 망가졌거나 모르는 테마면 서가 종류의 테마로 돌아간다', () => {
    expect(ThemeOfShelf.resolve({ kind: 'work', theme: { id: 'made' }, madeTheme: {} as never })!.label).toBe('오피스');
    expect(ThemeOfShelf.resolve({ kind: 'work', theme: { id: '없는 테마' } })!.label).toBe('오피스');
    expect(ThemeOfShelf.resolve({ kind: 'work' })).toBe(SHELF_THEMES.work);
    expect(ThemeOfShelf.resolve({ kind: 'cook' })).toBeUndefined(); // 옛 요리 서가의 그림은 그대로
    expect(ThemeOfShelf.resolve({ kind: 'work', theme: { id: 'kitchen', palette: 'night' } })!.wall).not.toBe(SHELF_THEMES.kitchen.wall);
  });

  it('제안 주제의 테마는 모두 있다', () => {
    for (const topic of SHELF_TOPICS) expect(SHELF_THEMES[topic.theme], topic.key).toBeDefined();
  });
});

describe('8칸 배치', () => {
  it('한 줄에 4칸을 넘지 않고, 넓은 서가 옆에서도 방이 너무 좁아지지 않는다', () => {
    const layout = new MapLayout(550, 306);
    for (const weights of [[3, 3, 3, 1, 1, 1, 1, 1], [1, 1, 1, 1, 1, 3, 3, 3], [3, 1, 1, 1, 1, 1, 1]]) {
      const rooms = [...layout.arrange(weights.map((weight, i) => ({ id: `s${i}`, weight })), 0).rooms.values()];
      const rows = new Map<number, number>();
      for (const r of rooms) {
        rows.set(r.y, (rows.get(r.y) ?? 0) + 1);
        expect(r.w).toBeGreaterThanOrEqual(MapLayout.minRoomWidth);
        expect(r.x + r.w).toBeLessThanOrEqual(layout.shelfRight);
      }
      expect(Math.max(...rows.values())).toBeLessThanOrEqual(4);
    }
  });
});
