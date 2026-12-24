import { describe, expect, it } from 'vitest';
import { EditRefusedError } from '../src/domain/LibraryEditor';
import { TestLibrary } from './testWorld';

describe('LibraryEditor: 자료 · 서가 고치기', () => {
  it('꽂을 곳은 새로운 도서의 자료만 바꾼다', () => {
    const world = new TestLibrary();
    const { editor } = world.services;
    const cats = world.addLink('https://ex.com/고양이-사진-모음');
    const study = world.shelfIdOf('study');
    const library = editor.moveItemToShelf(world.library, cats.id, study);
    expect(library.items[0].shelfId).toBe(study);
    expect(editor.moveItemToShelf(library, cats.id, 'nope')).toBe(library);
    const unreadable = world.addLink('https://www.instagram.com/p/Cx12ab');
    expect(editor.moveItemToShelf(world.library, unreadable.id, study).items.find((b) => b.id === unreadable.id)!.unreadable).toBe(false);
  });

  it('할 일 고치기: 같은 글은 해낸 상태를 지키고, 모두 지우면 막는다', () => {
    const world = new TestLibrary();
    const { editor, growth } = world.services;
    const memo = world.addTodoMemo('이력서 고치기\n면접 준비하기');
    world.library = growth.completeTask(world.library, memo.id, 0).library;
    const library = editor.rewriteTasks(world.library, memo.id, ['이력서 고치기', ' ', '포트폴리오 다시 쓰기']);
    expect(library.items[0].tasks).toEqual([
      expect.objectContaining({ text: '이력서 고치기', done: true }),
      { text: '포트폴리오 다시 쓰기', done: false },
    ]);
    expect(() => editor.rewriteTasks(library, memo.id, ['', ' '])).toThrow(EditRefusedError);
  });

  it('메모 할 일을 고치면 자동 제목도 따라 바뀌고, 고친 제목은 그대로 둔다', () => {
    const world = new TestLibrary();
    const { editor } = world.services;
    const memo = world.addTodoMemo('- 이력서 고치기\n- 면접 준비하기');
    expect(memo.title).toBe('이력서 고치기 외 1개');
    const library = editor.rewriteTasks(world.library, memo.id, ['이력서 고치기', '면접 준비하기', '지원 회사 고르기']);
    expect(library.items[0].title).toBe('이력서 고치기 외 2개');
    const renamed = { ...library, items: [{ ...library.items[0], title: '이직 준비' }] };
    expect(editor.rewriteTasks(renamed, memo.id, ['하나']).items[0].title).toBe('이직 준비');
  });

  it('할 때를 정하고 지운다', () => {
    const world = new TestLibrary();
    const { editor } = world.services;
    const memo = world.addTodoMemo('이력서 고치기');
    let library = editor.setWhenToDoTask(world.library, memo.id, 0, '금요일 저녁');
    expect(library.items[0].tasks[0].when).toBe('금요일 저녁');
    library = editor.setWhenToDoTask(library, memo.id, 0, '');
    expect(library.items[0].tasks[0].when).toBeUndefined();
  });

  it('서가 미정 다시 분류: 한 줄로 서가를 짐작하고, 못 읽은 링크는 그 줄을 제목으로', () => {
    const world = new TestLibrary();
    const { editor, classifier } = world.services;
    const unreadable = world.addLink('https://www.instagram.com/p/Cx12ab');
    const result = editor.reclassifyWithHint(world.library, unreadable.id, '면접 때 쓸 자기소개 예시', classifier);
    expect(result.shelfId).toBe(world.shelfIdOf('work'));
    expect(result.library.items[0].title).toBe('면접 때 쓸 자기소개 예시');
    expect(result.library.items[0].unreadable).toBe(false);
    expect(editor.reclassifyWithHint(world.library, unreadable.id, '고양이', classifier).shelfId).toBeNull();
  });

  it('위키에 기록하면 한 절이 더해지고 "위키에 있음"이 된다', () => {
    const world = new TestLibrary();
    const { editor, exporter } = world.services;
    const memo = world.addTodoMemo('이력서 고치기');
    const work = memo.shelfId!;
    let library = editor.appendToShelfWiki(world.library, work, memo.id, exporter.wikiSectionFor(memo));
    expect(library.shelves.find((s) => s.id === work)!.wiki).toBe('# 커리어 서가\n\n## 이력서 고치기\n- 이력서 고치기\n- [[이력서 고치기]]\n');
    expect(library.items[0].inWiki).toBe(true);
    library = editor.appendToShelfWiki(library, work, memo.id, '## 둘째\n');
    expect(library.shelves.find((s) => s.id === work)!.wiki).toContain('[[이력서 고치기]]\n\n## 둘째');
    expect(library.stamps.length).toBe(0);
  });

  it('고치면 고친 시각(updatedAt)이 새로 찍힌다 (동기화의 "나중에 고친 쪽" 판단에 씀)', () => {
    const world = new TestLibrary();
    const memo = world.addTodoMemo('이력서 고치기');
    const library = world.services.editor.setWhenToDoTask(world.library, memo.id, 0, '토요일');
    expect(library.items[0].updatedAt).toBeGreaterThan(memo.updatedAt);
  });

  it('방출하면 지운 기록이 남는다', () => {
    const world = new TestLibrary();
    const cats = world.addLink('https://ex.com/고양이-사진-모음');
    const library = world.services.editor.releaseItem(world.library, cats.id);
    expect(library.items).toEqual([]);
    expect(library.removedItems.map((r) => r.id)).toEqual([cats.id]);
  });
});

describe('꽂힌 책을 다른 서가로 옮기기 (12/24)', () => {
  function shelvedKnowledge() {
    const world = new TestLibrary();
    const { editor, growth } = world.services;
    const link = world.addLink('https://ex.com/a');
    const study = world.shelfIdOf('study');
    const other = world.library.shelves.find((shelf) => shelf.id !== study)!.id;
    const knowledge = { ...world.library.items[0], branch: 'know' as const, tasks: [], shelfId: study, title: '어포던스', summary: ['행동 유도성'] };
    world.library = growth.absorbKnowledge(editor.replaceItem(world.library, knowledge), link.id).library;
    return { world, id: link.id, study, other, wikiOf: (shelfId: string) => world.library.shelves.find((shelf) => shelf.id === shelfId)!.wiki };
  }

  it('도장은 원래 서가에 남고, 책과 위키 글은 새 서가로 간다. 되돌리면 제자리', () => {
    const { world, id, study, other, wikiOf } = shelvedKnowledge();
    const { editor } = world.services;
    const stamps = world.library.stamps;
    const moved = editor.moveShelvedBook(world.library, id, other);
    world.library = moved.library;
    expect(moved.movedWiki).toBe(true);
    expect(world.library.stamps).toEqual(stamps);
    expect(stamps[0].shelfId).toBe(study);
    expect(world.library.items[0]).toMatchObject({ shelfId: other, where: 'shelf', inWiki: true });
    expect(wikiOf(other)).toContain('## 어포던스\n- 행동 유도성\n- [[어포던스]]');
    expect(wikiOf(study)).not.toContain('어포던스');
    world.library = editor.moveShelvedBook(world.library, id, study).library;
    expect(wikiOf(study)).toContain('[[어포던스]]');
    expect(world.library.stamps).toEqual(stamps);
  });

  it('위키 글을 못 찾으면 다시 기록할 수 있게 하고, 창고에 있는 서가 · 새로운 도서의 책은 옮기지 않는다', () => {
    const { world, id, study, other, wikiOf } = shelvedKnowledge();
    const { editor } = world.services;
    const rewritten = editor.replaceShelfWiki(world.library, study, '# 공부\n내가 다시 쓴 글');
    const moved = editor.moveShelvedBook(rewritten, id, other);
    expect(moved).toMatchObject({ movedWiki: false, library: { items: [{ shelfId: other, inWiki: false }] } });
    expect(moved.library.shelves.find((shelf) => shelf.id === study)!.wiki).toBe('# 공부\n내가 다시 쓴 글');
    expect(wikiOf(other)).not.toContain('어포던스');
    const stored = editor.setShelfStored(world.library, other, true);
    expect(editor.moveShelvedBook(stored, id, other).library).toBe(stored);
    const fresh = world.addLink('https://ex.com/b');
    expect(editor.moveShelvedBook(world.library, fresh.id, other).library).toBe(world.library);
  });
});
