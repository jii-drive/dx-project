import { describe, expect, it } from 'vitest';
import { WhenToDo } from '../src/domain/WhenToDo';
import { TestLibrary } from './testWorld';

// "언제 할까요?" (12/23 기획자 결정, docs/grip T7): 알림 대신, 고른 때가 되면 오늘 추천 맨 앞에 올림
describe('WhenToDo', () => {
  it('보기를 날짜로 바꾼다 (2026-12-22 화요일 기준)', () => {
    expect(WhenToDo.dueDayFor('오늘 저녁', '2026-12-22')).toBe('2026-12-22');
    expect(WhenToDo.dueDayFor('내일', '2026-12-22')).toBe('2026-12-23');
    expect(WhenToDo.dueDayFor('이번 주말', '2026-12-22')).toBe('2026-12-26');
    expect(WhenToDo.dueDayFor('이번 주말', '2026-12-27')).toBe('2026-12-27');
    expect(WhenToDo.dueDayFor('평일 아침', '2026-12-22')).toBe('2026-12-23');
    expect(WhenToDo.dueDayFor('평일 아침', '2026-12-25')).toBe('2026-12-28');
    expect(WhenToDo.dueDayFor('마감 전', '2026-12-22')).toBeUndefined();
    expect(WhenToDo.dueDayFor('그 근처에 갈 때', '2026-12-22')).toBeUndefined();
    expect(WhenToDo.choices).not.toContain('그 근처에 갈 때');
  });

  it('고른 때가 되면 그 할 일이 오늘 추천 맨 앞에 오고, 그 전에는 순서를 바꾸지 않는다', () => {
    const world = new TestLibrary();
    const career = world.addLink('https://ex.com/경력기술서-숫자로-쓰는-법');
    world.addLink('https://ex.com/토익-LC-파트3-공략');
    world.addLink('https://ex.com/된장찌개-끓이는-법');
    const memo = world.addTodoMemo('이력서 고치기\n면접 질문 정리하기');
    const { recommender, editor } = world.services;
    let library = recommender.refreshForToday(world.library).library;
    expect(library.recommendations.picks).not.toContain(`${memo.id}:1`);

    // 화요일에 "내일"로 정함 → 오늘은 그대로
    library = recommender.refreshForToday(editor.setWhenToDoTask(library, memo.id, 1, '내일')).library;
    expect(library.items.find((i) => i.id === memo.id)!.tasks[1].dueOn).toBe('2026-12-23');
    expect(library.recommendations.picks[0]).not.toBe(`${memo.id}:1`);

    // 다음 날: 첫 할 일이 남아 있어도 그 할 일이 맨 앞
    world.device.clock.day = '2026-12-23';
    library = recommender.refreshForToday(library).library;
    expect(library.recommendations.picks[0]).toBe(`${memo.id}:1`);
    expect(library.recommendations.picks.length).toBe(3);
    expect(library.recommendations.picks).toContain(career.id);

    // 할 때를 비우면 날짜도 지움
    library = editor.setWhenToDoTask(library, memo.id, 1, '');
    expect(library.items.find((i) => i.id === memo.id)!.tasks[1]).not.toHaveProperty('dueOn');
  });
});
