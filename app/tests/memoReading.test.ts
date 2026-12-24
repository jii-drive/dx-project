import { describe, expect, it } from 'vitest';
import type { ItemAnalysis } from '../src/domain/ItemClassifier';
import type { Shelf } from '../src/domain/model';
import { AiHelperError, type AiHelper, type MemoContext } from '../src/ports/AiHelper';
import { TestDevice, TestLibrary } from './testWorld';

/**
 * 메모 읽기 skill(src/ai/memo-reading-skill.md)을 흉내 내는 가짜 사서.
 * "이력서"는 단계로 나눠 보완하고, "파스타집"은 확신이 낮다고 답합니다. 받은 메모와 재료를 기록합니다.
 */
class ScriptedMemoLibrarian implements AiHelper {
  groupTopics = () => Promise.resolve([]);
  designTheme = () => Promise.resolve({});
  readonly isEnabled = true;
  readonly memos: { memo: string; context: MemoContext }[] = [];
  checkConnection = async () => undefined;
  summarize = async () => ['요약'];
  pickOne = async () => ({ key: '', why: '' });
  analyzeLink = async (): Promise<never> => Promise.reject(new AiHelperError('no-key'));
  async analyzeMemo(memo: string, shelves: Shelf[], context: MemoContext): Promise<ItemAnalysis> {
    this.memos.push({ memo, context });
    const work = shelves.find((s) => s.kind === 'work')?.id ?? null;
    if (memo.includes('파스타집')) {
      const branch = context.chosenBranch ?? 'know';
      return {
        title: '연남동 파스타집', type: 'memo', branch, shelfId: null,
        tasks: branch === 'todo' ? [{ text: '가 볼 날 정하기', done: false }] : [],
        summary: branch === 'know' ? ['연남동 파스타집 목록'] : [],
        linkKind: '가 볼 곳', needsBranchChoice: !context.chosenBranch, note: memo,
      };
    }
    return {
      title: '이력서 고치기', type: 'memo', branch: context.chosenBranch ?? 'todo', shelfId: work,
      tasks: [{ text: '지난 경력 한 줄씩 적기', done: false }, { text: '지원할 곳에 맞춰 고치기', done: false }, { text: '맞춤법 보기', done: false }],
      summary: [], linkKind: '할 일 목록', note: memo, tasksSplitByLibrarian: true,
    };
  }
}

function worldWith(ai: AiHelper) {
  return new TestLibrary('2026-12-23', new TestDevice({ day: '2026-12-23', aiHelper: ai }));
}

describe('메모 읽기: "사서가 정하기"면 사서가 메모를 읽고 정리 (12/23)', () => {
  it('사서가 정하기로 두면 메모를 읽어 갈래 · 서가를 정하고, 큰 할 일은 단계로 보완하며 원문은 내 메모로 남긴다', async () => {
    const librarian = new ScriptedMemoLibrarian();
    const world = worldWith(librarian);
    const outcome = await world.services.handOff.handOffMemo(world.library, '이력서 고치기');
    expect(outcome.kind).toBe('placed');
    if (outcome.kind !== 'placed') return;
    expect(librarian.memos[0].context.today).toBe('2026-12-23');
    expect(outcome.item.tasks.map((t) => t.text)).toEqual(['지난 경력 한 줄씩 적기', '지원할 곳에 맞춰 고치기', '맞춤법 보기']);
    expect(outcome.item.shelfId).toBe(world.shelfIdOf('work'));
    expect(outcome.item.note).toBe('이력서 고치기');
    expect(outcome.aiNote).toBeNull();
  });

  it('갈래만 직접 고르면 그 갈래를 지키고, 꽂을 곳은 사서가 정한다', async () => {
    const librarian = new ScriptedMemoLibrarian();
    const world = worldWith(librarian);
    const outcome = await world.services.handOff.handOffMemo(world.library, '이력서 고치기', { branch: 'know' });
    expect(librarian.memos[0].context.chosenBranch).toBe('know');
    expect(outcome.kind === 'placed' && outcome.item.branch).toBe('know');
  });

  it('꽂을 곳을 직접 고르면 사서의 짐작보다 사용자의 서가가 앞선다', async () => {
    const world = worldWith(new ScriptedMemoLibrarian());
    const study = world.shelfIdOf('study');
    const outcome = await world.services.handOff.handOffMemo(world.library, '이력서 고치기', { shelfId: study });
    expect(outcome.kind === 'placed' && outcome.item.shelfId).toBe(study);
  });

  it('갈래와 꽂을 곳을 모두 직접 고르면 메모를 AI에게 보내지 않는다', async () => {
    const librarian = new ScriptedMemoLibrarian();
    const world = worldWith(librarian);
    await world.services.handOff.handOffMemo(world.library, '이력서 고치기', { branch: 'todo', shelfId: null });
    expect(librarian.memos).toEqual([]);
  });

  it('헷갈리면 "확인 필요"로 두고, 고른 갈래로 원문을 다시 읽어 정리한다', async () => {
    const librarian = new ScriptedMemoLibrarian();
    const world = worldWith(librarian);
    const outcome = await world.services.handOff.handOffMemo(world.library, '연남동 파스타집 리스트');
    if (outcome.kind !== 'placed') throw new Error('placed 아님');
    expect(outcome.item.branchCheck).toBe('ask');
    const chosen = await world.services.handOff.chooseBranch(outcome.library, outcome.item.id, 'todo');
    expect(chosen!.aiFailed).toBe(false);
    expect(librarian.memos[1]).toMatchObject({ memo: '연남동 파스타집 리스트', context: { chosenBranch: 'todo' } });
    expect(chosen!.item.tasks.map((t) => t.text)).toEqual(['가 볼 날 정하기']);
  });

  it('AI가 꺼져 있거나 실패하면 규칙대로 맡는다 (키 없이도 핵심 흐름은 됨)', async () => {
    const off = new TestLibrary('2026-12-23');
    const offOutcome = await off.services.handOff.handOffMemo(off.library, '이력서 고치기');
    expect(offOutcome.kind === 'placed' && offOutcome.aiNote).toBe('off');
    expect(offOutcome.kind === 'placed' && offOutcome.item.tasks.map((t) => t.text)).toEqual(['이력서 고치기']);

    const broken = new ScriptedMemoLibrarian();
    broken.analyzeMemo = () => Promise.reject(new AiHelperError('bad-key'));
    const world = worldWith(broken);
    const failed = await world.services.handOff.handOffMemo(world.library, '이력서 고치기');
    expect(failed.kind === 'placed' && failed.aiNote).toBe('failed');
  });
});
