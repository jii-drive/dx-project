import { useState } from 'preact/hooks';
import { TEXT } from '../config';
import { dayLabel } from '../domain/dates';
import { newBooks } from '../domain/library';
import { laterUntil } from '../domain/recommend';
import type { Branch, Library } from '../domain/schema';
import { RecCard, type RecHandlers } from './RecCard';
import { branchName, shelfTag } from './text';
import { Win } from './Win';

/** S04 새로운 도서 */
export function NewBooks({ lib, today, h, onCapture, onClose }: { lib: Library; today: string; h: RecHandlers; onCapture: () => void; onClose: () => void }) {
  const [f, setF] = useState<'' | Branch>('');
  const all = newBooks(lib);
  const rows = all.filter((b) => !f || b.branch === f);
  return (
    <Win title={`${TEXT.newBooks} — ${all.length}권`} onClose={onClose} wide>
      {lib.rec.picks.length > 0 && (
        <>
          <div class="sec">오늘 추천</div>
          <div class="recs">
            {lib.rec.picks.map((k) => (
              <RecCard key={k} lib={lib} k={k} h={h} />
            ))}
          </div>
        </>
      )}
      <div class="filters" role="group" aria-label="갈래로 거르기">
        {(['', 'todo', 'know'] as const).map((v) => (
          <button class="btn sm" aria-pressed={f === v} onClick={() => setF(v)}>
            {v ? TEXT.branch[v] : '전체'}
          </button>
        ))}
      </div>
      {!all.length ? (
        <div class="state">
          <b>새로운 도서가 비었어요</b>
          <p>새 링크를 맡기면 사서가 읽고 여기에 꽂아 둘게요.</p>
          <button class="btn pri" onClick={onCapture}>{TEXT.capture}</button>
        </div>
      ) : !rows.length ? (
        <div class="state">
          <b>{TEXT.branch[f as Branch]} 갈래의 새로운 도서가 없어요</b>
          <p>다른 갈래를 보거나 전체를 골라 보세요.</p>
          <button class="btn" onClick={() => setF('')}>전체 보기</button>
        </div>
      ) : (
        <div class="list">
          {rows.map((b) => {
            const done = b.tasks.filter((t) => t.done).length;
            const later = laterUntil(lib, b.id, today);
            const skips = lib.rec.skips[b.id] ?? 0;
            return (
              <button class="li" onClick={() => h.open(b.id)}>
                <span class={`badge ${b.branch}`}>{branchName(b)}</span>
                <span class="t">
                  {b.title}
                  <small>
                    <span class={`tag ${b.shelfId ? '' : 'none'}`}>{shelfTag(lib, b)}</span> · {b.type === 'link' ? '링크' : '메모'} · {dayLabel(b.addedAt)} 맡김
                    {b.branch === 'todo' && ` · ${done}/${b.tasks.length} 해냄`}
                    {later && ` · ${dayLabel(later)}에 다시 추천`}
                    {skips > 0 && ` · ${skips}번 넘김`}
                  </small>
                </span>
              </button>
            );
          })}
        </div>
      )}
    </Win>
  );
}
