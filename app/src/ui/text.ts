import { TEXT } from '../config';
import { shelf } from '../domain/library';
import type { Item, Library } from '../domain/schema';

/** 받침에 따라 을/를 · 이/가 · 은/는 */
export function jo(word: string, withBatchim: string, without: string): string {
  const c = word.charCodeAt(word.length - 1);
  if (c < 0xac00 || c > 0xd7a3) return word + without;
  return word + ((c - 0xac00) % 28 ? withBatchim : without);
}
/** 「제목」을 */
export const qo = (t: string) => jo(`「${t}`, '」을', '」를');

/** '일 서가' → '#일' */
export const tag = (name: string) => '#' + name.replace(/\s*서가$/, '');

export function shelfTag(lib: Library, it: Item): string {
  const s = shelf(lib, it.shelfId);
  return s ? tag(s.name) : '서가 미정';
}

export const branchName = (it: Item) => TEXT.branch[it.branch];
