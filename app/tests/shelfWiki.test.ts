import { describe, expect, it } from 'vitest';
import { ShelfWiki } from '../src/domain/ShelfWiki';
import type { Item } from '../src/domain/model';

const wiki = [
  '# 커리어 서가',
  '',
  '## 연휴 계획 세우기 외 1개',
  '- 연휴 동안의 계획을 세운다',
  '- [[연휴 계획 세우기 외 1개]]',
  '',
  '## 게임 키핑',
  '- 게임 보존에 대한 개념',
  '- 게임 아카이브와 보존 방법',
  '- [[게임 키핑]]',
  '',
  '내가 직접 적은 줄',
].join('\n');

const item = (title: string) => ({ id: title, title }) as Item;

// 서가 창에서 책 ↔ 위키 오가기 (12/23)
describe('ShelfWiki', () => {
  it('위키를 "## 제목" 덩어리로 나누고 [[링크]]를 읽는다', () => {
    const sections = ShelfWiki.sections(wiki);
    expect(sections.map((s) => s.heading)).toEqual(['연휴 계획 세우기 외 1개', '게임 키핑']);
    expect(sections[1]).toEqual({ heading: '게임 키핑', lines: ['게임 보존에 대한 개념', '게임 아카이브와 보존 방법', '내가 직접 적은 줄'], linkName: '게임 키핑' });
  });

  it('자료의 위키 덩어리를 링크로, 없으면 제목으로 찾고, 링크에서 자료를 찾는다', () => {
    expect(ShelfWiki.sectionFor(wiki, item('게임 키핑'))?.lines[0]).toBe('게임 보존에 대한 개념');
    expect(ShelfWiki.sectionFor('## 어포던스\n- 행동 유도성', item('어포던스'))?.lines).toEqual(['행동 유도성']);
    expect(ShelfWiki.sectionFor(wiki, item('없는 책'))).toBeUndefined();
    expect(ShelfWiki.itemForLink([item('게임 키핑'), item('어포던스')], '게임 키핑')?.title).toBe('게임 키핑');
  });

  it('책 한 권의 글을 떼어 낼 때 고친 글 · 작은 제목까지 가져가고 나머지는 그대로 둔다', () => {
    const { rest, taken } = ShelfWiki.takeOut(wiki.replace('내가 직접', '### 더 볼 것\n내가 직접') + '\n\n## 다음 책\n- 글', item('게임 키핑'));
    expect(taken).toBe('## 게임 키핑\n- 게임 보존에 대한 개념\n- 게임 아카이브와 보존 방법\n- [[게임 키핑]]\n\n### 더 볼 것\n내가 직접 적은 줄\n');
    expect(rest).toBe('# 커리어 서가\n\n## 연휴 계획 세우기 외 1개\n- 연휴 동안의 계획을 세운다\n- [[연휴 계획 세우기 외 1개]]\n\n## 다음 책\n- 글\n');
  });

  it('여러 책을 함께 엮은 글이나 없는 책이면 떼지 않는다', () => {
    const together = '## 모아 보기\n- [[가]]\n### 또\n- [[나]]\n';
    expect(ShelfWiki.takeOut(together, item('가'))).toEqual({ rest: together, taken: '' });
    expect(ShelfWiki.takeOut(wiki, item('없는 책')).taken).toBe('');
  });
});
