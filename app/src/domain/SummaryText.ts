import type { Item } from './model';

export type SummaryLineKind = 'conclusion' | 'heading' | 'point';

/**
 * 사서 요약의 줄 모양 (12/24, 정리의 질 2단계). 순수 코드.
 * 요약은 예전처럼 줄 목록(Item.summary)이고, 줄 앞의 마크다운 표시로 역할을 나눕니다.
 * - "> 글"   한 줄 결론
 * - "### 글" 소제목 (할 일 자료의 "준비물"도 소제목 하나)
 * - 그 밖    요점
 * 저장 모양을 바꾸지 않은 까닭: 옛 자료를 옮기지 않아도 되고, md 파일과 위키에 그대로 적어도 읽기 좋아서.
 */
export class SummaryText {
  static readonly prepareHeading = '준비물';
  static readonly stepsHeading = '순서';

  static conclusion(text: string): string {
    return `> ${text}`;
  }

  static heading(text: string): string {
    return `### ${text}`;
  }

  static read(line: string): { kind: SummaryLineKind; text: string } {
    const heading = line.match(/^#{3,}\s+(.+)$/);
    if (heading) return { kind: 'heading', text: heading[1].trim() };
    const conclusion = line.match(/^>\s*(.+)$/);
    if (conclusion) return { kind: 'conclusion', text: conclusion[1].trim() };
    return { kind: 'point', text: line };
  }

  /** 표시를 뗀 글만 (소제목은 빼고). AI에 보내거나 셀 때 */
  static plain(lines: string[]): string[] {
    return lines.map(SummaryText.read).filter((line) => line.kind !== 'heading').map((line) => line.text);
  }

  /** 마크다운 줄로: 요점에만 "- "를 붙이고, 소제목 앞은 한 줄 띄움 */
  static toMarkdown(lines: string[]): string[] {
    return lines.flatMap((line, index) => {
      const { kind } = SummaryText.read(line);
      if (kind === 'heading') return index ? ['', line] : [line];
      return [kind === 'point' ? `- ${line}` : line];
    });
  }

  /** 이미 자세히 정리된 자료인가: 그러면 위키에 넣을 때 AI로 다시 줄이지 않음 */
  static isDetailed(item: Item): boolean {
    return item.summary.length > 0 || item.tasks.some((task) => task.detail);
  }

  /** 위키에 남길 줄: 지식은 요약 그대로, 할 일은 결론 · 준비물 뒤에 해 본 순서를 설명과 함께 */
  static linesForWiki(item: Item): string[] {
    const steps = item.tasks.map((task) => (task.detail ? `${task.text}: ${task.detail}` : task.text));
    if (!steps.length) return item.summary;
    const hasShape = item.summary.some((line) => SummaryText.read(line).kind === 'heading');
    return hasShape ? [...item.summary, SummaryText.heading(SummaryText.stepsHeading), ...steps] : [...steps, ...item.summary];
  }
}
