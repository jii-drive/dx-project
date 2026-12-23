import { SHELF_KINDS, SHELF_KINDS_TO_OFFER, type SoniaSettings } from '../config';
import { EditRefusedError, type LibraryEditor } from './LibraryEditor';
import type { LibraryFactory } from './LibraryFactory';
import type { Library } from './model';

/**
 * 도서관 지도의 서가 방을 맡는 규칙 (순수 코드).
 *
 * 12/23 기획자 결정 (docs/grip T6):
 * - 지금(A): 지도의 빈 방을 누르면 사용자가 서가 종류를 골라 새 서가를 들입니다. 방은 shelfRoomsOnMap(6)칸.
 * - 다음 단계(C): 서가 미정 책이 쌓이면 사서가 새 서가를 제안하고, 그때 방을 늘립니다.
 *   그 흐름은 이 클래스에 "제안할 때인지 고르기(suggestNewShelf)"와 "방 늘리기"를 더해 붙이면 되도록,
 *   방이 몇 칸인지 · 빈 방이 있는지 · 서가를 들이는 일을 모두 여기 한곳에 모아 두었습니다.
 *   화면(LibraryMap)은 방 수를 이 클래스에서만 받습니다.
 *
 * V2 (12/23 기획자 결정): 창고에 보관한 서가는 방을 비웁니다. 그 방은 빈 방(지도 오른쪽의 작은 "+")이 되고,
 * 다시 배치하려면 빈 방이 하나 있어야 합니다. 도장 · LV은 창고에서도 그대로 지닙니다.
 */
export class ShelfRooms {
  constructor(
    private readonly factory: LibraryFactory,
    private readonly settings: SoniaSettings,
  ) {}

  /** 지도에 그릴 방 수. 지금은 설정값 그대로이고, C 단계에서 사서의 제안으로 늘어납니다 */
  roomCount(_library: Library): number {
    return this.settings.shelfRoomsOnMap;
  }

  /** 지도에 나와 있는 서가 (창고에 보관한 서가는 빼고, 만든 순서대로) */
  shelvesOnMap(library: Library) {
    return library.shelves.filter((shelf) => !shelf.stored);
  }

  /** 빈 방 수: 방 수에서 지도에 나와 있는 서가 수를 뺀 만큼 (지도 오른쪽의 작은 "+") */
  emptyRoomCount(library: Library): number {
    return Math.max(0, this.roomCount(library) - this.shelvesOnMap(library).length);
  }

  /** 새 서가를 들이거나 창고의 서가를 다시 배치할 빈 방이 남았는지 */
  hasEmptyRoom(library: Library): boolean {
    return this.emptyRoomCount(library) > 0;
  }

  /** 새로 들일 수 있는 서가 종류. 이미 있는 종류도 고를 수 있게 두되(공부 서가 둘 등), 없는 종류를 앞에 둡니다 */
  kindsToOffer(library: Library): { kind: string; alreadyHave: boolean }[] {
    const have = new Set(library.shelves.map((shelf) => shelf.kind));
    return SHELF_KINDS_TO_OFFER
      .map((kind) => ({ kind, alreadyHave: have.has(kind) }))
      .sort((a, b) => Number(a.alreadyHave) - Number(b.alreadyHave));
  }

  /**
   * 창고의 서가를 다시 배치합니다. 서가가 방 하나를 차지하므로 빈 방이 있어야 해요 (없으면 거절).
   * 실제로 바꾸는 일은 LibraryEditor가 하고(고친 시각 찍기), 여기서는 방이 남았는지만 지킵니다.
   */
  bringShelfBack(library: Library, shelfId: string, editor: LibraryEditor): Library {
    const shelf = library.shelves.find((candidate) => candidate.id === shelfId);
    if (!shelf?.stored) return library;
    if (!this.hasEmptyRoom(library)) throw new EditRefusedError('빈 방이 없어요. 다른 서가를 창고에 보관하면 그 방에 다시 배치할 수 있어요');
    return editor.setShelfStored(library, shelfId, false);
  }

  /** 빈 방에 새 서가를 들입니다. 빈 방이 없으면 거절 (V2: 창고에 보관한 서가는 방을 비우므로 그 자리에 들일 수 있음) */
  addShelf(library: Library, kind: string): { library: Library; shelfId: string } {
    if (!SHELF_KINDS[kind] || SHELF_KINDS[kind].retired) throw new EditRefusedError('모르는 서가 종류예요');
    if (!this.hasEmptyRoom(library)) throw new EditRefusedError('빈 방이 없어요');
    const shelf = this.factory.createShelf(kind);
    return { library: { ...library, shelves: [...library.shelves, shelf] }, shelfId: shelf.id };
  }
}
