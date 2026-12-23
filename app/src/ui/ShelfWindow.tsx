import { useEffect, useRef, useState } from 'preact/hooks';
import { SCREEN_TEXT, SHELF_KINDS } from '../config';
import { DateMath } from '../domain/DateMath';
import { LibraryLookup } from '../domain/LibraryLookup';
import type { Item, Library } from '../domain/model';
import { ShelfWiki } from '../domain/ShelfWiki';
import { useSonia } from './SoniaContext';
import { Win } from './Win';

export interface ShelfHandlers {
  openBook: (itemId: string) => void;
  saveWiki: (shelfId: string, text: string) => Promise<boolean>;
  rename: (shelfId: string, name: string) => Promise<boolean>;
  store: (shelfId: string) => void;
  /** 꽂힌 책 한 권을 창고로 (12/23 V2) */
  storeBook: (itemId: string) => void;
  /** 꽂힌 책을 위키에 기록 (사서가 요약해 더함) */
  toWiki: (itemId: string) => void;
}

/** S07 서가: 꽂힌 책 · 서가 위키 · 서가 설정 */
export type ShelfTab = 'books' | 'wiki' | 'set';

/**
 * 서가 창 (12/23 보완): 꽂힌 책을 누르면 그 자리에서 펼쳐지고(다시 누르면 접힘), 위키와 책을 오갈 수 있습니다.
 * - 책 → 위키: "위키에서 보기"를 누르면 위키 탭으로 가서 그 책의 덩어리를 비춤
 * - 위키 → 책: 덩어리의 [[이름]]을 누르면 꽂힌 책 탭으로 가서 그 책을 펼침
 * focusItemId: 다른 창(자료 펼치기)에서 "위키에서 보기"로 들어왔을 때 비출 책
 */
export function ShelfWindow({ lib, id, tab0, focusItemId, h, onClose }: { lib: Library; id: string; tab0?: ShelfTab; focusItemId?: string; h: ShelfHandlers; onClose: () => void }) {
  const { growth } = useSonia();
  const s = LibraryLookup.findShelf(lib, id);
  const [tab, setTab] = useState<ShelfTab>(tab0 ?? 'books');
  /** 꽂힌 책 탭에서 펼친 책 (하나만) */
  const [openBookId, setOpenBookId] = useState<string | null>(tab0 !== 'wiki' ? focusItemId ?? null : null);
  /** 위키 탭에서 비출 책 */
  const [wikiFocusId, setWikiFocusId] = useState<string | null>(tab0 === 'wiki' ? focusItemId ?? null : null);
  const showInWiki = (itemId: string) => (setWikiFocusId(itemId), setTab('wiki'));
  const showInBooks = (itemId: string) => (setOpenBookId(itemId), setTab('books'));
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
              <ShelvedBook
                key={b.id}
                book={b}
                wiki={s.wiki}
                isOpen={openBookId === b.id}
                onToggle={() => setOpenBookId(openBookId === b.id ? null : b.id)}
                onOpenFull={() => h.openBook(b.id)}
                onShowInWiki={() => showInWiki(b.id)}
                onToWiki={() => h.toWiki(b.id)}
              />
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
              {s.wiki.trim() ? (
                <WikiView wiki={s.wiki} books={books} focusItemId={wikiFocusId} onOpenBook={showInBooks} />
              ) : (
                <div class="state"><b>위키가 비어 있어요</b><p>꽂힌 책을 펼쳐 "위키에 기록"을 눌러 보세요.</p></div>
              )}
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
 * 꽂힌 책 한 줄. 누르면 그 자리에서 펼쳐져 할 일 · 요약 · 위키에 적힌 내용을 보여 줍니다 (12/23).
 * 다른 창으로 넘어가지 않아, 목록과 위키를 보다가 흐름이 끊기지 않게 하려고요.
 */
function ShelvedBook({ book, wiki, isOpen, onToggle, onOpenFull, onShowInWiki, onToWiki }: {
  book: Item;
  wiki: string;
  isOpen: boolean;
  onToggle: () => void;
  onOpenFull: () => void;
  onShowInWiki: () => void;
  onToWiki: () => void;
}) {
  const row = useRef<HTMLDivElement>(null);
  useEffect(() => {
    if (isOpen) row.current?.scrollIntoView({ block: 'nearest', behavior: 'smooth' });
  }, [isOpen]);
  const wikiSection = book.inWiki ? ShelfWiki.sectionFor(wiki, book) : undefined;
  // 사서 요약이 비었으면 위키에 적힌 줄을 보여 줌 (위키에 기록할 때 사서가 따로 요약했을 수 있어서)
  const summaryLines = book.summary.length ? book.summary : wikiSection?.lines ?? [];
  return (
    <div ref={row} class={`bookrow ${isOpen ? 'open' : ''}`}>
      <button class="li" aria-expanded={isOpen} onClick={onToggle}>
        <span class={`badge ${book.branch}`}>{SCREEN_TEXT.branchNames[book.branch]}</span>
        <span class="t">
          {book.title}
          <small>{book.shelvedAt ? `${DateMath.shortLabel(book.shelvedAt)} 꽂힘` : ''}{book.inWiki ? ' · 위키에 있음' : ''}</small>
        </span>
        <span class="chev" aria-hidden="true">{isOpen ? '▲' : '▼'}</span>
      </button>
      {isOpen && (
        <div class="peek">
          {book.src && (
            <p class="cap">
              출처: <a href={/^https?:\/\//.test(book.src) ? book.src : `https://${book.src}`} target="_blank" rel="noopener noreferrer">{book.via ?? book.src}</a>
            </p>
          )}
          {book.tasks.length > 0 && (
            <ul class="peek-tasks">
              {book.tasks.map((task) => <li class={task.done ? 'done' : ''}>{task.done ? '✓' : '·'} {task.text}</li>)}
            </ul>
          )}
          {summaryLines.length > 0 ? (
            <>
              {!book.summary.length && <p class="cap">위키에 적힌 요약</p>}
              <ul>{summaryLines.map((line) => <li>{line}</li>)}</ul>
            </>
          ) : (
            !book.tasks.length && <p class="cap">적힌 요약이 없어요. 원문을 보거나 "위키에 기록"으로 사서에게 요약을 맡겨 보세요.</p>
          )}
          {book.type === 'memo' && book.note && <p class="cap">내 메모: {book.note}</p>}
          <div class="actions">
            <button class="btn sm" onClick={onOpenFull}>자세히 보기</button>
            {book.inWiki ? (
              <button class="btn sm pri" onClick={onShowInWiki}>위키에서 보기</button>
            ) : (
              <button class="btn sm pri" onClick={onToWiki}>위키에 기록</button>
            )}
          </div>
        </div>
      )}
    </div>
  );
}

/**
 * 서가 위키 보기 (12/23): 마크다운 덩어리("## 제목")마다 나눠 보여 주고, [[이름]]은 그 책으로 가는 단추로.
 * 비출 책(focusItemId)이 있으면 그 덩어리로 스크롤하고 잠시 강조합니다.
 */
function WikiView({ wiki, books, focusItemId, onOpenBook }: { wiki: string; books: Item[]; focusItemId: string | null; onOpenBook: (itemId: string) => void }) {
  const focusBook = focusItemId ? books.find((b) => b.id === focusItemId) : undefined;
  const sections = ShelfWiki.sections(wiki);
  const focusSection = focusBook ? ShelfWiki.findSectionIn(sections, focusBook) : undefined;
  const focused = useRef<HTMLElement>(null);
  useEffect(() => {
    focused.current?.scrollIntoView({ block: 'center', behavior: 'smooth' });
  }, [focusItemId]);
  return (
    <div class="wiki">
      {sections.map((section) => {
        const linked = section.linkName ? ShelfWiki.itemForLink(books, section.linkName) : undefined;
        const isFocus = !!focusSection && section === focusSection;
        return (
          <section class={`wsec ${isFocus ? 'focus' : ''}`} ref={isFocus ? focused : undefined}>
            {section.heading && <h4>{section.heading}</h4>}
            {section.lines.length > 0 && <ul>{section.lines.map((line) => <li>{line}</li>)}</ul>}
            {section.linkName &&
              (linked ? (
                <button class="wlink" onClick={() => onOpenBook(linked.id)}>[[{section.linkName}]] 꽂힌 책에서 보기 →</button>
              ) : (
                <span class="wlink off">[[{section.linkName}]]</span>
              ))}
          </section>
        );
      })}
    </div>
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
  onPlaceBook,
  onOpenBook,
  onAddShelf,
  onClose,
}: {
  lib: Library;
  offerNewShelf: boolean;
  onPlace: (shelfId: string) => void;
  onPlaceBook: (itemId: string) => void;
  onOpenBook: (itemId: string) => void;
  onAddShelf: (kind: string) => void;
  onClose: () => void;
}) {
  const { growth, shelfRooms } = useSonia();
  const stored = lib.shelves.filter((s) => s.stored);
  // 서가째 보관한 서가의 책은 서가와 함께 보이므로, 여기에는 책 한 권씩 치운 것만 (12/23 V2)
  const books = LibraryLookup.booksInStorage(lib);
  const hasRoom = shelfRooms.hasEmptyRoom(lib);
  const canAdd = offerNewShelf && hasRoom;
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
      {stored.length > 0 && (
        <>
          <div class="sec">보관한 서가</div>
          <p class="cap">
            다시 배치하면 빈 방에 도장 · LV · 책 그대로 돌아와요.
            {!hasRoom && ' 지금은 빈 방이 없어요. 다른 서가를 창고에 보관하면 그 방에 배치할 수 있어요.'}
          </p>
          <div class="list">
            {stored.map((s) => (
              <div class="li" style={{ cursor: 'default' }}>
                <span class="t">{s.name}<small>LV.{growth.shelfLevelFor(growth.stampsOnShelf(lib, s.id).length)} · 도장 {growth.stampsOnShelf(lib, s.id).length}개 · 책 {LibraryLookup.itemsOnShelf(lib, s.id).length}권</small></span>
                <button class="btn sm pri" disabled={!hasRoom} onClick={() => onPlace(s.id)}>다시 배치하기</button>
              </div>
            ))}
          </div>
        </>
      )}
      {books.length > 0 && (
        <>
          <div class="sec">치워 둔 책</div>
          <p class="cap">서가에서 한 권씩 치워 둔 책이에요. 다시 꽂으면 원래 서가로 돌아가요.</p>
          <div class="list">
            {books.map((b) => (
              <div class="li" style={{ cursor: 'default' }}>
                <span class={`badge ${b.branch}`}>{SCREEN_TEXT.branchNames[b.branch]}</span>
                <span class="t">
                  {b.title}
                  <small>{LibraryLookup.findShelf(lib, b.shelfId)?.name ?? SCREEN_TEXT.unassignedShelf}{b.storedAt ? ` · ${DateMath.shortLabel(b.storedAt)} 치움` : ''}</small>
                </span>
                <button class="btn sm" onClick={() => onOpenBook(b.id)}>펼쳐 보기</button>
                <button class="btn sm pri" onClick={() => onPlaceBook(b.id)}>다시 꽂기</button>
              </div>
            ))}
          </div>
        </>
      )}
      {!stored.length && !books.length && !canAdd && (
        <div class="state">
          <b>창고가 비어 있어요</b>
          <p>덜 볼 서가는 서가 설정에서, 덜 볼 책은 책을 펼쳐 창고에 보관할 수 있어요. 1주일 쓰지 않아 불이 꺼진 서가를 누르면 사서가 먼저 물어봐요.</p>
        </div>
      )}
    </Win>
  );
}
