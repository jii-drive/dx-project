import { analyzeLink, analyzeMemo, isLinkish, splitBulk, type Analysis, type MemoOptions } from '../domain/classify';
import { addItem, findDuplicate, shelf, type IdGen } from '../domain/library';
import { refreshDay } from '../domain/recommend';
import type { Day, Item, Library } from '../domain/schema';
import { AIError, type AIProvider } from '../ports/ai';

/**
 * 맡기기 (07 R1 · R2 · R20). 도메인 규칙과 AI 제공자 경계를 엮는 곳.
 * 화면은 결과(Outcome)를 받아 사서의 말로 보여 주기만 합니다.
 */

export type AiNote = 'off' | 'failed' | null;

export type Outcome =
  | { k: 'duplicate'; item: Item }
  /** 꽂을 곳 서가가 창고에 있음: 다시 배치할지 물은 뒤 place()로 마무리 */
  | { k: 'stored'; analysis: Analysis; shelfName: string; aiNote: AiNote; aiError?: AIError }
  | { k: 'placed'; lib: Library; item: Item; aiNote: AiNote; aiError?: AIError };

export interface Ctx {
  lib: Library;
  today: Day;
  newId: IdGen;
  ai: AIProvider;
}

async function analyzeLinkWithAI(link: string, c: Ctx): Promise<{ a: Analysis; aiNote: AiNote; aiError?: AIError }> {
  if (!c.ai.enabled) return { a: analyzeLink(link, c.lib.shelves), aiNote: 'off' };
  try {
    return { a: await c.ai.analyzeLink(link, c.lib.shelves), aiNote: null };
  } catch (e) {
    const aiError = e instanceof AIError ? e : new AIError('network');
    return { a: analyzeLink(link, c.lib.shelves), aiNote: 'failed', aiError };
  }
}

/** 분석 결과를 새로운 도서에 꽂고 오늘 추천을 채웁니다. 창고 서가를 다시 배치할지도 여기서 반영 */
export function place(c: Ctx, a: Analysis, aiNote: AiNote, replace: boolean): { lib: Library; item: Item } {
  let lib = c.lib;
  const s = shelf(lib, a.shelfId);
  if (s?.stored && replace) lib = { ...lib, shelves: lib.shelves.map((x) => (x.id === s.id ? { ...x, stored: false } : x)) };
  const r = addItem(lib, a, c.today, c.newId, aiNote !== null);
  return { lib: refreshDay(r.lib, c.today).lib, item: r.item };
}

function finish(c: Ctx, a: Analysis, aiNote: AiNote, aiError?: AIError): Outcome {
  const s = shelf(c.lib, a.shelfId);
  if (s?.stored) return { k: 'stored', analysis: a, shelfName: s.name, aiNote, aiError };
  const r = place(c, a, aiNote, false);
  return { k: 'placed', lib: r.lib, item: r.item, aiNote, aiError };
}

export async function handOffLink(link: string, c: Ctx): Promise<Outcome> {
  const dup = findDuplicate(c.lib, link);
  if (dup) return { k: 'duplicate', item: dup };
  const { a, aiNote, aiError } = await analyzeLinkWithAI(link, c);
  return finish(c, a, aiNote, aiError);
}

export function handOffMemo(text: string, c: Ctx, o: MemoOptions = {}): Outcome {
  return finish(c, analyzeMemo(text, c.lib.shelves, o), null);
}

export interface BulkResult {
  lib: Library;
  added: Item[];
  duplicates: number;
  skipped: number;
}

/** 이사하기: 여러 링크를 한꺼번에. 창고 서가의 자료는 다시 배치하지 않고 새로운 도서에만 둠 */
export async function handOffBulk(text: string, c: Ctx): Promise<BulkResult> {
  const { links, skipped } = splitBulk(text);
  let lib = c.lib;
  const added: Item[] = [];
  let duplicates = 0;
  for (const link of links) {
    if (findDuplicate(lib, link)) {
      duplicates++;
      continue;
    }
    const { a, aiNote } = await analyzeLinkWithAI(link, { ...c, lib });
    const r = place({ ...c, lib }, a, aiNote, false);
    lib = r.lib;
    added.push(r.item);
  }
  return { lib, added, duplicates, skipped };
}

/** 링크 칸에 넣은 글을 판단: 여러 줄이면 이사하기 */
export function classifyInput(text: string): { k: 'empty' } | { k: 'bulk' } | { k: 'link'; link: string } | { k: 'notLink' } {
  const lines = text.split('\n').map((l) => l.trim()).filter(Boolean);
  if (!lines.length) return { k: 'empty' };
  if (lines.length > 1) return lines.some(isLinkish) ? { k: 'bulk' } : { k: 'notLink' };
  return isLinkish(lines[0]) ? { k: 'link', link: lines[0] } : { k: 'notLink' };
}
