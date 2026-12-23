import { describe, expect, it } from 'vitest';
import { TestLibrary } from './testWorld';

function libraryWithFourItems() {
  const world = new TestLibrary();
  const memo = world.addTodoMemo('이력서 고치기\n면접 질문 정리하기');
  const career = world.addLink('https://ex.com/경력기술서-숫자로-쓰는-법');
  const toeic = world.addLink('https://ex.com/토익-LC-파트3-공략');
  const stew = world.addLink('https://ex.com/된장찌개-끓이는-법');
  return { world, recommender: world.services.recommender, memo, career, toeic, stew };
}

describe('DailyRecommender: 오늘 추천', () => {
  it('하루 최대 3개, 할 일은 남은 첫 할 일', () => {
    const { world, recommender, memo, career, toeic } = libraryWithFourItems();
    const { library } = recommender.refreshForToday(world.library);
    expect(library.recommendations.picks).toEqual([`${memo.id}:0`, career.id, toeic.id]);
    const afterFirstTask = world.services.growth.completeTask(library, memo.id, 0).library;
    expect(recommender.refreshForToday(afterFirstTask).library.recommendations.picks).toContain(`${memo.id}:1`);
  });

  it('다른 거: 오늘만 넘기고 다음 날 다시 후보, 3번 넘기면 다시 묻는다', () => {
    const { world, recommender, career, stew } = libraryWithFourItems();
    const clock = world.device.clock;
    let library = recommender.refreshForToday(world.library).library;
    let skip = recommender.skipForToday(library, career.id);
    expect(skip.replacement).toBe(stew.id);
    expect(skip.library.recommendations.picks).not.toContain(career.id);
    expect(skip.shouldAskIfStillWanted).toBe(false);
    clock.day = '2026-12-23';
    library = recommender.refreshForToday(skip.library).library;
    expect(library.recommendations.picks).toContain(career.id);
    library = recommender.skipForToday(library, career.id).library;
    clock.day = '2026-12-24';
    library = recommender.refreshForToday(library).library;
    skip = recommender.skipForToday(library, career.id);
    expect(skip.shouldAskIfStillWanted).toBe(true);
    expect(recommender.keepWatching(skip.library, career.id).recommendations.skipCounts[career.id]).toBe(0);
  });

  it('나중에: 3일 동안 고르지 않고, 그날 맨 먼저 돌아온다', () => {
    const { world, recommender, toeic } = libraryWithFourItems();
    const clock = world.device.clock;
    let library = recommender.refreshForToday(world.library).library;
    const postponed = recommender.postpone(library, toeic.id);
    expect(postponed.until).toBe('2026-12-25');
    clock.day = '2026-12-23';
    library = recommender.refreshForToday(postponed.library).library;
    expect(library.recommendations.picks).not.toContain(toeic.id);
    clock.day = '2026-12-25';
    const back = recommender.refreshForToday(library);
    expect(back.returnedFromPostponed).toEqual([toeic.id]);
    expect(back.library.recommendations.picks[0]).toBe(toeic.id);
  });

  it('하나 더 골라 줘요: 새 후보가 없으면 오늘 넘긴 것도 고른다', () => {
    const { world, recommender, career } = libraryWithFourItems();
    let library = recommender.refreshForToday(world.library).library;
    library = recommender.skipForToday(library, career.id).library; // 된장찌개로 바뀜, 남은 새 후보 없음
    expect(recommender.pickOneMore(library).picked).toBe(career.id);
  });
});
