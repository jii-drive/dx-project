import { CFG } from '../config';
import { daysBetween } from './dates';
import { book, shelf } from './library';
import type { Day, Item, Library, Stamp, StampKind } from './schema';

export const stageOf = (stamps: number) => CFG.stageAt.reduce((s, t, i) => (stamps >= t ? i : s), 0);
export const libLevel = (total: number) => CFG.libAt.reduce((s, t, i) => (total >= t ? i : s), 0);
export const stampsOf = (lib: Library, shelfId: string) => lib.stamps.filter((s) => s.shelfId === shelfId);

/** 서가의 마지막 활동일: 도장 · 맡긴 자료 가운데 가장 최근. 없으면 만든 날 */
export function lastActive(lib: Library, shelfId: string): Day {
  const days = [
    shelf(lib, shelfId)?.createdAt ?? '0000-01-01',
    ...stampsOf(lib, shelfId).map((s) => s.at),
    ...lib.items.filter((b) => b.shelfId === shelfId).map((b) => b.addedAt),
  ];
  return days.sort().at(-1)!;
}

/** 불이 켜져 있는가 (한동안 쓰지 않으면 불 꺼진 서가. 책 · 도장 · 단계는 그대로) */
export const isLit = (lib: Library, shelfId: string, today: Day) => daysBetween(lastActive(lib, shelfId), today) < CFG.dimAfterDays;

export interface GrowthResult {
  lib: Library;
  stamps: Stamp[];
  /** 서가 단계가 올랐으면 [이전, 이후] */
  levelUp?: [number, number];
  /** 자료가 서가에 꽂혔는가 */
  shelved: boolean;
}

function giveStamps(lib: Library, item: Item, kinds: StampKind[], today: Day): { lib: Library; stamps: Stamp[]; levelUp?: [number, number] } {
  if (!item.shelfId || !kinds.length) return { lib, stamps: [] };
  const before = stageOf(stampsOf(lib, item.shelfId).length);
  const stamps = kinds.map((kind) => ({ shelfId: item.shelfId!, kind, itemId: item.id, at: today }));
  const next = { ...lib, stamps: [...lib.stamps, ...stamps] };
  const after = stageOf(stampsOf(next, item.shelfId).length);
  return { lib: next, stamps, levelUp: after > before ? [before, after] : undefined };
}

const replaceItem = (lib: Library, item: Item): Library => ({ ...lib, items: lib.items.map((b) => (b.id === item.id ? item : b)) });

/**
 * 할 일 하나를 해냄. 링크 · 자료에서 나온 할 일은 큰 도장, 메모 할 일은 작은 도장,
 * 모두 해내면 다 해냄 도장과 함께 서가에 꽂힘. 꽂을 곳이 없으면(서가 미정) 도장은 없음.
 */
export function completeTask(lib: Library, itemId: string, index: number, today: Day): GrowthResult {
  const it = book(lib, itemId);
  if (!it || it.branch !== 'todo' || !it.tasks[index] || it.tasks[index].done) return { lib, stamps: [], shelved: false };
  const tasks = it.tasks.map((t, i) => (i === index ? { ...t, done: true, doneAt: today } : t));
  const all = tasks.every((t) => t.done);
  const item: Item = { ...it, tasks, ...(all && it.shelfId ? { where: 'shelf' as const, shelvedAt: today } : {}) };
  const kinds: StampKind[] = [it.type === 'memo' ? 'small' : 'big', ...(all ? (['done'] as StampKind[]) : [])];
  const g = giveStamps(replaceItem(lib, item), item, kinds, today);
  return { ...g, shelved: all && !!it.shelfId };
}

/** 지식을 습득: 서가에 꽂고 습득 도장 */
export function absorb(lib: Library, itemId: string, today: Day): GrowthResult {
  const it = book(lib, itemId);
  if (!it || it.branch !== 'know' || it.where !== 'new' || !it.shelfId) return { lib, stamps: [], shelved: false };
  const item: Item = { ...it, where: 'shelf', shelvedAt: today };
  const g = giveStamps(replaceItem(lib, item), item, ['absorb'], today);
  return { ...g, shelved: true };
}
