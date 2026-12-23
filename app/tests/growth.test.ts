import { describe, expect, it } from 'vitest';
import { TestLibrary } from './testWorld';

describe('GrowthKeeper: 도장과 서가 단계', () => {
  it('서가 LV은 도장 3개마다 끝없이 오르고, 평수는 LV 1 · 5 · 10 · 20에서만 커진다 (V2)', () => {
    const growth = new TestLibrary().services.growth;
    expect([0, 2, 3, 9, 10, 12, 27, 57, 300].map((n) => growth.shelfLevelFor(n))).toEqual([1, 1, 2, 4, 4, 5, 10, 20, 101]);
    expect([0, 11, 12, 26, 27, 56, 57, 300].map((n) => growth.shelfSizeFor(n))).toEqual([0, 0, 1, 1, 2, 2, 3, 3]);
    expect(growth.stampsToNextShelfLevel(4)).toBe(2);
    expect(growth.nextShelfSize(10)).toEqual({ size: 1, atLevel: 5, stampsLeft: 2 });
    expect(growth.nextShelfSize(57)).toBeNull();
    expect(growth.roomWeightForSize(3)).toBeGreaterThan(growth.roomWeightForSize(0));
    expect(growth.libraryLevelFor(12)).toBe(2);
  });

  it('메모 할 일은 작은 도장, 다 하면 다 해냄 도장과 함께 서가에 꽂힌다', () => {
    const world = new TestLibrary();
    const growth = world.services.growth;
    const memo = world.addTodoMemo('이력서 고치기\n면접 질문 정리하기');
    let result = growth.completeTask(world.library, memo.id, 0);
    expect(result.newStamps.map((s) => s.kind)).toEqual(['small']);
    expect(result.wasShelved).toBe(false);
    world.device.clock.day = '2026-12-23';
    result = growth.completeTask(result.library, memo.id, 1);
    expect(result.newStamps.map((s) => s.kind)).toEqual(['small', 'done']);
    expect(result.wasShelved).toBe(true);
    expect(result.library.items[0].where).toBe('shelf');
    expect(result.shelfLevelUp).toEqual({ fromLevel: 1, toLevel: 2, fromSize: 0, toSize: 0 });
    // 같은 할 일을 다시 체크해도 도장이 늘지 않는다
    expect(growth.completeTask(result.library, memo.id, 1).newStamps).toEqual([]);
  });

  it('서가 미정 자료는 도장이 없다', () => {
    const world = new TestLibrary();
    const memo = world.addTodoMemo('고양이 밥 주기');
    expect(memo.shelfId).toBeNull();
    expect(world.services.growth.completeTask(world.library, memo.id, 0).newStamps).toEqual([]);
  });

  it('지식을 습득하면 습득 도장, 꽂을 곳이 없으면 습득할 수 없다', () => {
    const world = new TestLibrary();
    const knowledge = world.addLink('https://ex.com/경력기술서-숫자로-쓰는-법');
    const result = world.services.growth.absorbKnowledge(world.library, knowledge.id);
    expect(result.newStamps[0].kind).toBe('absorb');
    expect(result.library.items[0].where).toBe('shelf');
    world.library = result.library;
    const unassigned = world.addLink('https://ex.com/고양이-사진-모음');
    expect(world.services.growth.absorbKnowledge(world.library, unassigned.id).wasShelved).toBe(false);
  });

  it('방출 · 창고 보관은 도장과 단계를 줄이지 않는다', () => {
    const world = new TestLibrary();
    const { growth, editor } = world.services;
    const memo = world.addTodoMemo('이력서 고치기');
    world.library = growth.completeTask(world.library, memo.id, 0).library;
    const stampCount = world.library.stamps.length;
    const link = world.addLink('https://ex.com/면접-질문-30선');
    let library = editor.releaseItem(world.library, link.id);
    library = editor.setShelfStored(library, memo.shelfId!, true);
    expect(library.stamps.length).toBe(stampCount);
  });

  it('한동안 쓰지 않은 서가는 불이 꺼지고, 도장 하나로 다시 켜진다', () => {
    const world = new TestLibrary('2026-12-01');
    const { growth } = world.services;
    const work = world.shelfIdOf('work');
    world.device.clock.day = '2026-12-07'; // 6일 뒤: 아직 켜짐 (설정 7일, 12/23 V2)
    expect(growth.isShelfLit(world.library, work)).toBe(true);
    world.device.clock.day = '2026-12-08';
    expect(growth.isShelfLit(world.library, work)).toBe(false);
    const memo = world.addTodoMemo('이력서 고치기');
    const result = growth.completeTask(world.library, memo.id, 0);
    expect(growth.isShelfLit(result.library, work)).toBe(true);
  });
});

// 서가 미정에서 해낸 일의 도장 (12/23 기획자 결정, docs/grip T8)
describe('GrowthKeeper: 서가를 정하면 밀린 도장', () => {
  it('서가 미정일 때 해낸 할 일은 서가를 정하는 순간 도장이 찍히고, 모두 해냈으면 서가에 꽂힌다', () => {
    const world = new TestLibrary();
    const memo = world.addTodoMemo('아무 말 하나\n아무 말 둘');
    const { growth, editor } = world.services;
    let library = editor.moveItemToShelf(world.library, memo.id, null);
    library = growth.completeTask(library, memo.id, 0).library;
    library = growth.completeTask(library, memo.id, 1).library;
    expect(library.stamps.length).toBe(0);
    expect(library.items.find((i) => i.id === memo.id)!.where).toBe('new');

    const shelfId = library.shelves[0].id;
    const result = growth.catchUpStampsAfterShelfChosen(editor.moveItemToShelf(library, memo.id, shelfId), memo.id);
    expect(result.newStamps.map((s) => s.kind)).toEqual(['small', 'small', 'done']);
    expect(result.wasShelved).toBe(true);
    // 여러 번 불러도 겹치지 않음
    expect(growth.catchUpStampsAfterShelfChosen(result.library, memo.id).newStamps).toEqual([]);
  });
});
