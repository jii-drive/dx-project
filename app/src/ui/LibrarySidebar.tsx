import { SCREEN_TEXT, SHELF_KINDS } from '../config';
import { DateMath } from '../domain/DateMath';
import { LibraryActivity } from '../domain/LibraryActivity';
import { LibraryLookup } from '../domain/LibraryLookup';
import type { Library } from '../domain/model';
import { useSonia } from './SoniaContext';

export interface SidebarHandlers {
  /** 도서관 소식 (12/23) */
  openNews: () => void;
  openNewBooks: () => void;
  openShelf: (shelfId: string) => void;
  openStorage: () => void;
  openEmptyRoom: () => void;
}

const activity = new LibraryActivity();

/**
 * 지도 오른쪽 기둥 (프로토타입 v2의 LIBRARY LIVE · ACTIVITY).
 * 지도는 그림이라 숫자를 읽기 어려우므로, 같은 정보를 글자 목록으로 나란히 보여 줍니다.
 * 방마다 누르면 지도에서 그 방을 누른 것과 같은 창이 열립니다.
 *
 * 지도 칸은 화면 높이에 맞춰 고정되므로(12/23), LIBRARY LIVE와 ACTIVITY는 각각 목록(ul)으로 두고
 * 항목이 늘어나면 그 목록 안에서만 스크롤됩니다. 서가가 늘어도 지도 칸이 길어지지 않게.
 */
export function LibrarySidebar({ lib, h }: { lib: Library; h: SidebarHandlers }) {
  const { growth, shelfRooms } = useSonia();
  const newBooks = lib.items.filter((item) => item.where === 'new');
  const placedShelves = lib.shelves.filter((shelf) => !shelf.stored);
  const storedShelves = lib.shelves.filter((shelf) => shelf.stored);
  // 책 한 권씩 치워 둔 것도 창고에 있음 (12/23 V2)
  const storedBooks = LibraryLookup.booksInStorage(lib);
  const storageNote = [storedShelves.map((shelf) => shelf.name).join(', '), storedBooks.length ? `책 ${storedBooks.length}권` : ''].filter(Boolean).join(' · ');
  // 목록이 따로 스크롤되므로 최근 기록을 넉넉히 보여 줌
  const lines = activity.recentLines(lib, 30);

  return (
    <aside class="side">
      <h2>LIBRARY LIVE</h2>
      <p class="sub">도서관 현황 · 눌러서 열기</p>
      <ul class="rooms" aria-label="도서관 현황">
      <li><button class="room" onClick={h.openNewBooks}>
        <i class="d" style={{ background: 'var(--acc)' }} />
        <span class="n">
          {SCREEN_TEXT.newBooks}
          <small>
            할 일 {newBooks.filter((item) => item.branch === 'todo').length} · 지식 {newBooks.filter((item) => item.branch === 'know').length} · 아직 안 본 책
          </small>
        </span>
        <span class="c">{newBooks.length}</span>
      </button></li>
      {placedShelves.map((shelf) => {
        const isLit = growth.isShelfLit(lib, shelf.id);
        const stampCount = growth.stampsOnShelf(lib, shelf.id).length;
        const booksOnShelf = lib.items.filter((item) => item.where === 'shelf' && item.shelfId === shelf.id).length;
        return (
          <li key={shelf.id}><button class="room" onClick={() => h.openShelf(shelf.id)}>
            <i class="d" style={{ background: isLit ? SHELF_KINDS[shelf.kind]?.color ?? 'var(--pri)' : '#52443c' }} />
            <span class="n">
              {shelf.name}
              <small>
                {isLit ? '활성' : '불 꺼짐'} · LV.{growth.shelfLevelFor(stampCount)} · {growth.shelfSizeFor(stampCount) + 1}평
              </small>
            </span>
            <span class="c">{booksOnShelf}</span>
          </button></li>
        );
      })}
      {(storedShelves.length > 0 || storedBooks.length > 0) && (
        <li><button class="room" onClick={h.openStorage}>
          <i class="d" style={{ background: '#3a3040' }} />
          <span class="n">
            창고
            <small>{storageNote} 보관 중</small>
          </span>
          <span class="c">{storedShelves.length + storedBooks.length}</span>
        </button></li>
      )}
      {shelfRooms.hasEmptyRoom(lib) && (
        <li><button class="room" onClick={h.openEmptyRoom}>
          <i class="d" style={{ background: '#2c241e' }} />
          <span class="n">
            빈 방<small>눌러서 새 서가 들이기</small>
          </span>
          <span class="c">{shelfRooms.roomCount(lib) - placedShelves.length}</span>
        </button></li>
      )}
      </ul>
      <h2 class="second">ACTIVITY</h2>
      <p class="sub">
        사서 활동 기록 · <button class="newslink" onClick={h.openNews}>도서관 소식 보기</button>
      </p>
      <ul class="log" aria-label="사서 활동 기록">
        {lines.length ? (
          lines.map((line, index) => (
            <li key={index}>
              <em>{DateMath.shortLabel(line.day)}</em> {line.text}
            </li>
          ))
        ) : (
          <li>아직 기록이 없어요. 첫 책을 맡겨 보세요.</li>
        )}
      </ul>
    </aside>
  );
}
