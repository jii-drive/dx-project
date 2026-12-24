/** 글 조각의 쓰임: 제목 글자 · 마크다운 기호 · 서로 이은 자료 이름 · 해낸 할 일 · 파일 정보(frontmatter) */
export type InkKind = 'plain' | 'heading' | 'mark' | 'link' | 'done' | 'info';
export interface InkPiece { text: string; kind: InkKind }
export interface PaintedLine { pieces: InkPiece[]; /** 제목이면 왼쪽 여백에 적을 번호 (1, 1.1) */ headingNumber?: string }

/**
 * 마크다운 글에 색만 입힙니다. 글자는 하나도 빼거나 더하지 않습니다.
 * 폴더 PC는 색 입힌 글 위에 투명한 입력 칸을 똑같이 겹쳐 고치므로, 글자가 하나라도 다르면 커서가 어긋나기 때문입니다.
 */
export class MarkdownPainter {
  static paint(text: string): PaintedLine[] {
    let chapter = 0;
    let section = 0;
    const lines = text.split('\n');
    // 첫 줄이 ---이고 닫는 ---가 있을 때만 파일 정보로 봄 (본문의 가로줄과 헷갈리지 않게)
    const infoEnd = lines[0] === '---' ? lines.indexOf('---', 1) : -1;
    return lines.map((line, index) => {
      if (index <= infoEnd) return { pieces: [{ text: line, kind: 'info' }] };
      const heading = /^(#{1,2} )(.*)$/.exec(line);
      if (!heading) return { pieces: MarkdownPainter.paintBody(line) };
      let headingNumber: string;
      if (heading[1].length === 2) {
        section = 0;
        headingNumber = `${++chapter}`;
      } else {
        section += 1;
        headingNumber = chapter ? `${chapter}.${section}` : `${section}`; // 큰 제목 없이 시작한 글은 1, 2, 3
      }
      return { headingNumber, pieces: [{ text: heading[1], kind: 'mark' }, { text: heading[2], kind: 'heading' }] };
    });
  }

  private static paintBody(line: string): InkPiece[] {
    if (/^\s*- \[[xX]\]/.test(line)) return [{ text: line, kind: 'done' }];
    const bullet = /^\s*- /.exec(line)?.[0] ?? '';
    const pieces: InkPiece[] = bullet ? [{ text: bullet, kind: 'mark' }] : [];
    for (const part of line.slice(bullet.length).split(/(\[\[.+?\]\])/)) {
      if (!part) continue;
      if (/^\[\[.+\]\]$/.test(part)) pieces.push({ text: '[[', kind: 'mark' }, { text: part.slice(2, -2), kind: 'link' }, { text: ']]', kind: 'mark' });
      else pieces.push({ text: part, kind: 'plain' });
    }
    return pieces;
  }
}
