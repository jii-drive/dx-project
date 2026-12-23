import { SHELF_KINDS, SHELF_KINDS_TO_OFFER, type SoniaSettings } from '../config';
import { EditRefusedError } from './LibraryEditor';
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
 * 창고에 보관한 서가도 자기 방(빈 자리)을 지닙니다. 다시 배치하면 같은 자리로 돌아와야 하기 때문입니다.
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

  /** 서가가 하나도 들어가지 않은 방이 남았는지 */
  hasEmptyRoom(library: Library): boolean {
    return library.shelves.length < this.roomCount(library);
  }

  /** 새로 들일 수 있는 서가 종류. 이미 있는 종류도 고를 수 있게 두되(공부 서가 둘 등), 없는 종류를 앞에 둡니다 */
  kindsToOffer(library: Library): { kind: string; alreadyHave: boolean }[] {
    const have = new Set(library.shelves.map((shelf) => shelf.kind));
    return SHELF_KINDS_TO_OFFER
      .map((kind) => ({ kind, alreadyHave: have.has(kind) }))
      .sort((a, b) => Number(a.alreadyHave) - Number(b.alreadyHave));
  }

  /** 빈 방에 새 서가를 들입니다. 빈 방이 없으면 거절 (창고에 보관해도 자리는 남으므로, 그때는 다시 배치를 권함) */
  addShelf(library: Library, kind: string): { library: Library; shelfId: string } {
    if (!SHELF_KINDS[kind] || SHELF_KINDS[kind].retired) throw new EditRefusedError('모르는 서가 종류예요');
    if (!this.hasEmptyRoom(library)) throw new EditRefusedError('빈 방이 없어요');
    const shelf = this.factory.createShelf(kind);
    return { library: { ...library, shelves: [...library.shelves, shelf] }, shelfId: shelf.id };
  }
}
