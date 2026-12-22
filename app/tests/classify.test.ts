import { describe, expect, it } from 'vitest';
import { analyzeLink, analyzeMemo, guessShelf, isLinkish, splitBulk, titleFromLink } from '../src/domain/classify';
import { libWith } from './helpers';

describe('classify', () => {
  const { lib } = libWith();
  const work = lib.shelves.find((s) => s.kind === 'work')!.id;

  it('링크 모양을 알아본다', () => {
    expect(isLinkish('https://blog.example.com/a')).toBe(true);
    expect(isLinkish('naver.com')).toBe(true);
    expect(isLinkish('오늘 장보기')).toBe(false);
  });

  it('주소에서 한글 제목을 읽고, 못 읽으면 서가 미정', () => {
    expect(titleFromLink('https://blog.ex.com/post/경력기술서-숫자로-쓰는-법').title).toBe('경력기술서 숫자로 쓰는 법');
    const a = analyzeLink('https://www.instagram.com/p/Cxa12b', lib.shelves);
    expect(a.unreadable).toBe(true);
    expect(a.shelfId).toBeNull();
  });

  it('낱말로 서가를 짐작한다', () => {
    expect(guessShelf('면접 질문 30선', lib.shelves)).toBe(work);
    expect(guessShelf('고양이 사진', lib.shelves)).toBeNull();
    expect(analyzeLink('https://ex.com/면접-질문-30선', lib.shelves).shelfId).toBe(work);
  });

  it('할 일 메모는 줄마다 할 일 하나', () => {
    const a = analyzeMemo('- 이력서 고치기\n- 포트폴리오 첫 장 다시 쓰기', lib.shelves);
    expect(a.branch).toBe('todo');
    expect(a.tasks.map((t) => t.t)).toEqual(['이력서 고치기', '포트폴리오 첫 장 다시 쓰기']);
    expect(a.title).toBe('이력서 고치기 외 1개');
    expect(a.shelfId).toBe(work);
  });

  it('여러 줄에서 링크만 고르고 나머지는 센다', () => {
    expect(splitBulk('https://a.com/x\n메모\n\nb.kr/y')).toEqual({ links: ['https://a.com/x', 'b.kr/y'], skipped: 1 });
  });
});

describe('classify · 메모 갈래', () => {
  const { lib } = libWith();
  it('글머리표나 "~기"로 끝나면 할 일, 아니면 지식', () => {
    expect(analyzeMemo('운동 후 단백질 먹기', lib.shelves).branch).toBe('todo');
    expect(analyzeMemo('- 우유\n- 계란', lib.shelves).branch).toBe('todo');
    expect(analyzeMemo('면접에서는 숫자로 답하면 좋다', lib.shelves).branch).toBe('know');
  });
});
