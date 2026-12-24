import { describe, expect, it } from 'vitest';
import { NoAiHelper } from '../src/adapters/NoAiHelper';
import type { ItemAnalysis } from '../src/domain/ItemClassifier';
import type { Shelf } from '../src/domain/model';
import { AiHelperError, type AiHelper, type LinkContext } from '../src/ports/AiHelper';
import type { PageInfo, PageReader } from '../src/ports/PageReader';
import { TestDevice, TestLibrary } from './testWorld';

/** 중계 대신: 정해 둔 페이지를 돌려주고, 몇 번 읽었는지 셈 */
class FakePageReader implements PageReader {
  readCount = 0;
  constructor(private readonly page: PageInfo | null) {}
  async read(): Promise<PageInfo | null> {
    this.readCount++;
    return this.page;
  }
}

/**
 * 링크 읽기 skill을 흉내 내는 가짜 사서: 맛집 링크는 확신이 낮다고 답하고,
 * 사용자가 갈래를 고르면(chosenBranch) 그 갈래로 할 일 · 요약을 채웁니다. 받은 재료를 기록합니다.
 */
class ScriptedLibrarian implements AiHelper {
  groupTopics = () => Promise.resolve([]);
  designTheme = () => Promise.resolve({});
  readonly isEnabled = true;
  readonly contexts: LinkContext[] = [];
  checkConnection = async () => undefined;
  summarize = async () => ['요약'];
  pickOne = async () => ({ key: '', why: '' });
  analyzeMemo = async (): Promise<never> => Promise.reject(new AiHelperError('no-key'));
  async analyzeLink(link: string, _shelves: Shelf[], context: LinkContext = {}): Promise<ItemAnalysis> {
    this.contexts.push(context);
    const branch = context.chosenBranch ?? 'know';
    const analysis: ItemAnalysis = {
      title: context.page?.title ?? '성수 카페',
      type: 'link',
      src: link,
      via: 'ex.com',
      branch,
      shelfId: null,
      tasks: branch === 'todo' ? [{ text: '가 볼 날 정하기', done: false }, { text: '예약하기', done: false }] : [],
      summary: branch === 'know' ? ['성수동 카페 7곳', '주말엔 붐빔', '대부분 11시 열음'] : [],
      linkKind: '맛집·카페·여행지',
      needsBranchChoice: !context.chosenBranch,
      readFrom: context.page ? 'text' : 'link-only',
    };
    return analysis;
  }
}

const cafePage: PageInfo = { title: '성수동 감성 카페 7곳', description: '주말 데이트 코스', text: '1. 카페 A …' };

function worldWith(ai: AiHelper, pageReader: PageReader) {
  return new TestLibrary('2026-12-23', new TestDevice({ day: '2026-12-23', aiHelper: ai, pageReader }));
}

describe('링크 읽기: 페이지를 읽고, 헷갈리면 묻고, 고른 갈래로 정리', () => {
  it('AI 도움이 켜져 있으면 페이지를 읽어 함께 주고, 확신이 낮으면 "확인 필요"로 둔다', async () => {
    const librarian = new ScriptedLibrarian();
    const pages = new FakePageReader(cafePage);
    const world = worldWith(librarian, pages);
    const outcome = await world.services.handOff.handOffLink(world.library, 'https://ex.com/cafe');
    expect(outcome.kind).toBe('placed');
    if (outcome.kind !== 'placed') return;
    expect(librarian.contexts[0].page).toEqual(cafePage);
    expect(outcome.item).toMatchObject({ branchCheck: 'ask', linkKind: '맛집·카페·여행지', readFrom: 'text', title: '성수동 감성 카페 7곳' });
  });

  it('"할 일로 구분해 줘"를 고르면 그 갈래로 할 일을 다시 나누고, 고른 것으로 표시한다', async () => {
    const world = worldWith(new ScriptedLibrarian(), new FakePageReader(cafePage));
    const { handOff } = world.services;
    const placed = await handOff.handOffLink(world.library, 'https://ex.com/cafe');
    if (placed.kind !== 'placed') throw new Error('not placed');
    const chosen = (await handOff.chooseBranch(placed.library, placed.item.id, 'todo'))!;
    expect(chosen.aiFailed).toBe(false);
    expect(chosen.item).toMatchObject({ branch: 'todo', branchCheck: 'user' });
    expect(chosen.item.tasks.map((task) => task.text)).toEqual(['가 볼 날 정하기', '예약하기']);
    expect(chosen.library.recommendations.picks.some((key) => key.startsWith(chosen.item.id + ':'))).toBe(true);
  });

  it('같은 종류를 같은 갈래로 2번 고르면, 세 번째부터는 묻지 않고 그 갈래로 정한다', async () => {
    const librarian = new ScriptedLibrarian();
    const world = worldWith(librarian, new FakePageReader(cafePage));
    const { handOff } = world.services;
    for (const link of ['https://ex.com/cafe-1', 'https://ex.com/cafe-2']) {
      const placed = await handOff.handOffLink(world.library, link);
      if (placed.kind !== 'placed') throw new Error('not placed');
      world.library = (await handOff.chooseBranch(placed.library, placed.item.id, 'todo'))!.library;
    }
    const third = await handOff.handOffLink(world.library, 'https://ex.com/cafe-3');
    expect(third.kind === 'placed' && third.item.branch).toBe('todo');
    expect(third.kind === 'placed' && third.item.branchCheck).toBeUndefined();
    expect(librarian.contexts.at(-2)!.habits).toEqual(['맛집·카페·여행지 → 할 일 2번']);
  });

  it('AI 도움이 꺼져 있으면 페이지를 읽지 않는다 (링크 주소를 서버로 보내지 않음)', async () => {
    const pages = new FakePageReader(cafePage);
    const world = worldWith(new NoAiHelper(), pages);
    await world.services.handOff.handOffLink(world.library, 'https://ex.com/cafe');
    expect(pages.readCount).toBe(0);
  });

  it('AI가 실패하면 규칙이 읽어 온 페이지 제목으로 판단한다', async () => {
    class BrokenAi extends NoAiHelper {
      override readonly isEnabled = true as false;
      override analyzeLink(): Promise<never> {
        return Promise.reject(new AiHelperError('timeout'));
      }
    }
    const world = worldWith(new BrokenAi(), new FakePageReader({ title: '10분 홈트 따라 하기', description: '', text: '' }));
    const outcome = await world.services.handOff.handOffLink(world.library, 'https://youtube.com/watch?v=abc');
    expect(outcome.kind === 'placed' && outcome.item).toMatchObject({ title: '10분 홈트 따라 하기', branch: 'todo' });
  });

  it('AI 도움 없이 갈래를 고르면 갈래만 바꾸고, 해낸 할 일이 있으면 바꾸지 않는다', async () => {
    const world = new TestLibrary('2026-12-23');
    const { handOff, growth } = world.services;
    const know = world.addLink('https://ex.com/a-b-c-d');
    const chosen = (await handOff.chooseBranch(world.library, know.id, 'todo'))!;
    expect(chosen.aiFailed).toBe(true);
    expect(chosen.item.tasks).toEqual([{ text: '원본 열어 할 일 정리하기', done: false }]);
    const halfDone = growth.completeTask(chosen.library, know.id, 0).library;
    expect(await handOff.chooseBranch(halfDone, know.id, 'know')).toBeNull();
  });
});

describe('습득할 때 요약을 서가 위키에', () => {
  it('요약이 있는 지식을 습득하면 위키에 한 절을 더하고, 위키에 있음으로 표시한다', () => {
    const world = new TestLibrary('2026-12-23');
    const study = world.shelfIdOf('study');
    const item = world.addLink('https://ex.com/a-b-c-d');
    world.library = world.services.editor.replaceItem(world.library, { ...item, branch: 'know', shelfId: study, summary: ['첫째 줄', '둘째 줄', '셋째 줄', '넷째 줄'] });
    const result = world.services.growth.absorbKnowledge(world.library, item.id);
    const shelf = result.library.shelves.find((s) => s.id === study)!;
    expect(result.wroteToWiki).toBe(true);
    expect(shelf.wiki).toContain('- 넷째 줄');
    expect(result.library.items.find((i) => i.id === item.id)!.inWiki).toBe(true);
    expect(result.newStamps.map((stamp) => stamp.kind)).toEqual(['absorb']);
  });

  it('요약이 없거나 이미 위키에 있으면 위키를 건드리지 않는다', () => {
    const world = new TestLibrary('2026-12-23');
    const study = world.shelfIdOf('study');
    const item = world.addLink('https://ex.com/a-b-c-d');
    world.library = world.services.editor.replaceItem(world.library, { ...item, branch: 'know', shelfId: study, summary: [] });
    const result = world.services.growth.absorbKnowledge(world.library, item.id);
    expect(result.wroteToWiki).toBe(false);
    expect(result.library.shelves.find((s) => s.id === study)!.wiki).toBe(world.library.shelves.find((s) => s.id === study)!.wiki);
  });
});
