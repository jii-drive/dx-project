import { useState } from 'preact/hooks';
import { DateMath } from '../domain/DateMath';
import { LibraryLookup } from '../domain/LibraryLookup';
import { ShelfWiki } from '../domain/ShelfWiki';
import { WhenToDo } from '../domain/WhenToDo';
import type { Library } from '../domain/model';
import { KoreanText } from './KoreanText';
import { SummaryView } from './SummaryView';
import { Win } from './Win';

export interface BookHandlers {
  check: (itemId: string, i: number) => void;
  absorb: (itemId: string) => void;
  release: (itemId: string) => void;
  /** 꽂힌 책을 창고로 · 창고에서 다시 꽂기 (12/23 V2) */
  store: (itemId: string) => void;
  bringBack: (itemId: string) => void;
  /** 위키에 기록한 책: 서가 위키에서 그 덩어리 보기 (12/23) */
  showInWiki: (itemId: string) => void;
  move: (itemId: string, shelfId: string | null) => void;
  /** 고친 할 일을 저장. 막히면 이유를 돌려줌 */
  editTasks: (itemId: string, texts: string[]) => Promise<string | null>;
  setWhen: (itemId: string, i: number, when: string) => void;
  reclassify: (itemId: string, hint: string) => void;
  toWiki: (itemId: string) => void;
  /** "할 일로 구분해 줘 / 지식으로 정리해 줘" (12/23, 링크 읽기) */
  chooseBranch: (itemId: string, branch: 'todo' | 'know') => void;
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
  const wikiLines = it.inWiki ? ShelfWiki.sectionFor(LibraryLookup.findShelf(lib, it.shelfId)?.wiki ?? '', it)?.lines ?? [] : [];
  const open = lib.shelves.filter((s) => !s.stored || s.id === it.shelfId);
  // 갈래는 아직 새로운 도서에 있고 해낸 할 일이 없는 링크만 바꿈 (해낸 일은 줄이지 않음, HandOffService.chooseBranch)
  const canSwitchBranch = it.type === 'link' && !shelved && done === 0;
  const readFromNote =
    it.readFrom === 'description' ? '페이지 설명만 보고 정리했어요 (영상 · 로그인 페이지는 내용을 읽지 못해요).' : it.readFrom === 'title' ? '제목만 읽을 수 있었어요. 내용은 원본에서 확인해 주세요.' : it.readFrom === 'link-only' ? '페이지를 열지 못해 주소만 보고 정리했어요.' : '';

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
        {it.branchCheck === 'ask' && !shelved && <span class="badge ask">확인 필요</span>}
      </div>
      {it.src && (
        <p class="cap">
          출처: <a href={/^https?:\/\//.test(it.src) ? it.src : `https://${it.src}`} target="_blank" rel="noopener noreferrer">{it.via ?? it.src}</a>
        </p>
      )}

      <div class="field row2">
        <label for="bk-shelf">{shelved ? '꽂힌 서가' : '꽂을 곳'}</label>
        <select id="bk-shelf" value={it.shelfId ?? ''} onChange={(e) => h.move(it.id, (e.target as HTMLSelectElement).value || null)}>
          {/* 꽂힌 책은 서가 미정으로 되돌리지 않음 (12/24: 다른 서가로 옮기기만) */}
          {!(shelved && it.shelfId) && <option value="">서가 미정</option>}
          {open.map((s) => (
            <option value={s.id}>{s.name}{s.stored ? ' (창고)' : ''}</option>
          ))}
        </select>
      </div>
      {shelved && open.length > 1 && <p class="cap">다른 서가로 옮길 수 있어요. 도장은 찍힌 서가에 그대로 남고, 위키에 적은 글은 함께 옮겨요.</p>}

      {/* 링크 읽기 (12/23): 사서가 할 일인지 지식인지 확신이 없을 때 묻기 */}
      {it.branchCheck === 'ask' && !shelved && (
        <div class="state">
          <b>해 볼 일일까요, 알아 둘 지식일까요?</b>
          <p>고르시면 사서가 페이지를 다시 읽고 그 갈래로 정리해요. 같은 종류를 두 번 같은 쪽으로 고르시면 다음부터는 묻지 않아요.</p>
          <div class="actions">
            <button class="btn" onClick={() => h.chooseBranch(it.id, 'todo')}>할 일로 구분해 줘</button>
            <button class="btn" onClick={() => h.chooseBranch(it.id, 'know')}>지식으로 정리해 줘</button>
          </div>
        </div>
      )}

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

      {/* 준비물 · 마감처럼 시작하기 전에 볼 것 (12/24) */}
      {it.branch === 'todo' && it.summary.length > 0 && <SummaryView lines={it.summary} />}

      {it.branch === 'todo' && (
        <>
          <div class="sec">
            할 일 {done}/{it.tasks.length}{' '}
            {canSwitchBranch && it.branchCheck !== 'ask' && editing === null && <button class="btn sm" onClick={() => h.chooseBranch(it.id, 'know')}>지식으로 바꾸기</button>}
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
                  <label for={`tk-${i}`} style={{ flex: 1 }}>{t.text}{t.detail && <small>{t.detail}</small>}</label>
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
          {readFromNote && <p class="cap">{readFromNote}</p>}
          {!it.shelfId && <p class="cap">꽂을 서가를 정하면 그동안 해낸 만큼 도장을 찍어 드려요.</p>}
        </>
      )}

      {/* 메모 읽기 (12/23): 사서가 정리한 할 일 메모는 원문도 보여 줌 (지식은 아래 요약 칸에 "내 메모"가 있음) */}
      {it.branch === 'todo' && it.type === 'memo' && it.note && <p class="cap">내 메모: {it.note}</p>}

      {it.branch === 'know' && (
        <>
          <div class="sec">
            사서 요약{' '}
            {canSwitchBranch && it.branchCheck !== 'ask' && <button class="btn sm" onClick={() => h.chooseBranch(it.id, 'todo')}>할 일로 바꾸기</button>}
          </div>
          {it.summary.length ? (
            <SummaryView lines={it.summary} />
          ) : wikiLines.length ? (
            // 요약은 비었지만 위키에 기록할 때 사서가 요약해 둔 줄이 있으면 그걸 보여 줌 (12/23)
            <>
              <p class="cap">위키에 적힌 요약</p>
              <SummaryView lines={wikiLines} />
            </>
          ) : (
            <p class="cap">{it.ruleOnly ? 'AI 도움이 꺼져 있어 요약을 비워 두었어요. 원문을 보고 판단해 주세요.' : '요약할 내용을 찾지 못했어요. 원문을 보고 판단해 주세요.'}</p>
          )}
          {readFromNote && <p class="cap">{readFromNote}</p>}
          {!shelved && it.summary.length > 0 && <p class="cap">습득하면 이 요약이 서가 위키에도 들어가요.</p>}
          {it.note && <p class="cap">내 메모: {it.note}</p>}
        </>
      )}

      <div class="actions">
        {shelved ? (
          <>
            {/* 꽂힌 책도 방출 · 창고 보관 가능 (12/23 V2 기획자 결정). 도장 · LV은 줄지 않음 */}
            <button class="btn" onClick={() => h.release(it.id)}>방출하기</button>
            {it.storedAt ? (
              <button class="btn" onClick={() => h.bringBack(it.id)}>서가에 다시 꽂기</button>
            ) : (
              <button class="btn" onClick={() => h.store(it.id)}>창고에 보관하기</button>
            )}
            {it.inWiki ? (
              <button class="btn pri" onClick={() => h.showInWiki(it.id)}>위키에서 보기</button>
            ) : (
              <button class="btn pri" onClick={() => h.toWiki(it.id)}>위키에 기록</button>
            )}
          </>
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

export function ConfirmRelease({ title, folderName, onYes, onClose }: { title: string; folderName: string; onYes: () => void; onClose: () => void }) {
  return (
    <Win title="방출하기" onClose={onClose} tone="err">
      <p>{KoreanText.quotedWithObjectParticle(title)} 방출할까요? <b>되돌릴 수 없어요.</b> {folderName}에서도 지워져요. 도장과 서가 LV은 그대로예요.</p>
      <div class="actions">
        <button class="btn" onClick={onClose}>그만두기</button>
        <button class="btn dng" onClick={onYes}>방출하기</button>
      </div>
    </Win>
  );
}
