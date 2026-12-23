import { useState } from 'preact/hooks';
import { DateMath } from '../domain/DateMath';
import { LibraryLookup } from '../domain/LibraryLookup';
import { WhenToDo } from '../domain/WhenToDo';
import type { Library } from '../domain/model';
import { KoreanText } from './KoreanText';
import { Win } from './Win';

export interface BookHandlers {
  check: (itemId: string, i: number) => void;
  absorb: (itemId: string) => void;
  release: (itemId: string) => void;
  move: (itemId: string, shelfId: string | null) => void;
  /** 고친 할 일을 저장. 막히면 이유를 돌려줌 */
  editTasks: (itemId: string, texts: string[]) => Promise<string | null>;
  setWhen: (itemId: string, i: number, when: string) => void;
  reclassify: (itemId: string, hint: string) => void;
  toWiki: (itemId: string) => void;
}


/** S05 자료 펼치기 */
export function BookWindow({ lib, id, h, onClose }: { lib: Library; id: string; h: BookHandlers; onClose: () => void }) {
  const it = LibraryLookup.findItem(lib, id);
  const [editing, setEditing] = useState<string | null>(null);
  const [editErr, setEditErr] = useState('');
  const [hint, setHint] = useState('');
  if (!it) return null;
  const done = it.tasks.filter((t) => t.done).length;
  const shelved = it.where === 'shelf';
  const open = lib.shelves.filter((s) => !s.stored || s.id === it.shelfId);

  const saveTasks = async () => {
    const err = await h.editTasks(it.id, editing!.split('\n'));
    if (err) return setEditErr(err);
    setEditing(null);
    setEditErr('');
  };

  return (
    <Win title={it.title} onClose={onClose}>
      <div class="meta">
        <span class={`badge ${it.branch}`}>{KoreanText.branchNameOf(it)}</span>
        <span>{it.type === 'link' ? '링크' : '메모'} · {DateMath.shortLabel(it.addedAt)} 맡김</span>
        {shelved && <span>{it.shelvedAt ? `${DateMath.shortLabel(it.shelvedAt)} ` : ''}서가에 꽂힘</span>}
        {it.inWiki && <span>위키에 있음</span>}
      </div>
      {it.src && (
        <p class="cap">
          출처: <a href={/^https?:\/\//.test(it.src) ? it.src : `https://${it.src}`} target="_blank" rel="noopener noreferrer">{it.via ?? it.src}</a>
        </p>
      )}

      <div class="field row2">
        <label for="bk-shelf">꽂을 곳</label>
        {shelved ? (
          <span class={`tag ${it.shelfId ? '' : 'none'}`}>{KoreanText.shelfTagOf(lib, it)}</span>
        ) : (
          <select id="bk-shelf" value={it.shelfId ?? ''} onChange={(e) => h.move(it.id, (e.target as HTMLSelectElement).value || null)}>
            <option value="">서가 미정</option>
            {open.map((s) => (
              <option value={s.id}>{s.name}{s.stored ? ' (창고)' : ''}</option>
            ))}
          </select>
        )}
      </div>

      {!it.shelfId && !shelved && (
        <div class="state">
          <b>{it.unreadable ? '어느 서가인지 모르겠어요' : '꽂을 서가가 정해지지 않았어요'}</b>
          <p>{it.unreadable ? '로그인해야 보이는 게시물처럼 제목을 읽지 못했어요. ' : ''}어떤 자료인지 한 줄만 적어 주시면 사서가 다시 분류할게요. 위에서 직접 골라도 돼요.</p>
          <div class="field">
            <input aria-label="어떤 자료인지 한 줄" value={hint} placeholder="예: 면접 때 쓸 자기소개 예시" onInput={(e) => setHint((e.target as HTMLInputElement).value)} onKeyDown={(e) => e.key === 'Enter' && hint.trim() && (h.reclassify(it.id, hint), setHint(''))} />
          </div>
          <button class="btn" disabled={!hint.trim()} onClick={() => (h.reclassify(it.id, hint), setHint(''))}>다시 분류하기</button>
        </div>
      )}

      {it.branch === 'todo' && (
        <>
          <div class="sec">
            할 일 {done}/{it.tasks.length}{' '}
            {!shelved && editing === null && (
              <button class="btn sm" onClick={() => (setEditing(it.tasks.map((t) => t.text).join('\n')), setEditErr(''))}>할 일 고치기</button>
            )}
          </div>
          {editing !== null ? (
            <div class={`field ${editErr ? 'bad' : ''}`}>
              <textarea aria-label="할 일, 한 줄에 하나" rows={Math.max(3, it.tasks.length + 1)} value={editing} onInput={(e) => setEditing((e.target as HTMLTextAreaElement).value)} />
              <p class="cap">한 줄에 할 일 하나. 이미 해낸 할 일은 글을 그대로 두면 해낸 채로 남아요.</p>
              {editErr && <p class="ferr">! {editErr}</p>}
              <div class="actions">
                <button class="btn" onClick={() => (setEditing(null), setEditErr(''))}>그만두기</button>
                <button class="btn pri" onClick={saveTasks}>저장</button>
              </div>
            </div>
          ) : (
            <div class="tasks">
              {it.tasks.map((t, i) => (
                <div class={`task ${t.done ? 'done' : ''}`}>
                  <input type="checkbox" id={`tk-${i}`} checked={t.done} disabled={t.done} onChange={() => h.check(it.id, i)} />
                  <label for={`tk-${i}`} style={{ flex: 1 }}>{t.text}</label>
                  {!t.done && (
                    <select aria-label={`${t.text} 언제 할까요?`} class="when" value={t.when ?? ''} onChange={(e) => h.setWhen(it.id, i, (e.target as HTMLSelectElement).value)}>
                      <option value="">언제 할까요?</option>
                      {[...new Set([...(t.when ? [t.when] : []), ...WhenToDo.choices])].map((w) => <option value={w}>{w}</option>)}
                    </select>
                  )}
                </div>
              ))}
            </div>
          )}
          {!it.shelfId && <p class="cap">꽂을 서가가 정해지지 않아 해내도 도장은 찍히지 않아요.</p>}
        </>
      )}

      {it.branch === 'know' && (
        <>
          <div class="sec">사서 요약</div>
          {it.summary.length ? <ul>{it.summary.map((l) => <li>{l}</li>)}</ul> : <p class="cap">AI 도움이 꺼져 있어 요약을 비워 두었어요. 원문을 보고 판단해 주세요.</p>}
          {it.note && <p class="cap">내 메모: {it.note}</p>}
        </>
      )}

      <div class="actions">
        {shelved ? (
          <button class="btn pri" disabled={it.inWiki} onClick={() => h.toWiki(it.id)}>{it.inWiki ? '위키에 기록했어요' : '위키에 기록'}</button>
        ) : (
          <>
            <button class="btn" onClick={() => h.release(it.id)}>방출하기</button>
            {it.branch === 'know' && (
              <button class="btn pri" disabled={!it.shelfId} title={it.shelfId ? '' : '꽂을 서가가 정해져야 습득할 수 있어요'} onClick={() => h.absorb(it.id)}>
                습득하기
              </button>
            )}
          </>
        )}
      </div>
    </Win>
  );
}

export function ConfirmRelease({ title, onYes, onClose }: { title: string; onYes: () => void; onClose: () => void }) {
  return (
    <Win title="방출하기" onClose={onClose} tone="err">
      <p>{KoreanText.quotedWithObjectParticle(title)} 방출할까요? <b>되돌릴 수 없어요.</b> 소냐 폴더에서도 지워져요. 도장과 서가 단계는 그대로예요.</p>
      <div class="actions">
        <button class="btn" onClick={onClose}>그만두기</button>
        <button class="btn dng" onClick={onYes}>방출하기</button>
      </div>
    </Win>
  );
}
