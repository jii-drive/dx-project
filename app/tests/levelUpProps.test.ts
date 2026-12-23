import { describe, expect, it } from 'vitest';
import { SHELF_THEMES, ThemedRoomPainter } from '../src/ui/ShelfThemes';
import { LibraryMerger } from '../src/domain/LibraryMerger';
import { TestLibrary } from './testWorld';

// LEVEL UP 새 소품 (12/23): 그리는 규칙과 같은 순서로 "새로 생긴 소품"을 알아야 창의 이름과 지도 그림이 맞음
describe('LEVEL UP 새 소품', () => {
  it('바닥 소품은 LV마다, 벽 소품은 LV 2마다 하나씩 늘고, 모두 이름이 있다', () => {
    const office = SHELF_THEMES.work;
    expect(ThemedRoomPainter.propsAddedBetween(office, 1, 2).map((a) => `${a.where}:${a.prop.name}`)).toEqual([`floor:${office.floorProps[2].name}`]);
    expect(ThemedRoomPainter.propsAddedBetween(office, 2, 3).map((a) => a.where)).toEqual(['floor', 'wall']);
    for (const theme of Object.values(SHELF_THEMES)) for (const prop of [...theme.wallProps, ...theme.floorProps]) expect(prop.name).toBeTruthy();
  });
});

describe('설정 합치기 (소식 요일 · 연출 줄이기 · 읽은 소식)', () => {
  it('설정은 늦게 고친 쪽, 읽은 소식은 더 늦은 주를 남긴다', () => {
    const world = new TestLibrary('2026-12-22');
    const mine = world.services.editor.updateLibrarySettings(world.library, { newsReadForWeekOf: '2026-12-29' });
    const theirs = world.services.editor.updateLibrarySettings(world.library, { newsWeekday: 1, calmerEffects: true });
    const merged = new LibraryMerger().merge(mine, theirs).library;
    expect(merged).toMatchObject({ newsWeekday: 1, calmerEffects: true, newsReadForWeekOf: '2026-12-29' });
  });
});
