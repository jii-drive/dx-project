import { describe, expect, it } from 'vitest';
import { TestLibrary } from './testWorld';

describe('ItemClassifier: 사서의 눈 (규칙 분류)', () => {
  const world = new TestLibrary();
  const classifier = world.services.classifier;
  const shelves = world.library.shelves;
  const workShelf = world.shelfIdOf('work');

  it('링크 모양을 알아본다', () => {
    expect(classifier.isLinkLike('https://blog.example.com/a')).toBe(true);
    expect(classifier.isLinkLike('naver.com')).toBe(true);
    expect(classifier.isLinkLike('오늘 장보기')).toBe(false);
  });

  it('주소에서 한글 제목을 읽고, 못 읽으면 서가 미정', () => {
    expect(classifier.titleFromLink('https://blog.ex.com/post/경력기술서-숫자로-쓰는-법').title).toBe('경력기술서 숫자로 쓰는 법');
    const unreadable = classifier.analyzeLink('https://www.instagram.com/p/Cxa12b', shelves);
    expect(unreadable.unreadable).toBe(true);
    expect(unreadable.shelfId).toBeNull();
  });

  it('낱말로 서가를 짐작한다', () => {
    expect(classifier.guessShelfFor('면접 질문 30선', shelves)).toBe(workShelf);
    expect(classifier.guessShelfFor('고양이 사진', shelves)).toBeNull();
    expect(classifier.analyzeLink('https://ex.com/면접-질문-30선', shelves).shelfId).toBe(workShelf);
  });

  it('할 일 메모는 줄마다 할 일 하나', () => {
    const memo = classifier.analyzeMemo('- 이력서 고치기\n- 포트폴리오 첫 장 다시 쓰기', shelves);
    expect(memo.branch).toBe('todo');
    expect(memo.tasks.map((task) => task.text)).toEqual(['이력서 고치기', '포트폴리오 첫 장 다시 쓰기']);
    expect(memo.title).toBe('이력서 고치기 외 1개');
    expect(memo.shelfId).toBe(workShelf);
  });

  it('여러 줄에서 링크만 고르고 나머지는 센다', () => {
    expect(classifier.splitPastedLines('https://a.com/x\n메모\n\nb.kr/y')).toEqual({ links: ['https://a.com/x', 'b.kr/y'], skippedLineCount: 1 });
  });

  it('글머리표나 "~기"로 끝나면 할 일, 아니면 지식', () => {
    expect(classifier.analyzeMemo('운동 후 단백질 먹기', shelves).branch).toBe('todo');
    expect(classifier.analyzeMemo('- 우유\n- 계란', shelves).branch).toBe('todo');
    expect(classifier.analyzeMemo('면접에서는 숫자로 답하면 좋다', shelves).branch).toBe('know');
  });
});
