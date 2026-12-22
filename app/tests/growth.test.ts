import { describe, expect, it } from 'vitest';
import { absorb, completeTask, isLit, libLevel, stageOf } from '../src/domain/growth';
import { releaseItem, setStored } from '../src/domain/library';
import { libWith } from './helpers';

describe('growth', () => {
  it('단계는 도장 수로 정해진다 (0 · 3 · 6 · 10)', () => {
    expect([0, 2, 3, 5, 6, 10, 99].map(stageOf)).toEqual([0, 0, 1, 1, 2, 3, 3]);
    expect(libLevel(12)).toBe(2);
  });

  it('메모 할 일은 작은 도장, 다 하면 다 해냄 도장과 함께 서가에 꽂힌다', () => {
    const t = libWith();
    const it1 = t.todo('이력서 고치기\n면접 질문 정리하기');
    let r = completeTask(t.lib, it1.id, 0, '2026-12-22');
    expect(r.stamps.map((s) => s.kind)).toEqual(['small']);
    expect(r.shelved).toBe(false);
    r = completeTask(r.lib, it1.id, 1, '2026-12-23');
    expect(r.stamps.map((s) => s.kind)).toEqual(['small', 'done']);
    expect(r.shelved).toBe(true);
    expect(r.lib.items[0].where).toBe('shelf');
    expect(r.levelUp).toEqual([0, 1]);
    // 같은 할 일을 다시 체크해도 도장이 늘지 않는다
    expect(completeTask(r.lib, it1.id, 1, '2026-12-23').stamps).toEqual([]);
  });

  it('서가 미정 자료는 도장이 없다', () => {
    const t = libWith();
    const it1 = t.todo('고양이 밥 주기');
    expect(it1.shelfId).toBeNull();
    expect(completeTask(t.lib, it1.id, 0, '2026-12-22').stamps).toEqual([]);
  });

  it('지식을 습득하면 습득 도장, 꽂을 곳이 없으면 습득할 수 없다', () => {
    const t = libWith();
    const k = t.know('https://ex.com/경력기술서-숫자로-쓰는-법');
    const r = absorb(t.lib, k.id, '2026-12-22');
    expect(r.stamps[0].kind).toBe('absorb');
    expect(r.lib.items[0].where).toBe('shelf');
    const u = t.know('https://ex.com/고양이-사진-모음');
    expect(absorb(r.lib, u.id, '2026-12-22').shelved).toBe(false);
  });

  it('방출 · 창고 보관은 도장과 단계를 줄이지 않는다', () => {
    const t = libWith();
    const a = t.todo('이력서 고치기');
    const r = completeTask(t.lib, a.id, 0, '2026-12-22');
    const n = r.lib.stamps.length;
    const b = t.know('https://ex.com/면접-질문-30선');
    let lib = releaseItem({ ...r.lib, items: [...r.lib.items, b] }, b.id);
    lib = setStored(lib, a.shelfId!, true);
    expect(lib.stamps.length).toBe(n);
  });

  it('한동안 쓰지 않은 서가는 불이 꺼지고, 도장 하나로 다시 켜진다', () => {
    const t = libWith('2026-12-01');
    const work = t.lib.shelves.find((s) => s.kind === 'work')!.id;
    expect(isLit(t.lib, work, '2026-12-10')).toBe(true);
    expect(isLit(t.lib, work, '2026-12-20')).toBe(false);
    const a = t.todo('이력서 고치기');
    const r = completeTask(t.lib, a.id, 0, '2026-12-20');
    expect(isLit(r.lib, work, '2026-12-20')).toBe(true);
  });
});
