import { useState } from 'preact/hooks';
import { SCREEN_TEXT, SHELF_KINDS } from '../config';
import { DateMath } from '../domain/DateMath';
import { LibraryLookup } from '../domain/LibraryLookup';
import type { Library } from '../domain/model';
import { useSonia } from './SoniaContext';
import { Win } from './Win';

export interface ShelfHandlers {
  openBook: (itemId: string) => void;
  saveWiki: (shelfId: string, text: string) => Promise<boolean>;
  rename: (shelfId: string, name: string) => Promise<boolean>;
  store: (shelfId: string) => void;
}

/** S07 서가: 꽂힌 책 · 서가 위키 · 서가 설정 */
export type ShelfTab = 'books' | 'wiki' | 'set';

export function ShelfWindow({ lib, id, tab0, h, onClose }: { lib: Library; id: string; tab0?: ShelfTab; h: ShelfHandlers; onClose: () => void }) {
  const { growth } = useSonia();
  const s = LibraryLookup.findShelf(lib, id);
  const [tab, setTab] = useState<ShelfTab>(tab0 ?? 'books');
  const [wiki, setWiki] = useState<string | null>(null);
  const [name, setName] = useState(s?.name ?? '');
  const [nameErr, setNameErr] = useState('');
  if (!s) return null;
  const books = LibraryLookup.itemsOnShelf(lib, id);
  const stamps = growth.stampsOnShelf(lib, id);
  const level = growth.shelfLevelFor(stamps.length);
  const size = growth.shelfSizeFor(stamps.length);
  const nextSize = growth.nextShelfSize(stamps.length);
  const lit = growth.isShelfLit(lib, id);

  const saveName = async () => {
    const n = name.trim();
    if (!n) return setNameErr('서가 이름을 적어 주세요.');
    if (lib.shelves.some((x) => x.id !== id && x.name === n)) return setNameErr('같은 이름의 서가가 있어요. 다른 이름을 적어 주세요.');
    setNameErr('');
    await h.rename(id, n);
  };

  return (
    <Win title={`${s.name} — LV.${level} · ${size + 1}평 ${SCREEN_TEXT.shelfSizeNames[size]}`} onClose={onClose} wide>
      <div class="meta">
        <span>도장 {stamps.length}개 · 다음 LV까지 {growth.stampsToNextShelfLevel(stamps.length)}개{nextSize ? ` · ${nextSize.size + 1}평까지 ${nextSize.stampsLeft}개` : ''}</span>
        <span>꽂힌 책 {books.length}권</span>
        <span>{lit ? '불 켜짐' : `불 꺼진 서가 · 마지막 활동 ${DateMath.shortLabel(growth.lastActiveDay(lib, id))}`}</span>
      </div>
      {!lit && <p class="cap">한동안 쓰지 않아 사서가 불을 잠시 꺼 두었어요. 책 · 단계 · 도장은 그대로이고, 자료 하나를 맡기거나 할 일 하나를 해내면 다시 켜져요.</p>}
      <div class="stamps" aria-label={`도장 ${stamps.length}개`}>
        {stamps.map((x) => <i class={x.kind === 'small' ? 'small' : ''} title={x.kind} />)}
      </div>
      <div class="filters" role="tablist">
        {([['books', '꽂힌 책'], ['wiki', '서가 위키'], ['set', '서가 설정']] as const).map(([k, l]) => (
          <button class="btn sm" role="tab" aria-pressed={tab === k} onClick={() => setTab(k)}>{l}</button>
        ))}
      </div>

      {tab === 'books' &&
        (books.length ? (
          <div class="list">
            {books.map((b) => (
              <button class="li" onClick={() => h.openBook(b.id)}>
                <span class={`badge ${b.branch}`}>{SCREEN_TEXT.branchNames[b.branch]}</span>
                <span class="t">
                  {b.title}
                  <small>{b.shelvedAt ? `${DateMath.shortLabel(b.shelvedAt)} 꽂힘` : ''}{b.inWiki ? ' · 위키에 있음' : ''}</small>
                </span>
              </button>
            ))}
          </div>
        ) : (
          <div class="state">
            <b>아직 꽂힌 책이 없어요</b>
            <p>새로운 도서에서 할 일을 모두 해내거나 지식을 습득하면 {s.name}에 꽂혀요.</p>
          </div>
        ))}

      {tab === 'wiki' && (
        <>
          <p class="cap">소냐 폴더의 {s.name}/_위키.md 예요. 꽂힌 책을 펼쳐 "위키에 기록"을 누르면 사서가 요약해 더하고, 여기서 직접 고쳐도 돼요.</p>
          {wiki === null ? (
            <>
              {s.wiki.trim() ? <div class="wiki">{s.wiki}</div> : <div class="state"><b>위키가 비어 있어요</b><p>꽂힌 책을 펼쳐 "위키에 기록"을 눌러 보세요.</p></div>}
              <div class="actions"><button class="btn" onClick={() => setWiki(s.wiki || `# ${s.name}\n\n`)}>직접 고치기</button></div>
            </>
          ) : (
            <>
              <textarea class="wiki-ed" aria-label={`${s.name} 위키 (마크다운)`} value={wiki} onInput={(e) => setWiki((e.target as HTMLTextAreaElement).value)} />
              <div class="actions">
                <button class="btn" onClick={() => setWiki(null)}>그만두기</button>
                <button class="btn pri" onClick={async () => (await h.saveWiki(id, wiki)) && setWiki(null)}>저장</button>
              </div>
            </>
          )}
        </>
      )}

      {tab === 'set' && (
        <>
          <div class={`field ${nameErr ? 'bad' : ''}`}>
            <label for="sh-name">서가 이름</label>
            <input id="sh-name" value={name} maxLength={20} onInput={(e) => setName((e.target as HTMLInputElement).value)} onKeyDown={(e) => e.key === 'Enter' && saveName()} />
            {nameErr && <p class="ferr">! {nameErr}</p>}
          </div>
          <div class="actions"><button class="btn pri" disabled={name.trim() === s.name} onClick={saveName}>이름 바꾸기</button></div>
          <div class="sec">창고에 보관하기</div>
          <p class="cap">덜 볼 서가를 통째로 치워 둬요. 지우지 않고 소냐 폴더의 창고/ 에 두며, 이 방은 빈 방이 되어 다른 서가를 들일 수 있어요. 도장과 단계는 그대로이고, 언제든 다시 배치할 수 있어요.</p>
          <div class="actions"><button class="btn" onClick={() => h.store(id)}>창고에 보관하기</button></div>
        </>
      )}
    </Win>
  );
}

/**
 * 빈 자리 · 빈 방을 누르면 여는 창.
 * - 빈 방에서 열면: 새 서가 들이기 (12/23 기획자 결정, docs/grip T6) + 창고의 서가 다시 배치하기
 * - 빈 자리(창고에 보관한 서가의 자리)에서 열면: 다시 배치하기만
 */
export function StorageWindow({
  lib,
  offerNewShelf,
  onPlace,
  onAddShelf,
  onClose,
}: {
  lib: Library;
  offerNewShelf: boolean;
  onPlace: (shelfId: string) => void;
  onAddShelf: (kind: string) => void;
  onClose: () => void;
}) {
  const { growth, shelfRooms } = useSonia();
  const stored = lib.shelves.filter((s) => s.stored);
  const canAdd = offerNewShelf && shelfRooms.hasEmptyRoom(lib);
  return (
    <Win title={canAdd ? '빈 방' : '창고'} onClose={onClose}>
      {canAdd && (
        <>
          <p class="cap">이 방에 들일 서가를 골라 주세요. 이름은 서가 설정에서 바꿀 수 있어요.</p>
          <div style={{ display: "flex", flexWrap: "wrap", gap: "6px", marginBottom: "12px" }}>
            {shelfRooms.kindsToOffer(lib).map(({ kind, alreadyHave }) => (
              <button class="btn sm" onClick={() => onAddShelf(kind)} title={alreadyHave ? '이미 있는 종류예요. 하나 더 들일 수 있어요' : ''}>
                {SHELF_KINDS[kind].name}
                {alreadyHave ? ' (하나 더)' : ''}
              </button>
            ))}
          </div>
        </>
      )}
      {stored.length ? (
        <>
          <p class="cap">창고에 보관한 서가예요. 다시 배치하면 원래 자리에 도장 · 단계 · 책 그대로 돌아와요.</p>
          <div class="list">
            {stored.map((s) => (
              <div class="li" style={{ cursor: 'default' }}>
                <span class="t">{s.name}<small>도장 {growth.stampsOnShelf(lib, s.id).length}개 · 책 {LibraryLookup.itemsOnShelf(lib, s.id).length}권</small></span>
                <button class="btn sm pri" onClick={() => onPlace(s.id)}>다시 배치하기</button>
              </div>
            ))}
          </div>
        </>
      ) : canAdd ? null : (
        <div class="state">
          <b>창고가 비어 있어요</b>
          <p>덜 볼 서가는 서가 설정에서 창고에 보관할 수 있어요.</p>
        </div>
      )}
    </Win>
  );
}
