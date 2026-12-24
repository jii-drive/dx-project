import type { ComponentChildren } from 'preact';
import { SummaryText } from '../domain/SummaryText';

/** 사서 요약을 결론 · 소제목 · 요점으로 나눠 보여 줌 (자료 펼치기 · 꽂힌 책 · 서가 위키가 함께 씀, 12/24) */
export function SummaryView({ lines }: { lines: string[] }) {
  const blocks: ComponentChildren[] = [];
  let points: string[] = [];
  const closeList = () => {
    if (points.length) blocks.push(<ul>{points.map((point) => <li>{point}</li>)}</ul>);
    points = [];
  };
  for (const line of lines) {
    const { kind, text } = SummaryText.read(line);
    if (kind === 'point') {
      points.push(text);
      continue;
    }
    closeList();
    blocks.push(kind === 'heading' ? <h5>{text}</h5> : <p class="concl">{text}</p>);
  }
  closeList();
  return <div class="summary">{blocks}</div>;
}
