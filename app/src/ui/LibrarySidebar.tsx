import { SCREEN_TEXT, SHELF_KINDS } from '../config';
import { DateMath } from '../domain/DateMath';
import { LibraryActivity } from '../domain/LibraryActivity';
import type { Library } from '../domain/model';
import { useSonia } from './SoniaContext';

export interface SidebarHandlers {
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
 */
export function LibrarySidebar({ lib, h }: { lib: Library; h: SidebarHandlers }) {
  const { growth, shelfRooms } = useSonia();
  const newBooks = lib.items.filter((item) => item.where === 'new');
  const placedShelves = lib.shelves.filter((shelf) => !shelf.stored);
  const storedShelves = lib.shelves.filter((shelf) => shelf.stored);
  const lines = activity.recentLines(lib, 5);

  return (
    <aside class="side">
      <h2>LIBRARY LIVE</h2>
      <p class="sub">도서관 현황 · 눌러서 열기</p>
      <button class="room" onClick={h.openNewBooks}>
        <i class="d" style={{ background: 'var(--acc)' }} />
        <span class="n">
          {SCREEN_TEXT.newBooks}
          <small>
            할 일 {newBooks.filter((item) => item.branch === 'todo').length} · 지식 {newBooks.filter((item) => item.branch === 'know').length} · 아직 안 본 책
          </small>
        </span>
        <span class="c">{newBooks.length}</span>
      </button>
      {placedShelves.map((shelf) => {
        const isLit = growth.isShelfLit(lib, shelf.id);
        const stage = growth.shelfStageFor(growth.stampsOnShelf(lib, shelf.id).length);
        const booksOnShelf = lib.items.filter((item) => item.where === 'shelf' && item.shelfId === shelf.id).length;
        return (
          <button key={shelf.id} class="room" onClick={() => h.openShelf(shelf.id)}>
            <i class="d" style={{ background: isLit ? SHELF_KINDS[shelf.kind]?.color ?? 'var(--pri)' : '#52443c' }} />
            <span class="n">
              {shelf.name}
              <small>
                {isLit ? '활성' : '불 꺼짐'} · LV.{stage + 1} {SCREEN_TEXT.shelfStageNames[stage]}
              </small>
            </span>
            <span class="c">{booksOnShelf}</span>
          </button>
        );
      })}
      {storedShelves.length > 0 && (
        <button class="room" onClick={h.openStorage}>
          <i class="d" style={{ background: '#3a3040' }} />
          <span class="n">
            창고
            <small>{storedShelves.map((shelf) => shelf.name).join(', ')} 보관 중</small>
          </span>
          <span class="c">{storedShelves.length}</span>
        </button>
      )}
      {shelfRooms.hasEmptyRoom(lib) && (
        <button class="room" onClick={h.openEmptyRoom}>
          <i class="d" style={{ background: '#2c241e' }} />
          <span class="n">
            빈 방<small>눌러서 새 서가 들이기</small>
          </span>
          <span class="c">{shelfRooms.roomCount(lib) - placedShelves.length}</span>
        </button>
      )}
      <h2 style={{ marginTop: '14px' }}>ACTIVITY</h2>
      <p class="sub">사서 활동 기록</p>
      <div class="log">
        {lines.length ? (
          lines.map((line, index) => (
            <p key={index}>
              <em>{DateMath.shortLabel(line.day)}</em> {line.text}
            </p>
          ))
        ) : (
          <p>아직 기록이 없어요. 첫 책을 맡겨 보세요.</p>
        )}
      </div>
    </aside>
  );
}
