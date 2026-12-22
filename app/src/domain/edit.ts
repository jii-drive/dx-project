import { guessShelf } from './classify';
import { book } from './library';
import type { Item, Library, Task } from './schema';

/** 자료 고치기 (07 R10 · R13 · R14, R8). 모두 불변: 새 Library를 돌려줍니다 */

const replace = (lib: Library, it: Item): Library => ({ ...lib, items: lib.items.map((b) => (b.id === it.id ? it : b)) });

/** 꽂을 곳 바꾸기 (새로운 도서에 있는 자료만) */
export function moveItem(lib: Library, id: string, shelfId: string | null): Library {
  const it = book(lib, id);
  if (!it || it.where !== 'new') return lib;
  if (shelfId && !lib.shelves.some((s) => s.id === shelfId)) return lib;
  // 사용자가 서가를 고르면 "서가 미정 (못 읽음)"에서 벗어나 오늘 추천에도 오를 수 있음
  return replace(lib, { ...it, shelfId, ...(shelfId && it.unreadable ? { unreadable: false } : {}) });
}

export class EditError extends Error {}

/**
 * 할 일 고치기. 글이 같은 할 일은 해낸 상태를 그대로 두고, 빈 줄은 뺍니다.
 * 하나도 남지 않으면 EditError ("필요 없으면 방출해 주세요").
 */
export function editTasks(lib: Library, id: string, texts: string[]): Library {
  const it = book(lib, id);
  if (!it || it.branch !== 'todo') return lib;
  const clean = texts.map((t) => t.trim()).filter(Boolean);
  if (!clean.length) throw new EditError('할 일이 하나는 있어야 해요. 필요 없으면 방출해 주세요.');
  const pool = [...it.tasks];
  const tasks: Task[] = clean.map((t) => {
    const i = pool.findIndex((p) => p.t === t);
    return i >= 0 ? pool.splice(i, 1)[0] : { t, done: false };
  });
  const auto = it.type === 'memo' && it.title === memoTitle(it.tasks);
  return replace(lib, { ...it, tasks, title: auto ? memoTitle(tasks) : it.title });
}

/** 메모로 쓴 할 일의 자동 제목 (사용자가 고친 제목은 건드리지 않음) */
const memoTitle = (tasks: Task[]) => (tasks[0]?.t ?? '').slice(0, 30) + (tasks.length > 1 ? ` 외 ${tasks.length - 1}개` : '');

/** 할 때 정하기. 빈 값이면 지움 */
export function setWhen(lib: Library, id: string, index: number, when: string): Library {
  const it = book(lib, id);
  if (!it?.tasks[index]) return lib;
  const tasks = it.tasks.map((t, i) => (i === index ? { ...t, when: when.trim() || undefined } : t));
  return replace(lib, { ...it, tasks });
}

/**
 * 서가 미정 다시 분류: 사용자가 적은 한 줄로 서가를 다시 짐작합니다.
 * 제목을 못 읽었던 링크면 그 한 줄을 제목으로 씁니다. 그래도 모르면 shelfId=null 그대로.
 */
export function reclassify(lib: Library, id: string, hint: string): { lib: Library; shelfId: string | null } {
  const it = book(lib, id);
  const h = hint.trim();
  if (!it || !h) return { lib, shelfId: it?.shelfId ?? null };
  const shelfId = guessShelf(`${h} ${it.unreadable ? '' : it.title}`, lib.shelves);
  const next: Item = { ...it, shelfId: shelfId ?? it.shelfId, ...(it.unreadable ? { title: h.slice(0, 40), unreadable: false } : {}), note: it.note || h };
  return { lib: replace(lib, next), shelfId: next.shelfId };
}

/** 위키에 기록: 서가 위키 끝에 한 절을 더하고 자료에 "위키에 있음" 표시. 도장은 주지 않음 */
export function appendWiki(lib: Library, shelfId: string, itemId: string, section: string): Library {
  const s = lib.shelves.find((x) => x.id === shelfId);
  const it = book(lib, itemId);
  if (!s || !it) return lib;
  const base = s.wiki.trim() ? s.wiki.trimEnd() + '\n\n' : `# ${s.name}\n\n`;
  return {
    ...replace(lib, { ...it, inWiki: true }),
    shelves: lib.shelves.map((x) => (x.id === shelfId ? { ...x, wiki: base + section } : x)),
  };
}

export function setWiki(lib: Library, shelfId: string, text: string): Library {
  return { ...lib, shelves: lib.shelves.map((x) => (x.id === shelfId ? { ...x, wiki: text } : x)) };
}
