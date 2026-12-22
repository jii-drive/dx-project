import { describe, expect, it } from 'vitest';
import { appendWiki, editTasks, EditError, moveItem, reclassify, setWhen } from '../src/domain/edit';
import { completeTask } from '../src/domain/growth';
import { wikiSection } from '../src/domain/markdown';
import { libWith } from './helpers';

describe('edit', () => {
  it('꽂을 곳은 새로운 도서의 자료만 바꾼다', () => {
    const t = libWith();
    const k = t.know('https://ex.com/고양이-사진-모음');
    const study = t.lib.shelves[0].id;
    const lib = moveItem(t.lib, k.id, study);
    expect(lib.items[0].shelfId).toBe(study);
    expect(moveItem(lib, k.id, 'nope')).toBe(lib);
    const u = t.know('https://www.instagram.com/p/Cx12ab');
    expect(moveItem(t.lib, u.id, study).items.find((b) => b.id === u.id)!.unreadable).toBe(false);
  });

  it('할 일 고치기: 같은 글은 해낸 상태를 지키고, 모두 지우면 막는다', () => {
    const t = libWith();
    const a = t.todo('이력서 고치기\n면접 준비하기');
    t.lib = completeTask(t.lib, a.id, 0, '2026-12-22').lib;
    const lib = editTasks(t.lib, a.id, ['이력서 고치기', ' ', '포트폴리오 다시 쓰기']);
    expect(lib.items[0].tasks).toEqual([
      expect.objectContaining({ t: '이력서 고치기', done: true }),
      { t: '포트폴리오 다시 쓰기', done: false },
    ]);
    expect(() => editTasks(lib, a.id, ['', ' '])).toThrow(EditError);
  });

  it('메모 할 일을 고치면 자동 제목도 따라 바뀌고, 고친 제목은 그대로 둔다', () => {
    const t = libWith();
    const a = t.todo('- 이력서 고치기\n- 면접 준비하기');
    expect(a.title).toBe('이력서 고치기 외 1개');
    const lib = editTasks(t.lib, a.id, ['이력서 고치기', '면접 준비하기', '지원 회사 고르기']);
    expect(lib.items[0].title).toBe('이력서 고치기 외 2개');
    const named = { ...lib, items: [{ ...lib.items[0], title: '이직 준비' }] };
    expect(editTasks(named, a.id, ['하나']).items[0].title).toBe('이직 준비');
  });

  it('할 때를 정하고 지운다', () => {
    const t = libWith();
    const a = t.todo('이력서 고치기');
    let lib = setWhen(t.lib, a.id, 0, '금요일 저녁');
    expect(lib.items[0].tasks[0].when).toBe('금요일 저녁');
    lib = setWhen(lib, a.id, 0, '');
    expect(lib.items[0].tasks[0].when).toBeUndefined();
  });

  it('서가 미정 다시 분류: 한 줄로 서가를 짐작하고, 못 읽은 링크는 그 줄을 제목으로', () => {
    const t = libWith();
    const u = t.know('https://www.instagram.com/p/Cx12ab');
    const r = reclassify(t.lib, u.id, '면접 때 쓸 자기소개 예시');
    expect(r.shelfId).toBe(t.lib.shelves.find((s) => s.kind === 'work')!.id);
    expect(r.lib.items[0].title).toBe('면접 때 쓸 자기소개 예시');
    expect(r.lib.items[0].unreadable).toBe(false);
    expect(reclassify(t.lib, u.id, '고양이').shelfId).toBeNull();
  });

  it('위키에 기록하면 한 절이 더해지고 "위키에 있음"이 된다', () => {
    const t = libWith();
    const a = t.todo('이력서 고치기');
    const work = a.shelfId!;
    let lib = appendWiki(t.lib, work, a.id, wikiSection(a, []));
    expect(lib.shelves.find((s) => s.id === work)!.wiki).toBe('# 일 서가\n\n## 이력서 고치기\n- 이력서 고치기\n- [[이력서 고치기]]\n');
    expect(lib.items[0].inWiki).toBe(true);
    lib = appendWiki(lib, work, a.id, '## 둘째\n');
    expect(lib.shelves.find((s) => s.id === work)!.wiki).toContain('[[이력서 고치기]]\n\n## 둘째');
    expect(lib.stamps.length).toBe(0);
  });
});
