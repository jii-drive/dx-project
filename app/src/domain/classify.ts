import { KINDS, TODO_WORDS } from '../config';
import type { Branch, ItemType, Shelf, Task } from './schema';

/** 사서의 분석 결과 (AI 없이 규칙으로) */
export interface Analysis {
  title: string;
  type: ItemType;
  src?: string;
  via?: string;
  branch: Branch;
  shelfId: string | null;
  tasks: Task[];
  summary: string[];
  unreadable?: boolean;
}

export function safeDecode(t: string): string {
  try {
    return decodeURIComponent(t);
  } catch {
    return t;
  }
}

export function isLinkish(t: string): boolean {
  return /^(https?:\/\/)?[\w.-]+\.[a-z]{2,}(\/|$)/i.test(safeDecode(t).trim());
}

const hasTodoWord = (t: string) => TODO_WORDS.some((w) => t.includes(w));

/** 서가 종류의 낱말로 꽂을 곳을 짐작합니다. 창고에 있는 서가도 후보 (다시 배치를 묻기 위해) */
export function guessShelf(text: string, shelves: Shelf[]): string | null {
  const low = text.toLowerCase();
  const s = shelves.find((s) => KINDS[s.kind]?.words.some((w) => low.includes(w)));
  return s ? s.id : null;
}

/** 링크 주소에서 읽을 수 있는 제목을 뽑습니다. 못 읽으면 title=null */
export function titleFromLink(link: string): { title: string | null; host: string } {
  const u = safeDecode(link).replace(/^https?:\/\//, '').replace(/^www\./, '');
  const host = u.split(/[/?#]/)[0];
  const v = (u.match(/[?&]v=([^&#]+)/) || [])[1];
  const seg = v || u.split(/[?#]/)[0].split('/').filter(Boolean).slice(1).pop() || '';
  const cand = seg.replace(/[-_+]/g, ' ').trim();
  const ok = /[가-힣]/.test(cand) || cand.split(' ').length >= 3;
  return { title: ok ? cand : null, host };
}

export interface MemoOptions {
  branch?: Branch;
  shelfId?: string | null;
}

/** 메모를 분석합니다. 여러 줄 할 일 메모는 줄마다 할 일 하나 */
export function analyzeMemo(text: string, shelves: Shelf[], o: MemoOptions = {}): Analysis {
  const lines = text
    .split('\n')
    .map((l) => l.replace(/^\s*([-*•]|\d+[.)])\s*/, '').trim())
    .filter(Boolean);
  const first = lines[0] ?? '';
  // 할 일로 보는 때: 할 일 낱말이 있거나, 글머리표 목록이거나, 줄이 "~기"(이력서 고치기)로 끝남
  const bulleted = /^\s*([-*•]|\d+[.)]|\[ ?\])\s+/m.test(text);
  const verbish = lines.some((l) => /기$/.test(l));
  const branch: Branch = o.branch ?? (hasTodoWord(text) || bulleted || verbish ? 'todo' : 'know');
  const shelfId = o.shelfId !== undefined ? o.shelfId : guessShelf(text, shelves);
  if (branch === 'todo') {
    return {
      title: first.slice(0, 30) + (lines.length > 1 ? ` 외 ${lines.length - 1}개` : ''),
      type: 'memo',
      branch,
      shelfId,
      tasks: lines.map((t) => ({ t, done: false })),
      summary: [],
    };
  }
  return { title: first.slice(0, 40), type: 'memo', branch, shelfId, tasks: [], summary: lines.length > 1 ? lines.slice(1) : [first] };
}

/** 링크를 규칙으로 분석합니다 (AI 도움이 없거나 실패했을 때) */
export function analyzeLink(link: string, shelves: Shelf[]): Analysis {
  const src = link.trim();
  const { title, host } = titleFromLink(src);
  if (!title) {
    return { title: `${host}/…`, type: 'link', src, via: host, branch: 'know', shelfId: null, tasks: [], summary: [], unreadable: true };
  }
  const todo = hasTodoWord(title);
  return {
    title,
    type: 'link',
    src,
    via: host,
    branch: todo ? 'todo' : 'know',
    shelfId: guessShelf(title, shelves),
    tasks: todo ? [{ t: '원본 보며 할 일 정리하기', done: false }, { t: `${title} 해 보기`, done: false }] : [],
    summary: [],
  };
}

/** 여러 줄 붙여 넣기(이사하기)에서 링크 줄만 고릅니다 */
export function splitBulk(text: string): { links: string[]; skipped: number } {
  const lines = text.split('\n').map((l) => l.trim()).filter(Boolean);
  const links = lines.filter(isLinkish);
  return { links, skipped: lines.length - links.length };
}
