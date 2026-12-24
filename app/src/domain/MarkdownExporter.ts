import { SCREEN_TEXT } from '../config';
import { ItemFile } from './ItemFile';
import { LibraryLookup } from './LibraryLookup';
import type { Item, Library } from './model';
import { SummaryText } from './SummaryText';

/** 소냐 폴더의 파일 하나 */
export interface FolderFile {
  path: string;
  text: string;
  /** 서가 위키 파일이면 그 서가 (화면에서 "직접 고치기"에 씀) */
  shelfId?: string;
  /** 자료 파일이면 그 자료 (화면에서 "자료 펼치기"에 씀) */
  itemId?: string;
}

/**
 * 도서관을 "소냐 폴더" 모양의 마크다운 파일들로 바꿉니다 (06 부록, Obsidian 참고).
 * - 서가 = 폴더, 자료 = 마크다운 파일(속성은 frontmatter), 할 일 = 체크박스
 * - 서가 위키 = 서가 폴더의 _위키.md, 새로운 도서/ · 창고/ 폴더
 * - 진행 상태(도장 · 추천)는 .sonia/library.json
 * OpenAI 키는 어떤 파일에도 넣지 않습니다.
 */
export class MarkdownExporter {
  /** 파일 이름에 쓸 수 없는 글자를 빼고 80자로 자릅니다 */
  static safeFileName(text: string): string {
    return text.replace(/[\\/:*?"<>|#^[\]]/g, ' ').replace(/\s+/g, ' ').trim().slice(0, 80) || '제목 없음';
  }

  /** 자료 하나의 마크다운. 모양을 바꾸면 되돌려 읽는 ItemFile도 함께 고쳐야 함 */
  itemMarkdown(library: Library, item: Item): string {
    const shelf = LibraryLookup.findShelf(library, item.shelfId);
    const quote = (value: string) => JSON.stringify(value);
    const frontmatter = [
      '---',
      `branch: ${quote(SCREEN_TEXT.branchNames[item.branch])}`,
      `shelf: ${quote(shelf?.name ?? SCREEN_TEXT.unassignedShelf)}`,
      `type: ${item.type}`,
      ...(item.src ? [`source: ${quote(item.src)}`] : []),
      `addedAt: ${item.addedAt}`,
      ...(item.shelvedAt ? [`shelvedAt: ${item.shelvedAt}`] : []),
      '---',
    ];
    const body = [`# ${item.title}`, ''];
    if (item.tasks.length) {
      body.push(`## ${ItemFile.tasksHeading}`, ...item.tasks.flatMap((task) => [`- [${task.done ? 'x' : ' '}] ${ItemFile.taskText(task)}`, ...(task.detail ? [`  - ${task.detail}`] : [])]), '');
    }
    if (item.summary.length) body.push(`## ${ItemFile.summaryHeading}`, ...SummaryText.toMarkdown(item.summary), '');
    body.push(`## ${ItemFile.noteHeading}`, item.note || '');
    return [...frontmatter, '', ...body].join('\n').trimEnd() + '\n';
  }

  /** "위키에 기록"할 때 서가 위키 끝에 붙일 한 절. [[자료 이름]]으로 자료 파일과 엮습니다 */
  wikiSectionFor(item: Item, summaryLines: string[] = []): string {
    const linkName = MarkdownExporter.safeFileName(item.title);
    // 사서가 정리한 것을 줄이지 않고 모두 넣음 (12/24, 전에는 다섯 줄까지)
    const lines = summaryLines.length ? summaryLines : SummaryText.linesForWiki(item);
    return [`## ${item.title}`, ...SummaryText.toMarkdown(lines), `- [[${linkName}]]`, ''].join('\n');
  }

  /** 자료 파일이 놓일 경로 */
  pathForItem(library: Library, item: Item): string {
    const fileName = `${MarkdownExporter.safeFileName(item.title)}.md`;
    if (item.where === 'new') return `${SCREEN_TEXT.newBooks}/${fileName}`;
    const shelf = LibraryLookup.findShelf(library, item.shelfId);
    const folder = MarkdownExporter.safeFileName(shelf?.name ?? SCREEN_TEXT.unassignedShelf);
    // 서가째 보관했거나 책 한 권만 창고에 치웠으면 창고/ 아래 그 서가 이름 폴더에 둡니다
    return shelf?.stored || item.storedAt ? `창고/${folder}/${fileName}` : `${folder}/${fileName}`;
  }

  /** 소냐 폴더 전체. 같은 이름의 자료는 "이름 (2).md"처럼 나눠 서로 덮어쓰지 않게 합니다 */
  allFolderFiles(library: Library): FolderFile[] {
    const files: FolderFile[] = [];
    for (const shelf of library.shelves) {
      const folder = (shelf.stored ? '창고/' : '') + MarkdownExporter.safeFileName(shelf.name);
      files.push({ path: `${folder}/_위키.md`, text: shelf.wiki || `# ${shelf.name}\n`, shelfId: shelf.id });
    }
    for (const item of library.items) files.push({ path: this.pathForItem(library, item), text: this.itemMarkdown(library, item), itemId: item.id });
    files.push({ path: '.sonia/library.json', text: JSON.stringify(library, null, 2) });

    const timesSeen = new Map<string, number>();
    return files.map((file) => {
      const count = (timesSeen.get(file.path) ?? 0) + 1;
      timesSeen.set(file.path, count);
      return count === 1 ? file : { ...file, path: file.path.replace(/\.md$/, ` (${count}).md`) };
    });
  }
}
