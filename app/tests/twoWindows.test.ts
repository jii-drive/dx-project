import { describe, expect, it } from 'vitest';
import { LibraryMerger } from '../src/domain/LibraryMerger';
import type { Library } from '../src/domain/model';
import { FakeWindows, MemoryStorage, TestDevice, TestLibrary } from './testWorld';

/** 알림을 듣고 저장소를 다시 읽는 일이 끝나기를 기다림 */
const settle = () => new Promise((resolve) => setTimeout(resolve, 0));

async function openTwoWindows() {
  const storage = new MemoryStorage();
  const windows = new FakeWindows();
  const big = new TestDevice({ storage, otherWindows: windows.windowNamed('big'), idPrefix: 'big' });
  const mini = new TestDevice({ storage, otherWindows: windows.windowNamed('mini'), idPrefix: 'mini' });
  // 두 창은 같은 컴퓨터라 시계도 하나
  mini.clock.now = () => big.clock.now();
  storage.library = big.services.factory.createEmptyLibrary({ shelfKinds: ['study'] });
  await big.services.keeper.loadFromThisDevice();
  await mini.services.keeper.loadFromThisDevice();
  const addMemo = (device: TestDevice, base: Library, text: string) =>
    device.services.editor.addAnalyzedItem(base, device.services.classifier.analyzeMemo(text, base.shelves, { branch: 'todo', shelfId: base.shelves[0].id }), true).library;
  return { storage, big, mini, addMemo };
}

describe('큰 창과 작은 창을 함께 열었을 때', () => {
  it('작은 창에서 맡긴 것이 큰 창에도 바로 보인다', async () => {
    const { big, mini, addMemo } = await openTwoWindows();
    await mini.services.keeper.replace(addMemo(mini, mini.services.keeper.current!, '이력서 고치기'));
    await settle();
    expect(big.services.keeper.current!.items).toHaveLength(1);
  });

  it('사서가 읽는 사이 다른 창에서 고쳐도 둘 다 남는다', async () => {
    const { storage, big, mini, addMemo } = await openTwoWindows();
    const beforeReading = mini.services.keeper.current!;
    await big.services.keeper.replace(addMemo(big, big.services.keeper.current!, '큰 창에서 맡긴 것'));
    await settle();
    await mini.services.keeper.replace(addMemo(mini, beforeReading, '작은 창에서 맡긴 것'));
    await settle();
    expect(storage.library!.items).toHaveLength(2);
    expect(big.services.keeper.current!.items).toHaveLength(2);
  });

  it('방출한 책은 다른 창이 옛 도서관을 저장해도 되살아나지 않는다', async () => {
    const { storage, big, mini, addMemo } = await openTwoWindows();
    await big.services.keeper.replace(addMemo(big, big.services.keeper.current!, '지울 것'));
    await settle();
    const stale = mini.services.keeper.current!;
    await big.services.keeper.replace(big.services.editor.releaseItem(big.services.keeper.current!, stale.items[0].id));
    await settle();
    await mini.services.keeper.replace(addMemo(mini, stale, '남길 것'));
    expect(storage.library!.items.map((item) => item.tasks[0].text)).toEqual(['남길 것']);
  });

  it('백업 불러오기는 합치지 않고 통째로 바꾼다', async () => {
    const { storage, big, mini, addMemo } = await openTwoWindows();
    const backup = big.services.keeper.current!;
    await mini.services.keeper.replace(addMemo(mini, mini.services.keeper.current!, '백업 뒤에 맡긴 것'));
    await settle();
    await big.services.keeper.replace(backup, 'import');
    await settle();
    expect(storage.library!.items).toHaveLength(0);
    expect(mini.services.keeper.current!.items).toHaveLength(0);
  });

  it('한 창에서 도서관을 지우면 다른 창에 알리고, 그 창도 들고 있지 않는다', async () => {
    const { big, mini } = await openTwoWindows();
    let told = false;
    mini.services.keeper.onForgottenInAnotherWindow(() => (told = true));
    await big.services.keeper.forgetOnThisDevice();
    await settle();
    expect(told).toBe(true);
    expect(mini.services.keeper.current).toBeNull();
  });

  it('이 창에서 고친 것을 옛 저장본과 합쳐도 고친 그대로다 (합치기가 고침을 되돌리지 않음)', () => {
    const world = new TestLibrary();
    const { editor, growth, recommender } = world.services;
    const todo = world.addTodoMemo('이력서 고치기\n포트폴리오 쓰기');
    const before = editor.moveItemToShelf(world.library, todo.id, world.shelfIdOf('study'));
    const shelfId = world.shelfIdOf('study');
    const edits: Library[] = [
      growth.completeTask(before, todo.id, 0).library,
      editor.rewriteTasks(before, todo.id, ['이력서 고치기']),
      editor.setWhenToDoTask(before, todo.id, 0, '내일'),
      editor.releaseItem(before, todo.id),
      editor.setShelfStored(before, shelfId, true),
      editor.replaceShelfWiki(before, shelfId, '# 새 위키'),
      editor.updateLibrarySettings(before, { libName: '새 이름' }),
      recommender.refreshForToday(before).library,
    ];
    for (const edited of edits) expect(LibraryMerger.sameContent(new LibraryMerger().merge(edited, before).library, edited)).toBe(true);
  });
});
