import { describe, expect, it } from 'vitest';
import { MarkdownPainter } from '../src/ui/MarkdownPainter';

const wordsOf = (text: string) => MarkdownPainter.paint(text).map((line) => line.pieces.map((p) => p.text).join('')).join('\n');
const kindsOf = (line: string) => MarkdownPainter.paint(line)[0].pieces.map((p) => p.kind);

describe('폴더 PC의 글에 색 입히기', () => {
  it('글자를 하나도 바꾸지 않음 (투명한 입력 칸과 겹치므로)', () => {
    const odd = '---\nshelf: 공부\n---\n\n# 제목\n##  빈칸 둘\n### 셋\n- [x] 했음 [[책]]\n  - [[가]]와 [[나]] [[]] [[\n- \n#\n\n---\n끝 <b>&amp;';
    expect(wordsOf(odd)).toBe(odd);
    expect(wordsOf('')).toBe('');
  });
  it('제목에 번호를 매김', () => {
    const numbers = (text: string) => MarkdownPainter.paint(text).flatMap((l) => l.headingNumber ?? []);
    expect(numbers('# 가\n## 나\n## 다\n# 라\n## 마')).toEqual(['1', '1.1', '1.2', '2', '2.1']);
    expect(numbers('## 나\n## 다')).toEqual(['1', '2']);
  });
  it('이은 자료 · 해낸 할 일 · 기호를 구분함', () => {
    expect(kindsOf('자세한 것은 [[어포던스]]에')).toEqual(['plain', 'mark', 'link', 'mark', 'plain']);
    expect(kindsOf('- [x] 읽기')).toEqual(['done']);
    expect(kindsOf('- [ ] 쓰기')).toEqual(['mark', 'plain']);
  });
  it('닫히지 않은 ---는 파일 정보로 보지 않음', () => {
    expect(MarkdownPainter.paint('---\n본문')[1].pieces[0].kind).toBe('plain');
    expect(MarkdownPainter.paint('---\n정보\n---\n본문').map((l) => l.pieces[0].kind)).toEqual(['info', 'info', 'info', 'plain']);
  });
});
