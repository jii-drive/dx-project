import { describe, expect, it } from 'vitest';
import { SHELF_TOPICS } from '../src/config';
import { ThemeDesign } from '../src/domain/ThemeDesign';
import { SHELF_THEMES, ThemedRoomPainter } from '../src/ui/ShelfThemes';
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

describe('풍경 테마 (12/24): 적은 말이 방에 보이게', () => {
  // 처음에 실제로 나왔던 답: 파란 방에 여행 가방. "눈"도 "산"도 없었음
  const poor = {
    label: '눈 오는 산', wall: '#a9bfd4', wallTrim: '#6f8ca3', floorA: '#4a6a8a', floorB: '#446282', floorPattern: 'tiles',
    wallProps: ['세계 지도', '벽시계'], floorProps: ['화분', '여행 가방', '배낭'],
  };

  it('AI가 눈과 산을 빠뜨려도 적은 말에서 채우고, 눈밭은 흰색이 된다', () => {
    const made = ThemeDesign.check(poor, catalog, '눈이 오는 산')!;
    expect(made.scene).toMatchObject({ land: 'mountain', weather: 'snow' });
    expect(made.floorPattern).toBe('snow');
    expect(ThemeDesign.brightness(made.floorA)).toBeGreaterThan(0.8);
    expect(made.wallProps).toEqual([]);
  });

  it('여러 말에서 풍경과 날씨를 알아보고, 실내는 그대로 실내다', () => {
    const scene = (wish: string) => ThemeDesign.check(poor, catalog, wish)?.scene;
    expect(scene('비 오는 날 캠핑장')).toMatchObject({ land: 'forest', weather: 'rain' });
    expect(scene('벚꽃 핀 공원')).toMatchObject({ land: 'field', weather: 'petals' });
    expect(scene('별이 쏟아지는 바다')).toMatchObject({ land: 'sea', weather: 'stars' });
    expect(scene('등산 준비')).toMatchObject({ land: 'mountain', weather: 'none' });
    for (const indoor of ['따뜻한 카페', '눈이 편한 서재', '부산 여행', '비밀 다락방']) expect(scene(indoor), indoor).toBeUndefined();
    expect(ThemeDesign.brightness(ThemeDesign.check(poor, catalog, '밤바다')!.wall)).toBeLessThan(0.35);
  });

  it('벽 소품이 없는 풍경 테마도 그려지고 LV이 오른다', () => {
    const made = ThemeDesign.check({ ...poor, floorProps: ['눈사람', '눈 덮인 나무', '통나무집'] }, catalog, '눈 오는 산')!;
    for (const palette of ['basic', 'bright', 'night'] as const) {
      const theme = ThemeOfShelf.resolve({ kind: 'trip', theme: { id: 'made', palette }, madeTheme: made })!;
      const room = { x: 3, y: 3, w: 120, h: 86 };
      const painted: number[][] = [];
      const painter = new ThemedRoomPainter((x, y, w, h) => painted.push([x, y, w, h]));
      painter.paintShell(room, theme);
      painter.paintWall(room, theme, 12, 9);
      painter.paintFloor(room, theme, 12);
      expect(painted.flat().every(Number.isFinite)).toBe(true);
      expect(ThemedRoomPainter.propsAddedBetween(theme, 1, 6).map((p) => p.where)).not.toContain('wall');
    }
  });

  it('못 나타낸 것은 짧게 세 개까지만 알려 준다', () => {
    expect(ThemeDesign.missing({ missing: ['스키 리프트', 3, '', '곤돌라', '곰', '사슴'] })).toEqual(['스키 리프트', '곤돌라', '곰']);
    expect(ThemeDesign.missing({})).toEqual([]);
  });
});
