import { CFG } from '../config';
import { addDays } from './dates';
import { book, newBooks } from './library';
import type { Day, Library, RecState } from './schema';

/**
 * 오늘 추천 (07 R3 · R12).
 * 키는 지식이면 itemId, 할 일이면 'itemId:남은 첫 할 일 번호'.
 * - 다른 거: 오늘만 넘김. 다음 날부터 다시 후보. 넘긴 횟수 +1
 * - 나중에: laterDays 뒤까지 고르지 않음. 그날이 되면 맨 먼저 다시 고름
 * - 넘긴 횟수가 skipAsk에 닿으면 "아직 볼 거예요?"를 물음 (벌칙 없음)
 */

export const itemOf = (k: string) => k.split(':')[0];

export function candidates(lib: Library): string[] {
  const out: string[] = [];
  for (const b of newBooks(lib)) {
    if (b.unreadable) continue;
    if (b.branch === 'know') out.push(b.id);
    else {
      const i = b.tasks.findIndex((t) => !t.done);
      if (i >= 0) out.push(`${b.id}:${i}`);
    }
  }
  return out;
}

export function recOk(lib: Library, k: string): boolean {
  const [id, i] = k.split(':');
  const b = book(lib, id);
  if (!b || b.where !== 'new' || b.unreadable) return false;
  return i === undefined ? b.branch === 'know' : !!b.tasks[+i] && !b.tasks[+i].done;
}

const deferred = (rec: RecState, k: string, today: Day) => rec.later.some((x) => x.k === k && x.until > today);

/** 오늘 새로 고를 수 있는 후보 (이미 고른 것 · 오늘 넘긴 것 · 미룬 것 빼고) */
export function freshPicks(lib: Library, today: Day): string[] {
  const r = lib.rec;
  return candidates(lib).filter((k) => !r.picks.includes(k) && !r.skipToday.includes(k) && !deferred(r, k, today));
}

function fill(lib: Library, today: Day): Library {
  const picks = lib.rec.picks.filter((k) => recOk(lib, k));
  const next = { ...lib, rec: { ...lib.rec, picks } };
  for (const k of freshPicks(next, today)) {
    if (next.rec.picks.length >= CFG.recMax) break;
    next.rec.picks = [...next.rec.picks, k];
  }
  return next;
}

/**
 * 하루가 시작될 때(또는 열 때마다) 부릅니다. 날이 바뀌었으면 어제의 추천과 "오늘 넘긴 것"을 비우고,
 * 미룬 날이 된 것을 맨 먼저 고른 뒤 나머지를 채웁니다. 같은 날이면 빈자리만 채웁니다.
 */
export function refreshDay(lib: Library, today: Day): { lib: Library; returned: string[] } {
  if (lib.rec.day === today) return { lib: fill(lib, today), returned: [] };
  const due = lib.rec.later.filter((x) => x.until <= today && recOk(lib, x.k)).map((x) => x.k);
  const rec: RecState = {
    ...lib.rec,
    day: today,
    skipToday: [],
    later: lib.rec.later.filter((x) => x.until > today),
    picks: due.slice(0, CFG.recMax),
  };
  return { lib: fill({ ...lib, rec }, today), returned: rec.picks };
}

/** 다른 거 */
export function skipPick(lib: Library, k: string, today: Day): { lib: Library; replacement: string | null; askAgain: boolean } {
  const id = itemOf(k);
  const skips = { ...lib.rec.skips, [id]: (lib.rec.skips[id] ?? 0) + 1 };
  const base: Library = { ...lib, rec: { ...lib.rec, skips, skipToday: [...lib.rec.skipToday, k] } };
  const replacement = freshPicks(base, today)[0] ?? null;
  const picks = replacement ? base.rec.picks.map((x) => (x === k ? replacement : x)) : base.rec.picks.filter((x) => x !== k);
  return { lib: { ...base, rec: { ...base.rec, picks } }, replacement, askAgain: skips[id] >= CFG.skipAsk };
}

/** 나중에 */
export function deferPick(lib: Library, k: string, today: Day): { lib: Library; until: Day } {
  const until = addDays(today, CFG.laterDays);
  const rec: RecState = {
    ...lib.rec,
    picks: lib.rec.picks.filter((x) => x !== k),
    later: [...lib.rec.later.filter((x) => x.k !== k), { k, until }],
  };
  return { lib: { ...lib, rec }, until };
}

/** "아직 볼게요" · 도서관 소식의 "볼게요": 넘긴 횟수를 0으로 */
export function keepItem(lib: Library, itemId: string): Library {
  return { ...lib, rec: { ...lib.rec, skips: { ...lib.rec.skips, [itemId]: 0 } } };
}

/** 하나 더 골라 줘요: 새 후보가 없으면 오늘 넘긴 것도 다시 후보 */
export function pickOneMore(lib: Library, today: Day): { lib: Library; picked: string | null } {
  const k = freshPicks(lib, today)[0] ?? candidates(lib).find((x) => !lib.rec.picks.includes(x) && !deferred(lib.rec, x, today)) ?? null;
  if (!k) return { lib, picked: null };
  const rec = { ...lib.rec, picks: [...lib.rec.picks, k], skipToday: lib.rec.skipToday.filter((x) => x !== k) };
  return { lib: { ...lib, rec }, picked: k };
}

/** 자료가 언제 다시 추천되는지 (미뤄 둔 경우) */
export function laterUntil(lib: Library, itemId: string, today: Day): Day | undefined {
  return lib.rec.later.filter((x) => itemOf(x.k) === itemId && x.until > today).map((x) => x.until).sort()[0];
}
