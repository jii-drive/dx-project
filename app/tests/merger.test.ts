import { describe, expect, it } from 'vitest';
import { LibraryMerger } from '../src/domain/LibraryMerger';
import type { Library } from '../src/domain/model';
import { TestDevice, TestLibrary } from './testWorld';

/** 같은 도서관에서 갈라진 두 기기를 만듭니다 (id가 겹치지 않게 접두어를 다르게) */
function twoDevicesFromSameLibrary() {
  const laptop = new TestLibrary('2026-12-22', new TestDevice({ idPrefix: 'L' }));
  laptop.addTodoMemo('이력서 고치기\n면접 준비하기');
  const desktop = new TestLibrary('2026-12-22', new TestDevice({ idPrefix: 'D' }));
  desktop.library = structuredClone(laptop.library);
  return { laptop, desktop, merger: new LibraryMerger() };
}

describe('LibraryMerger: 두 기기의 도서관 합치기', () => {
  it('양쪽에서 새로 맡긴 자료는 모두 남는다', () => {
    const { laptop, desktop, merger } = twoDevicesFromSameLibrary();
    laptop.addLink('https://ex.com/면접-질문-30선');
    desktop.addLink('https://ex.com/된장찌개-끓이는-법');
    const result = merger.merge(laptop.library, desktop.library);
    expect(result.library.items.map((i) => i.title)).toEqual(['이력서 고치기 외 1개', '면접 질문 30선', '된장찌개 끓이는 법']);
    expect(result.itemsOnlyInOther).toBe(1);
  });

  it('같은 자료를 양쪽에서 고치면 나중에 고친 쪽이 남는다', () => {
    const { laptop, desktop, merger } = twoDevicesFromSameLibrary();
    const itemId = laptop.library.items[0].id;
    laptop.library = laptop.services.editor.setWhenToDoTask(laptop.library, itemId, 0, '금요일 저녁');
    desktop.device.clock.now(); // 데스크톱 시계가 조금 더 늦게
    desktop.device.clock.now();
    desktop.library = desktop.services.editor.setWhenToDoTask(desktop.library, itemId, 0, '토요일 아침');
    expect(merger.merge(laptop.library, desktop.library).library.items[0].tasks[0].when).toBe('토요일 아침');
    expect(merger.merge(desktop.library, laptop.library).library.items[0].tasks[0].when).toBe('토요일 아침');
  });

  it('도장은 양쪽 것을 모두 합친다 (도장은 줄지 않음)', () => {
    const { laptop, desktop, merger } = twoDevicesFromSameLibrary();
    const itemId = laptop.library.items[0].id;
    laptop.library = laptop.services.growth.completeTask(laptop.library, itemId, 0).library;
    desktop.library = desktop.services.growth.completeTask(desktop.library, itemId, 1).library;
    const merged = merger.merge(laptop.library, desktop.library).library;
    expect(merged.stamps.length).toBe(laptop.library.stamps.length + desktop.library.stamps.length);
  });

  it('같은 자료의 할 일을 두 기기에서 따로 해내면 체크가 모두 남고, 꽂힌 상태도 지켜진다', () => {
    const { laptop, desktop, merger } = twoDevicesFromSameLibrary();
    const itemId = laptop.library.items[0].id;
    laptop.library = laptop.services.growth.completeTask(laptop.library, itemId, 0).library;
    for (let i = 0; i < 5; i++) desktop.device.clock.now(); // 데스크톱이 더 나중에 고침
    desktop.library = desktop.services.growth.completeTask(desktop.library, itemId, 1).library;
    for (const merged of [merger.merge(laptop.library, desktop.library).library, merger.merge(desktop.library, laptop.library).library]) {
      expect(merged.items[0].tasks.map((t) => t.done)).toEqual([true, true]);
    }
    // 한쪽에서 모두 해내 서가에 꽂혔으면, 다른 쪽이 나중에 고쳤어도 꽂힌 채로
    laptop.library = laptop.services.growth.completeTask(laptop.library, itemId, 1).library;
    expect(laptop.library.items[0].where).toBe('shelf');
    for (let i = 0; i < 20; i++) desktop.device.clock.now();
    desktop.library = desktop.services.editor.setWhenToDoTask(desktop.library, itemId, 0, '내일');
    expect(merger.merge(desktop.library, laptop.library).library.items[0].where).toBe('shelf');
  });

  it('한쪽에서 방출한 자료는 다른 쪽에서도 지워지고, 지운 뒤에 고친 사본은 살아남는다', () => {
    const { laptop, desktop, merger } = twoDevicesFromSameLibrary();
    const itemId = laptop.library.items[0].id;
    laptop.library = laptop.services.editor.releaseItem(laptop.library, itemId);
    const removed = merger.merge(desktop.library, laptop.library);
    expect(removed.library.items).toEqual([]);
    expect(removed.itemsRemovedByOther).toBe(1);

    // 지운 시각보다 나중에 다른 기기에서 고쳤다면 그 자료는 남김 (사용자가 아직 쓰고 있다는 뜻)
    for (let i = 0; i < 5; i++) desktop.device.clock.now();
    desktop.library = desktop.services.editor.setWhenToDoTask(desktop.library, itemId, 0, '내일');
    expect(merger.merge(laptop.library, desktop.library).library.items.map((i) => i.id)).toEqual([itemId]);
  });

  it('오늘 추천은 지금 없는 자료를 가리키지 않는다', () => {
    const { laptop, desktop, merger } = twoDevicesFromSameLibrary();
    const itemId = laptop.library.items[0].id;
    desktop.library = desktop.services.recommender.refreshForToday(desktop.library).library;
    expect(desktop.library.recommendations.picks).toEqual([`${itemId}:0`]);
    laptop.library = laptop.services.editor.releaseItem(laptop.library, itemId);
    expect(merger.merge(laptop.library, desktop.library).library.recommendations.picks).toEqual([]);
  });

  it('도서관 이름은 나중에 바꾼 쪽, 마지막 백업일은 더 늦은 날', () => {
    const { laptop, desktop, merger } = twoDevicesFromSameLibrary();
    laptop.library = laptop.services.editor.updateLibrarySettings(laptop.library, { libName: '하윤 서재' });
    desktop.library = { ...desktop.library, lastBackupAt: '2026-12-21' };
    const merged = merger.merge(desktop.library, laptop.library).library;
    expect(merged.libName).toBe('하윤 서재');
    expect(merged.lastBackupAt).toBe('2026-12-21');
  });

  it('어느 쪽에서 합쳐도 내용이 같다', () => {
    const { laptop, desktop, merger } = twoDevicesFromSameLibrary();
    laptop.addLink('https://ex.com/면접-질문-30선');
    desktop.addLink('https://ex.com/된장찌개-끓이는-법');
    const sortById = (library: Library) => ({ ...library, items: [...library.items].sort((a, b) => a.id.localeCompare(b.id)) });
    const ab = sortById(merger.merge(laptop.library, desktop.library).library);
    const ba = sortById(merger.merge(desktop.library, laptop.library).library);
    expect(LibraryMerger.sameContent(ab, ba)).toBe(true);
  });
});
