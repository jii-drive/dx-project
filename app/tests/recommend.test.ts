import { describe, expect, it } from 'vitest';
import { deferPick, keepItem, pickOneMore, refreshDay, skipPick } from '../src/domain/recommend';
import { completeTask } from '../src/domain/growth';
import { libWith } from './helpers';

function setup() {
  const t = libWith();
  const a = t.todo('이력서 고치기\n면접 질문 정리하기');
  const b = t.know('https://ex.com/경력기술서-숫자로-쓰는-법');
  const c = t.know('https://ex.com/토익-LC-파트3-공략');
  const d = t.know('https://ex.com/된장찌개-끓이는-법');
  return { t, a, b, c, d };
}

describe('recommend', () => {
  it('하루 최대 3개, 할 일은 남은 첫 할 일', () => {
    const { t, a, b, c } = setup();
    const { lib } = refreshDay(t.lib, '2026-12-22');
    expect(lib.rec.picks).toEqual([`${a.id}:0`, b.id, c.id]);
    const done = completeTask(lib, a.id, 0, '2026-12-22').lib;
    expect(refreshDay(done, '2026-12-22').lib.rec.picks).toContain(`${a.id}:1`);
  });

  it('다른 거: 오늘만 넘기고 다음 날 다시 후보, 3번 넘기면 다시 묻는다', () => {
    const { t, b, d } = setup();
    let lib = refreshDay(t.lib, '2026-12-22').lib;
    let r = skipPick(lib, b.id, '2026-12-22');
    expect(r.replacement).toBe(d.id);
    expect(r.lib.rec.picks).not.toContain(b.id);
    expect(r.askAgain).toBe(false);
    lib = refreshDay(r.lib, '2026-12-23').lib;
    expect(lib.rec.picks).toContain(b.id);
    lib = skipPick(lib, b.id, '2026-12-23').lib;
    lib = refreshDay(lib, '2026-12-24').lib;
    r = skipPick(lib, b.id, '2026-12-24');
    expect(r.askAgain).toBe(true);
    expect(keepItem(r.lib, b.id).rec.skips[b.id]).toBe(0);
  });

  it('나중에: 3일 동안 고르지 않고, 그날 맨 먼저 돌아온다', () => {
    const { t, c } = setup();
    let lib = refreshDay(t.lib, '2026-12-22').lib;
    const r = deferPick(lib, c.id, '2026-12-22');
    expect(r.until).toBe('2026-12-25');
    lib = refreshDay(r.lib, '2026-12-23').lib;
    expect(lib.rec.picks).not.toContain(c.id);
    const back = refreshDay(lib, '2026-12-25');
    expect(back.returned).toEqual([c.id]);
    expect(back.lib.rec.picks[0]).toBe(c.id);
  });

  it('하나 더 골라 줘요: 새 후보가 없으면 오늘 넘긴 것도 고른다', () => {
    const { t, b } = setup();
    let lib = refreshDay(t.lib, '2026-12-22').lib;
    lib = skipPick(lib, b.id, '2026-12-22').lib; // d로 바뀜, 남은 새 후보 없음
    const r = pickOneMore(lib, '2026-12-22');
    expect(r.picked).toBe(b.id);
  });
});
