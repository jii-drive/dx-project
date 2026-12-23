import { describe, expect, it } from 'vitest';
import { TestLibrary } from './testWorld';

/**
 * 도서관 소식 (12/23): 소식 요일은 설정값, 없으면 처음 연 날의 요일.
 * 2026-12-22는 화요일이라, 이 시험 도서관의 소식은 매주 화요일에 옵니다.
 */
describe('도서관 소식', () => {
  function libraryWithStampsOn(days: string[]) {
    const world = new TestLibrary('2026-12-22');
    for (const day of days) {
      world.device.clock.day = day;
      const item = world.addTodoMemo(`이력서 고치기 ${day}`);
      world.library = world.services.editor.moveItemToShelf(world.library, item.id, world.shelfIdOf('work'));
      world.library = world.services.growth.completeTask(world.library, item.id, 0).library;
    }
    return world;
  }

  it('소식 요일은 처음 연 날의 요일이고, 설정으로 바꿀 수 있다', () => {
    const world = new TestLibrary('2026-12-22');
    const news = world.services.news;
    expect(news.weekdayFor(world.library)).toBe(2);
    expect(news.weekStartOn(world.library, '2026-12-28')).toBe('2026-12-22');
    expect(news.weekStartOn({ ...world.library, newsWeekday: 1 }, '2026-12-28')).toBe('2026-12-28');
  });

  it('첫 주에는 소식을 알리지 않고 "이번 주 지금까지"를 보여 준다', () => {
    const world = libraryWithStampsOn(['2026-12-23', '2026-12-24']);
    world.device.clock.day = '2026-12-25';
    const news = world.services.news;
    expect(news.isNewsWaiting(world.library)).toBe(false);
    const report = news.latest(world.library);
    expect(report).toMatchObject({ span: 'soFar', from: '2026-12-22', to: '2026-12-25' });
    expect(news.nextNewsDay(world.library)).toBe('2026-12-29');
  });

  it('소식 요일이 지나면 지난 7일을 요약하고, 읽으면 그 주에는 다시 알리지 않는다', () => {
    // 도장 3개마다 LV이 오름: 12/23 · 12/24 · 12/28에 할 일 하나씩 → 다 해냄 도장까지 6개
    const world = libraryWithStampsOn(['2026-12-23', '2026-12-24', '2026-12-28']);
    world.device.clock.day = '2026-12-30';
    const news = world.services.news;
    expect(news.isNewsWaiting(world.library)).toBe(true);
    const report = news.latest(world.library);
    expect(report).toMatchObject({ span: 'week', weekOf: '2026-12-29', from: '2026-12-22', to: '2026-12-28', tasksDone: 3, itemsFinished: 3, stamps: 6, quietWeek: false });
    const work = report.shelves.find((shelf) => shelf.shelfId === world.shelfIdOf('work'))!;
    expect(work).toMatchObject({ levelBefore: 1, levelAfter: 3, stampsThisWeek: 6 });
    // 지난주 지도는 도장 날짜로 되살림: 시작 전에는 도장이 없음
    expect(report.libraryBefore.stamps).toEqual([]);
    expect(report.libraryAfter.stamps).toHaveLength(6);

    const read = world.services.editor.updateLibrarySettings(world.library, { newsReadForWeekOf: report.weekOf });
    expect(news.isNewsWaiting(read)).toBe(false);
  });

  it('도장이 없던 주는 조용한 한 주로, 오래 남은 새로운 도서는 많이 넘긴 것부터 2권', () => {
    const world = new TestLibrary('2026-12-22');
    const old = world.addLink('https://example.com/a');
    const skipped = world.addLink('https://example.com/b');
    world.addLink('https://example.com/c');
    world.library = { ...world.library, recommendations: { ...world.library.recommendations, skipCounts: { [skipped.id]: 3 } } };
    world.device.clock.day = '2026-12-30';
    const report = world.services.news.latest(world.library);
    expect(report.quietWeek).toBe(true);
    expect(report.longWaiting.map((item) => item.itemId)).toEqual([skipped.id, old.id]);
  });
});
