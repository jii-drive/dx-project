import { describe, expect, it } from 'vitest';
import { DroppedTextReader } from '../src/adapters/DroppedTextReader';
import { NoAiHelper } from '../src/adapters/NoAiHelper';
import { AiHelperError, type AiHelper } from '../src/ports/AiHelper';
import { TestDevice, TestLibrary } from './testWorld';

class BrokenAiHelper extends NoAiHelper {
  override readonly isEnabled = true as false;
  override analyzeLink(): Promise<never> {
    return Promise.reject(new AiHelperError('bad-key'));
  }
}

describe('HandOffService: 소냐에게 맡기기', () => {
  it('링크를 규칙으로 분석해 새로운 도서에 꽂고 오늘 추천에 올린다 (AI 꺼짐 표시)', async () => {
    const world = new TestLibrary();
    const outcome = await world.services.handOff.handOffLink(world.library, 'https://ex.com/면접-질문-30선');
    expect(outcome.kind).toBe('placed');
    if (outcome.kind !== 'placed') return;
    expect(outcome.aiNote).toBe('off');
    expect(outcome.item.where).toBe('new');
    expect(outcome.library.recommendations.picks).toContain(outcome.item.id);
  });

  it('같은 링크는 다시 맡지 않는다', async () => {
    const world = new TestLibrary();
    const { handOff } = world.services;
    const first = await handOff.handOffLink(world.library, 'https://ex.com/면접-질문-30선');
    if (first.kind === 'placed') world.library = first.library;
    expect((await handOff.handOffLink(world.library, 'http://www.ex.com/면접-질문-30선/')).kind).toBe('alreadyHandedOff');
  });

  it('AI가 실패하면 규칙으로 이어 가고 이유를 남긴다', async () => {
    const world = new TestLibrary('2026-12-22', new TestDevice({ aiHelper: new BrokenAiHelper() as AiHelper }));
    const outcome = await world.services.handOff.handOffLink(world.library, 'https://ex.com/면접-질문-30선');
    expect(outcome.kind === 'placed' && outcome.aiNote).toBe('failed');
    expect(outcome.kind === 'placed' && outcome.aiError?.code).toBe('bad-key');
  });

  it('창고에 있는 서가의 자료면 먼저 묻고, 다시 배치하면 서가가 돌아온다', async () => {
    const world = new TestLibrary();
    const { handOff, editor } = world.services;
    const cook = world.shelfIdOf('cook');
    world.library = editor.setShelfStored(world.library, cook, true);
    const outcome = await handOff.handOffLink(world.library, 'https://ex.com/된장찌개-끓이는-법');
    expect(outcome.kind).toBe('shelfIsInStorage');
    if (outcome.kind !== 'shelfIsInStorage') return;
    const bringBack = handOff.placeInNewBooks(world.library, outcome.analysis, outcome.aiNote, true);
    expect(bringBack.library.shelves.find((s) => s.id === cook)!.stored).toBe(false);
    const keepStored = handOff.placeInNewBooks(world.library, outcome.analysis, outcome.aiNote, false);
    expect(keepStored.library.shelves.find((s) => s.id === cook)!.stored).toBe(true);
    expect(keepStored.item.shelfId).toBe(cook);
  });

  it('메모는 갈래 · 서가를 직접 정할 수 있다', async () => {
    const world = new TestLibrary();
    const study = world.shelfIdOf('study');
    const outcome = await world.services.handOff.handOffMemo(world.library, '그냥 생각난 것', { branch: 'todo', shelfId: study });
    expect(outcome.kind === 'placed' && outcome.item.branch).toBe('todo');
    expect(outcome.kind === 'placed' && outcome.item.shelfId).toBe(study);
  });

  it('이사하기: 링크만, 중복과 링크 아닌 줄은 센다', async () => {
    const world = new TestLibrary();
    const result = await world.services.handOff.handOffPastedLinks(
      world.library,
      'https://ex.com/면접-질문-30선\n메모 한 줄\nhttps://ex.com/면접-질문-30선\nhttps://www.instagram.com/p/Cx12',
    );
    expect(result.addedItems.length).toBe(2);
    expect(result.alreadyHandedOffCount).toBe(1);
    expect(result.notALinkLineCount).toBe(1);
    expect(result.addedItems[1].unreadable).toBe(true);
  });

  it('입력 판단과 끌어 놓기', () => {
    const { handOff } = new TestLibrary().services;
    expect(handOff.understandLinkBox('  ')).toEqual({ kind: 'empty' });
    expect(handOff.understandLinkBox('a.com/x\nb.com/y')).toEqual({ kind: 'manyLines' });
    expect(handOff.understandLinkBox('오늘 할 일')).toEqual({ kind: 'notALink' });
    expect(handOff.understandLinkBox('- 이력서 고치기\n- 면접 준비')).toEqual({ kind: 'notALink' });
    const fromAddressBar = { getData: (type: string) => (type === 'text/uri-list' ? '# comment\nhttps://a.com/x\n' : 'ignored') };
    expect(DroppedTextReader.readText(fromAddressBar)).toBe('https://a.com/x');
    expect(DroppedTextReader.readText({ getData: (type: string) => (type === 'text/plain' ? ' b.com ' : '') })).toBe('b.com');
  });
});

describe('작은 창의 칸 하나에 넣은 글', () => {
  const { handOff } = new TestLibrary().services;
  it.each([
    ['  ', 'empty'],
    ['https://example.com/a', 'oneLink'],
    ['https://example.com/a\n\nexample.com/b', 'manyLinks'],
    ['이력서 고치기', 'memo'],
    ['면접 때 참고\nhttps://example.com/a', 'memo'],
  ])('%j → %s', (text, kind) => expect(handOff.understandAnything(text)).toBe(kind));
});
