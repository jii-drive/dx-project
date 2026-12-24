import { describe, expect, it } from 'vitest';
import { ItemFile } from '../src/domain/ItemFile';
import { LibraryLookup } from '../src/domain/LibraryLookup';
import { MarkdownExporter } from '../src/domain/MarkdownExporter';
import type { Item } from '../src/domain/model';
import { ShelfWiki } from '../src/domain/ShelfWiki';
import { SummaryText } from '../src/domain/SummaryText';
import { TestLibrary } from './testWorld';

const exporter = new MarkdownExporter();
const recipe = {
  title: '김치찌개',
  branch: 'todo',
  summary: ['> 7분이면 끝나는 김치찌개', '### 준비물', '쌀뜨물 700ml', '김치 3줌'],
  tasks: [{ text: '김치 볶기', detail: '중불에서 3분 볶는다', done: true, doneAt: '2026-12-24' }, { text: '끓이기', done: false, when: '내일' }],
} as Partial<Item>;
const article = {
  title: '금리와 전세',
  branch: 'know',
  summary: ['> 금리가 오르면 월세가 는다', '### 까닭', '대출 이자가 늘어난다', '### 예외', '현금이 많으면 다르다'],
  tasks: [],
} as Partial<Item>;

function worldWith(content: Partial<Item>) {
  const world = new TestLibrary();
  const id = world.addLink('https://ex.com/a').id;
  world.library = world.services.editor.replaceItem(world.library, { ...LibraryLookup.findItem(world.library, id)!, shelfId: world.shelfIdOf('study'), ...content });
  return { world, id, item: () => LibraryLookup.findItem(world.library, id)! };
}

describe('자세한 정리: 결론 · 소제목 · 준비물 · 단계 설명 (12/24)', () => {
  it.each([recipe, article])('파일로 적고 고치지 않은 채 저장하면 그대로다: $title', (content) => {
    const { world, id, item } = worldWith(content);
    const before = item();
    const { body } = ItemFile.split(exporter.itemMarkdown(world.library, before));
    const saved = world.services.editor.rewriteItemFromFile(world.library, id, body);
    expect(saved).toMatchObject({ newlyChecked: [], keptDone: false, movedToNote: false });
    expect({ ...LibraryLookup.findItem(saved.library, id)!, updatedAt: before.updatedAt }).toEqual(before);
  });

  it('파일에서 단계 설명을 고치고 · 더하고 · 지울 수 있다', () => {
    const { world, id, item } = worldWith(recipe);
    const text = exporter.itemMarkdown(world.library, item());
    expect(text).toContain('- [x] 김치 볶기\n  - 중불에서 3분 볶는다\n- [ ] 끓이기 (내일)');
    const edited = ItemFile.split(text).body.replace('\n  - 중불에서 3분 볶는다', '').replace('끓이기 (내일)', '끓이기 (내일)\n  - 5분\n    더 끓인다');
    const tasks = LibraryLookup.findItem(world.services.editor.rewriteItemFromFile(world.library, id, edited).library, id)!.tasks;
    expect(tasks).toEqual([{ text: '김치 볶기', done: true, doneAt: '2026-12-24' }, { text: '끓이기', done: false, when: '내일', detail: '5분 더 끓인다' }]);
  });

  it('위키에는 줄이지 않고 소제목까지 넣고, 한 덩어리로 읽고 옮길 수 있다', () => {
    const { world, id, item } = worldWith(article);
    const { library } = world.services.growth.absorbKnowledge(world.library, id);
    const wiki = LibraryLookup.findShelf(library, item().shelfId)!.wiki;
    expect(wiki).toContain('## 금리와 전세\n> 금리가 오르면 월세가 는다\n\n### 까닭\n- 대출 이자가 늘어난다\n\n### 예외\n- 현금이 많으면 다르다\n- [[금리와 전세]]');
    expect(ShelfWiki.sectionFor(wiki, item())?.lines).toEqual(item().summary);
    expect(ShelfWiki.takeOut(wiki, item()).taken).toContain('### 예외');
  });

  it('할 일은 위키에 준비물과, 설명을 붙인 순서로 남는다', () => {
    expect(SummaryText.linesForWiki(recipe as Item)).toEqual([...recipe.summary!, '### 순서', '김치 볶기: 중불에서 3분 볶는다', '끓이기']);
    expect(SummaryText.plain(recipe.summary!)).toEqual(['7분이면 끝나는 김치찌개', '쌀뜨물 700ml', '김치 3줌']);
  });

  it('자료 펼치기에서 할 일 글만 고치면 그 자리의 설명을 이어받는다', () => {
    const { world, id } = worldWith({ ...recipe, tasks: [{ text: '김치 볶기', detail: '3분', done: false }, { text: '끓이기', done: false }] });
    const editTasks = (lines: string[]) => LibraryLookup.findItem(world.services.editor.rewriteTasks(world.library, id, lines), id)!.tasks;
    expect(editTasks(['묵은지 볶기', '끓이기'])[0]).toEqual({ text: '묵은지 볶기', detail: '3분', done: false });
    expect(editTasks(['끓이기', '김치 볶기'])[1].detail).toBe('3분');
    expect(editTasks(['장보기', '묵은지 볶기', '끓이기'])[1].detail).toBeUndefined();
  });
});
