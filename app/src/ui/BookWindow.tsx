import { dayLabel } from '../domain/dates';
import { book } from '../domain/library';
import type { Library } from '../domain/schema';
import { branchName, qo, shelfTag } from './text';
import { Win } from './Win';

export interface BookHandlers {
  check: (itemId: string, i: number) => void;
  absorb: (itemId: string) => void;
  release: (itemId: string) => void;
}

/** S05 자료 펼치기 (기본: 체크 · 습득 · 방출. 꽂을 곳 바꾸기 · 할 일 고치기 · 다시 분류 · 할 때는 다음 단계) */
export function BookWindow({ lib, id, h, onClose }: { lib: Library; id: string; h: BookHandlers; onClose: () => void }) {
  const it = book(lib, id);
  if (!it) return null;
  const done = it.tasks.filter((t) => t.done).length;
  const shelved = it.where === 'shelf';
  return (
    <Win title={it.title} onClose={onClose}>
      <div class="meta">
        <span class={`badge ${it.branch}`}>{branchName(it)}</span>
        <span class={`tag ${it.shelfId ? '' : 'none'}`}>꽂을 곳 {shelfTag(lib, it)}</span>
        <span>{it.type === 'link' ? '링크' : '메모'} · {dayLabel(it.addedAt)} 맡김</span>
        {shelved && <span>서가에 꽂힘</span>}
      </div>
      {it.src && (
        <p class="cap">
          출처: <a href={/^https?:\/\//.test(it.src) ? it.src : `https://${it.src}`} target="_blank" rel="noopener noreferrer">{it.via ?? it.src}</a>
        </p>
      )}
      {it.unreadable && (
        <div class="state">
          <b>어느 서가인지 모르겠어요</b>
          <p>로그인해야 보이는 게시물처럼 제목을 읽지 못했어요. 다시 분류하기는 다음 단계에서 열려요. 필요 없으면 방출해도 돼요.</p>
        </div>
      )}
      {it.branch === 'todo' && (
        <>
          <div class="sec">할 일 {done}/{it.tasks.length}</div>
          <div class="tasks">
            {it.tasks.map((t, i) => (
              <label class={`task ${t.done ? 'done' : ''}`}>
                <input type="checkbox" checked={t.done} disabled={t.done} onChange={() => h.check(it.id, i)} />
                <span>{t.t}</span>
                {t.when && <small class="cap">· {t.when}</small>}
              </label>
            ))}
          </div>
          {!it.shelfId && <p class="cap">꽂을 서가가 정해지지 않아 해내도 도장은 찍히지 않아요.</p>}
        </>
      )}
      {it.branch === 'know' && (
        <>
          <div class="sec">사서 요약</div>
          {it.summary.length ? <ul>{it.summary.map((l) => <li>{l}</li>)}</ul> : <p class="cap">AI 도움이 꺼져 있어 요약을 비워 두었어요. 원문을 보고 판단해 주세요.</p>}
        </>
      )}
      {!shelved && (
        <div class="actions">
          <button class="btn" onClick={() => h.release(it.id)}>방출하기</button>
          {it.branch === 'know' && (
            <button class="btn pri" disabled={!it.shelfId} title={it.shelfId ? '' : '꽂을 서가가 정해져야 습득할 수 있어요'} onClick={() => h.absorb(it.id)}>
              습득하기
            </button>
          )}
        </div>
      )}
    </Win>
  );
}

export function ConfirmRelease({ title, onYes, onClose }: { title: string; onYes: () => void; onClose: () => void }) {
  return (
    <Win title="방출하기" onClose={onClose} tone="err">
      <p>{qo(title)} 방출할까요? <b>되돌릴 수 없어요.</b> 소냐 폴더에서도 지워져요. 도장과 서가 단계는 그대로예요.</p>
      <div class="actions">
        <button class="btn" onClick={onClose}>그만두기</button>
        <button class="btn dng" onClick={onYes}>방출하기</button>
      </div>
    </Win>
  );
}
