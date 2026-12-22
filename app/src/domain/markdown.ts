import { TEXT } from '../config';
import { shelf } from './library';
import type { Item, Library } from './schema';

/**
 * 소냐 폴더 모양 (06 부록): 서가 = 폴더, 자료 = md (속성은 frontmatter), 할 일 = 체크박스,
 * 서가 위키 = _위키.md, 새로운 도서/ · 창고/ · .sonia/ (진행 상태 JSON).
 * AI 키는 어디에도 넣지 않습니다.
 */
export interface FileEntry {
  path: string;
  text: string;
}

const safeName = (s: string) => s.replace(/[\\/:*?"<>|#^[\]]/g, ' ').replace(/\s+/g, ' ').trim().slice(0, 80) || '제목 없음';
const yaml = (v: string) => JSON.stringify(v);

export function itemMarkdown(lib: Library, it: Item): string {
  const s = shelf(lib, it.shelfId);
  const fm = [
    '---',
    `branch: ${yaml(TEXT.branch[it.branch])}`,
    `shelf: ${yaml(s?.name ?? '서가 미정')}`,
    `type: ${it.type}`,
    ...(it.src ? [`source: ${yaml(it.src)}`] : []),
    `addedAt: ${it.addedAt}`,
    ...(it.shelvedAt ? [`shelvedAt: ${it.shelvedAt}`] : []),
    '---',
  ];
  const body = [`# ${it.title}`, ''];
  if (it.tasks.length) body.push('## 할 일', ...it.tasks.map((t) => `- [${t.done ? 'x' : ' '}] ${t.t}${t.when ? ` (${t.when})` : ''}`), '');
  if (it.summary.length) body.push('## 사서 요약', ...it.summary.map((l) => `- ${l}`), '');
  body.push('## 내 메모', it.note || '');
  return [...fm, '', ...body].join('\n').trimEnd() + '\n';
}

/** 위키에 기록: 서가 위키 끝에 붙일 한 절 */
export function wikiSection(it: Item, lines: string[]): string {
  const name = safeName(it.title);
  const bullets = (lines.length ? lines : it.tasks.map((t) => t.t).concat(it.summary)).slice(0, 3);
  return [`## ${it.title}`, ...bullets.map((l) => `- ${l}`), `- [[${name}]]`, ''].join('\n');
}

export function itemPath(lib: Library, it: Item): string {
  const file = `${safeName(it.title)}.md`;
  if (it.where === 'new') return `새로운 도서/${file}`;
  const s = shelf(lib, it.shelfId);
  const dir = safeName(s?.name ?? '서가 미정');
  return s?.stored ? `창고/${dir}/${file}` : `${dir}/${file}`;
}

/** 내보내기: 소냐 폴더 전체 */
export function exportFiles(lib: Library): FileEntry[] {
  const files: FileEntry[] = [];
  for (const s of lib.shelves) {
    const dir = (s.stored ? '창고/' : '') + safeName(s.name);
    files.push({ path: `${dir}/_위키.md`, text: s.wiki || `# ${s.name}\n` });
  }
  for (const it of lib.items) files.push({ path: itemPath(lib, it), text: itemMarkdown(lib, it) });
  files.push({ path: '.sonia/library.json', text: JSON.stringify(lib, null, 2) });
  return files;
}
