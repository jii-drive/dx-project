import type { Task } from './model';

/** 사용자가 자료 파일에서 고친 것 (MarkdownExporter.itemMarkdown의 반대 방향) */
export interface ItemFileContent {
  title: string;
  /** "- [ ] 글" 줄들. text에는 "(내일)" 같은 할 때가 아직 붙어 있을 수 있음 */
  taskLines: { text: string; checked: boolean; detail?: string }[];
  summary: string[];
  note: string;
  /** 정해진 칸 밖에 쓴 글이 있어 내 메모로 옮겼는가 */
  movedToNote: boolean;
}

/**
 * 자료 마크다운 파일을 읽어 자료의 칸으로 되돌립니다 (12/24, 폴더 PC에서 바로 고치기). 순수 코드.
 * 사용자가 마음대로 고친 글이라 모양이 조금 달라도 받아들이고, 어느 칸인지 모르는 글은 버리지 않고 내 메모로 보냅니다.
 */
export class ItemFile {
  static readonly tasksHeading = '할 일';
  static readonly summaryHeading = '사서 요약';
  static readonly noteHeading = '내 메모';

  /** 맨 위 파일 정보(frontmatter)와 고칠 수 있는 본문을 나눕니다. 이어 붙이면 원래 글과 똑같음 */
  static split(text: string): { info: string; body: string } {
    const info = text.match(/^---\n[\s\S]*?\n---\n\n?/)?.[0] ?? '';
    return { info, body: text.slice(info.length) };
  }

  /** 본문을 읽음. hasTasks: 할 일 갈래인가 (지식 자료에 쓴 "## 할 일"은 할 일이 될 수 없어 내 메모로) */
  static read(body: string, hasTasks: boolean): ItemFileContent {
    const content: ItemFileContent = { title: '', taskLines: [], summary: [], note: '', movedToNote: false };
    const lines = body.replace(/\r\n?/g, '\n').split('\n');
    const strays: string[] = [];
    let section: 'top' | 'tasks' | 'summary' | 'other' = 'top';
    let note: string[] = [];
    for (const [index, line] of lines.entries()) {
      const heading = line.match(/^##\s+(.*?)\s*$/)?.[1];
      // 내 메모는 늘 마지막 칸: 그 뒤는 사용자가 쓴 "## 할 일" 같은 줄까지 모두 메모 그대로
      if (heading === ItemFile.noteHeading) {
        note = lines.slice(index + 1);
        break;
      }
      if (heading === ItemFile.tasksHeading && hasTasks) section = 'tasks';
      else if (heading === ItemFile.summaryHeading) section = 'summary';
      else if (heading !== undefined) {
        section = 'other';
        strays.push(line);
      } else if (!line.trim()) {
        if (section === 'other') strays.push('');
      } else if (section === 'top' && !content.title && /^#\s*\S/.test(line) && !line.startsWith('##')) content.title = line.replace(/^#\s*/, '').trim();
      else if (section === 'tasks') {
        const task = ItemFile.readTaskLine(line);
        const above = content.taskLines.at(-1);
        // 들여 쓴 줄은 바로 위 할 일의 설명 (체크 칸이 있으면 들여 써도 할 일)
        if (above && /^(\s{2,}|\t)/.test(line) && !/^\s*(?:[-*]\s*)?\[[ xX]?\]/.test(line)) above.detail = [above.detail, task.text].filter(Boolean).join(' ') || undefined;
        else if (task.text) content.taskLines.push(task);
      } else if (section === 'summary') {
        const point = line.trim().replace(/^[-*]\s+/, '');
        if (!/^[-*]?$/.test(point)) content.summary.push(point);
      } else if (!/^#+\s*$/.test(line)) strays.push(line);
    }
    const strayText = strays.join('\n').trim();
    content.movedToNote = strayText !== '';
    content.note = [note.join('\n').replace(/^\n+/, '').trimEnd(), strayText].filter(Boolean).join('\n\n');
    return content;
  }

  private static readTaskLine(line: string): { text: string; checked: boolean } {
    const [, box, text] = line.match(/^\s*(?:[-*]\s*)?(?:\[([ xX]?)\]\s*)?(.*?)\s*$/)!;
    return { text, checked: /x/i.test(box ?? '') };
  }

  /** 파일에 적는 할 일 글: 할 때가 있으면 뒤에 괄호로 */
  static taskText(task: Task): string {
    return `${task.text}${task.when ? ` (${task.when})` : ''}`;
  }

  /**
   * 고친 줄을 원래 할 일과 짝지어 해낸 날 · 할 때를 지킵니다.
   * 1. 글이 똑같은 것끼리 2. 줄 수가 같으면 남은 것은 같은 자리끼리(글만 고친 것) 3. 나머지는 새 할 일
   * 해낸 일의 체크를 풀어도 해낸 채로 둡니다 (해낸 일은 줄지 않는다는 성장 규칙).
   */
  static matchTasks(old: Task[], lines: ItemFileContent['taskLines']): { tasks: Task[]; newlyChecked: number[]; keptDone: boolean; addedCount: number } {
    const unused = new Set(old.keys());
    const partner = lines.map((line) => {
      const same = [...unused].find((i) => ItemFile.taskText(old[i]) === line.text);
      if (same !== undefined) unused.delete(same);
      return same;
    });
    if (lines.length === old.length)
      partner.forEach((found, i) => {
        if (found === undefined && unused.delete(i)) partner[i] = i;
      });
    let keptDone = false;
    const newlyChecked: number[] = [];
    const withDetail = (task: Task, detail = ''): Task => {
      if ((task.detail ?? '') === detail) return task;
      const { detail: _old, ...rest } = task;
      return detail ? { ...rest, detail } : rest;
    };
    const tasks = lines.map((line, i): Task => {
      const before = partner[i] === undefined ? undefined : old[partner[i]];
      if (line.checked && !before?.done) newlyChecked.push(i);
      if (!before) return withDetail({ text: line.text, done: false }, line.detail);
      if (before.done && !line.checked) keptDone = true;
      if (ItemFile.taskText(before) === line.text) return withDetail(before, line.detail);
      const whenMark = before.when ? ` (${before.when})` : '';
      if (whenMark && line.text.endsWith(whenMark) && line.text.length > whenMark.length) return withDetail({ ...before, text: line.text.slice(0, -whenMark.length).trim() }, line.detail);
      const { when: _when, dueOn: _dueOn, ...rest } = before; // "(내일)"을 지웠으면 할 때도 지운 것
      return withDetail({ ...rest, text: line.text }, line.detail);
    });
    return { tasks, newlyChecked, keptDone, addedCount: partner.filter((found) => found === undefined).length };
  }
}
