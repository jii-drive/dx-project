import { describe, expect, it } from 'vitest';
import { ItemFile } from '../src/domain/ItemFile';
import { EditRefusedError } from '../src/domain/LibraryEditor';
import { LibraryLookup } from '../src/domain/LibraryLookup';
import { MarkdownExporter } from '../src/domain/MarkdownExporter';
import { ShelfWiki } from '../src/domain/ShelfWiki';
import { TestLibrary } from './testWorld';

const exporter = new MarkdownExporter();

/** 할 일 셋(하나는 해냄, 하나는 "내일")과 요약 · 메모가 있는 자료 */
function worldWithTodo() {
  const world = new TestLibrary();
  const { editor, growth } = world.services;
  const memo = world.addTodoMemo('이력서 고치기\n면접 준비하기\n회사 고르기');
  const study = world.shelfIdOf('study');
  world.library = editor.moveItemToShelf(world.library, memo.id, study);
  world.library = growth.completeTask(world.library, memo.id, 0).library;
  world.library = editor.setWhenToDoTask(world.library, memo.id, 1, '내일');
  world.library = editor.replaceItem(world.library, { ...item(world, memo.id), summary: ['한 줄', '- 두 줄 (참고)'], note: '원문\n\n## 할 일\n- [ ] 메모 속 글' });
  return { world, id: memo.id, study };
}
const item = (world: TestLibrary, id: string) => LibraryLookup.findItem(world.library, id)!;
const bodyOf = (world: TestLibrary, id: string) => ItemFile.split(exporter.itemMarkdown(world.library, item(world, id))).body;
const save = (world: TestLibrary, id: string, body: string) => {
  const result = world.services.editor.rewriteItemFromFile(world.library, id, body);
  world.library = result.library;
  return result;
};

describe('자료 파일 고치기 (폴더 PC)', () => {
  it('고치지 않고 저장하면 자료가 그대로다 (메모 속 "## 할 일"도 메모로 남는다)', () => {
    const { world, id } = worldWithTodo();
    const before = item(world, id);
    expect(save(world, id, bodyOf(world, id))).toMatchObject({ newlyChecked: [], keptDone: false, movedToNote: false });
    expect({ ...item(world, id), updatedAt: before.updatedAt }).toEqual(before);
  });

  it('파일 정보와 본문을 이어 붙이면 원래 글과 같다', () => {
    const { world, id } = worldWithTodo();
    const text = exporter.itemMarkdown(world.library, item(world, id));
    const { info, body } = ItemFile.split(text);
    expect(info + body).toBe(text);
    expect(body.startsWith('# ')).toBe(true);
    expect(ItemFile.split('# 위키\n---\n글')).toEqual({ info: '', body: '# 위키\n---\n글' });
  });

  it('글만 고치면 해낸 것과 할 때를 지키고, "(내일)"을 지우면 할 때도 지운다', () => {
    const { world, id } = worldWithTodo();
    save(world, id, bodyOf(world, id).replace('이력서 고치기\n', '이력서 새로 쓰기\n').replace('면접 준비하기 (내일)', '모의 면접하기 (내일)'));
    expect(item(world, id).tasks[0]).toMatchObject({ text: '이력서 새로 쓰기', done: true });
    expect(item(world, id).tasks[1]).toMatchObject({ text: '모의 면접하기', when: '내일', dueOn: expect.any(String) });
    save(world, id, bodyOf(world, id).replace(' (내일)', ''));
    expect(item(world, id).tasks[1]).toEqual({ text: '모의 면접하기', done: false });
  });

  it('줄을 지우거나 순서를 바꾸거나 더해도 짝이 섞이지 않는다', () => {
    const { world, id } = worldWithTodo();
    save(world, id, '# 이직\n## 할 일\n- [ ] 새 일\n회사 고르기\n- [x] 이력서 고치기\n- [ ] \n');
    expect(item(world, id).tasks).toEqual([{ text: '새 일', done: false }, { text: '회사 고르기', done: false }, expect.objectContaining({ text: '이력서 고치기', done: true })]);
  });

  it('새로 체크하면 해낸 것이 되어 도장이 찍히고, 모두 해내면 꽂힌다. 해낸 체크는 풀리지 않는다', () => {
    const { world, id, study } = worldWithTodo();
    const stamps = world.library.stamps.length;
    const { newlyChecked, keptDone } = save(world, id, bodyOf(world, id).replaceAll('- [ ]', '- [@]').replaceAll('- [x]', '- [ ]').replaceAll('- [@]', '- [x]'));
    expect({ newlyChecked, keptDone }).toEqual({ newlyChecked: [1, 2], keptDone: true });
    const grown = world.services.growth.completeTasksCheckedInFile(world.library, id, newlyChecked);
    expect(grown).toMatchObject({ wasShelved: true, shelfLevelUp: { fromLevel: 1, toLevel: 2 } });
    expect(grown.newStamps.map((stamp) => stamp.kind)).toEqual(['small', 'small', 'done']);
    expect(grown.library.stamps.filter((stamp) => stamp.shelfId === study)).toHaveLength(stamps + 3);
  });

  it('남은 할 일을 지워 모두 해낸 자료가 되면 서가에 꽂힌다', () => {
    const { world, id } = worldWithTodo();
    save(world, id, '# 이직\n## 할 일\n- [x] 이력서 고치기');
    expect(world.services.growth.completeTasksCheckedInFile(world.library, id, [])).toMatchObject({ wasShelved: true, newStamps: [{ kind: 'done' }] });
  });

  it('제목이나 할 일이 없으면 까닭을 말하고, 꽂힌 책에는 할 일을 더하지 않는다', () => {
    const { world, id } = worldWithTodo();
    expect(() => save(world, id, '## 할 일\n- [ ] 하나')).toThrow(EditRefusedError);
    expect(() => save(world, id, '# 제목\n## 할 일\n')).toThrow('할 일이 하나는');
    world.library = world.services.growth.completeTasksCheckedInFile(world.library, id, [1, 2]).library;
    expect(() => save(world, id, bodyOf(world, id).replace('## 할 일\n', '## 할 일\n- [x] 또 하나\n'))).toThrow('꽂힌 책');
    save(world, id, bodyOf(world, id).replace('회사 고르기', '회사 세 곳 고르기'));
    expect(item(world, id)).toMatchObject({ where: 'shelf', tasks: [{}, {}, { text: '회사 세 곳 고르기', done: true }] });
  });

  it('칸 밖에 쓴 글과 지식 자료의 할 일은 버리지 않고 내 메모로 옮긴다', () => {
    const world = new TestLibrary();
    const know = world.addLink('https://ex.com/a');
    const branch = { ...item(world, know.id), branch: 'know' as const, tasks: [] };
    world.library = world.services.editor.replaceItem(world.library, branch);
    expect(save(world, know.id, '# 제목\n덧붙인 글\n## 사서 요약\n- 요약\n## 할 일\n- [ ] 해 보기\n## 내 메모\n원래 메모').movedToNote).toBe(true);
    expect(item(world, know.id)).toMatchObject({ title: '제목', summary: ['요약'], tasks: [], note: '원래 메모\n\n덧붙인 글\n## 할 일\n- [ ] 해 보기' });
  });

  it('제목을 바꾸면 위키의 [[이름]]도 따라 바뀐다', () => {
    const { world, id, study } = worldWithTodo();
    const before = item(world, id);
    world.library = world.services.editor.appendToShelfWiki(world.library, study, id, exporter.wikiSectionFor(before));
    save(world, id, bodyOf(world, id).replace(/^# .*/, () => '# 이직 $& 준비'));
    const wiki = LibraryLookup.findShelf(world.library, study)!.wiki;
    expect(wiki).toContain('[[이직 $& 준비]]');
    expect(ShelfWiki.sectionFor(wiki, item(world, id))).toBeDefined();
  });
});
