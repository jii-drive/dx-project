import { describe, expect, it } from 'vitest';
import { classifyInput, handOffBulk, handOffLink, handOffMemo, place } from '../src/services/handoff';
import { textFromDrop } from '../src/adapters/drop-capture';
import { noAI } from '../src/adapters/no-ai';
import { setStored } from '../src/domain/library';
import { AIError, type AIProvider } from '../src/ports/ai';
import { libWith } from './helpers';

const ctx = (t: ReturnType<typeof libWith>, ai: AIProvider = noAI) => ({ lib: t.lib, today: '2026-12-22', newId: t.newId, ai });

describe('handoff', () => {
  it('링크를 규칙으로 분석해 새로운 도서에 꽂고 오늘 추천에 올린다 (AI 꺼짐 표시)', async () => {
    const t = libWith();
    const o = await handOffLink('https://ex.com/면접-질문-30선', ctx(t));
    expect(o.k).toBe('placed');
    if (o.k !== 'placed') return;
    expect(o.aiNote).toBe('off');
    expect(o.item.where).toBe('new');
    expect(o.lib.rec.picks).toContain(o.item.id);
  });

  it('같은 링크는 다시 맡지 않는다', async () => {
    const t = libWith();
    const o = await handOffLink('https://ex.com/면접-질문-30선', ctx(t));
    if (o.k === 'placed') t.lib = o.lib;
    expect((await handOffLink('http://www.ex.com/면접-질문-30선/', ctx(t))).k).toBe('duplicate');
  });

  it('AI가 실패하면 규칙으로 이어 가고 이유를 남긴다', async () => {
    const t = libWith();
    const bad: AIProvider = { ...noAI, enabled: true, analyzeLink: () => Promise.reject(new AIError('bad-key')) };
    const o = await handOffLink('https://ex.com/면접-질문-30선', ctx(t, bad));
    expect(o.k === 'placed' && o.aiNote).toBe('failed');
    expect(o.k === 'placed' && o.aiError?.code).toBe('bad-key');
  });

  it('창고에 있는 서가의 자료면 먼저 묻고, 다시 배치하면 서가가 돌아온다', async () => {
    const t = libWith();
    const cook = t.lib.shelves.find((s) => s.kind === 'cook')!.id;
    t.lib = setStored(t.lib, cook, true);
    const o = await handOffLink('https://ex.com/된장찌개-끓이는-법', ctx(t));
    expect(o.k).toBe('stored');
    if (o.k !== 'stored') return;
    const yes = place(ctx(t), o.analysis, o.aiNote, true);
    expect(yes.lib.shelves.find((s) => s.id === cook)!.stored).toBe(false);
    const no = place(ctx(t), o.analysis, o.aiNote, false);
    expect(no.lib.shelves.find((s) => s.id === cook)!.stored).toBe(true);
    expect(no.item.shelfId).toBe(cook);
  });

  it('메모는 갈래 · 서가를 직접 정할 수 있다', () => {
    const t = libWith();
    const study = t.lib.shelves.find((s) => s.kind === 'study')!.id;
    const o = handOffMemo('그냥 생각난 것', ctx(t), { branch: 'todo', shelfId: study });
    expect(o.k === 'placed' && o.item.branch).toBe('todo');
    expect(o.k === 'placed' && o.item.shelfId).toBe(study);
  });

  it('이사하기: 링크만, 중복과 링크 아닌 줄은 센다', async () => {
    const t = libWith();
    const r = await handOffBulk('https://ex.com/면접-질문-30선\n메모 한 줄\nhttps://ex.com/면접-질문-30선\nhttps://www.instagram.com/p/Cx12', ctx(t));
    expect(r.added.length).toBe(2);
    expect(r.duplicates).toBe(1);
    expect(r.skipped).toBe(1);
    expect(r.added[1].unreadable).toBe(true);
  });

  it('입력 판단과 끌어 놓기', () => {
    expect(classifyInput('  ')).toEqual({ k: 'empty' });
    expect(classifyInput('a.com/x\nb.com/y')).toEqual({ k: 'bulk' });
    expect(classifyInput('오늘 할 일')).toEqual({ k: 'notLink' });
    expect(classifyInput('- 이력서 고치기\n- 면접 준비')).toEqual({ k: 'notLink' });
    const dt = { getData: (t: string) => (t === 'text/uri-list' ? '# comment\nhttps://a.com/x\n' : 'ignored') };
    expect(textFromDrop(dt)).toBe('https://a.com/x');
    expect(textFromDrop({ getData: (t: string) => (t === 'text/plain' ? ' b.com ' : '') })).toBe('b.com');
  });
});
