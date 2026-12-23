import { describe, expect, it } from 'vitest';
import { LibraryLookup } from '../src/domain/LibraryLookup';
import { MarkdownExporter } from '../src/domain/MarkdownExporter';
import { TestLibrary } from './testWorld';

// 창고 (12/23 V2 기획자 결정): 서가째 보관 · 책 한 권 보관 · 꽂힌 책 방출 · 7일 불 꺼짐 · 빈 방이 있어야 다시 배치
describe('창고', () => {
  /** 공부 서가에 지식 한 권을 습득해 꽂아 둔 도서관 */
  const withShelvedBook = () => {
    const world = new TestLibrary();
    const studyId = world.shelfIdOf('study');
    const item = world.addLink('https://example.com/typescript-handbook');
    world.library = world.services.editor.moveItemToShelf(world.library, item.id, studyId);
    world.library = world.services.growth.absorbKnowledge(world.library, item.id).library;
    return { world, studyId, itemId: item.id };
  };

  it('꽂힌 책 한 권을 창고에 치우면 서가 목록에서 빠지고 창고/ 폴더로 가며, 도장은 그대로다', () => {
    const { world, studyId, itemId } = withShelvedBook();
    const stampsBefore = world.library.stamps.length;
    expect(LibraryLookup.itemsOnShelf(world.library, studyId).map((i) => i.id)).toEqual([itemId]);

    const stored = world.services.editor.setBookStored(world.library, itemId, true);
    expect(LibraryLookup.itemsOnShelf(stored, studyId)).toEqual([]);
    expect(LibraryLookup.booksInStorage(stored).map((i) => i.id)).toEqual([itemId]);
    expect(stored.stamps.length).toBe(stampsBefore);
    const exporter = new MarkdownExporter();
    expect(exporter.pathForItem(stored, LibraryLookup.findItem(stored, itemId)!)).toMatch(/^창고\/공부 서가\//);

    const back = world.services.editor.setBookStored(stored, itemId, false);
    expect(LibraryLookup.itemsOnShelf(back, studyId).map((i) => i.id)).toEqual([itemId]);
    expect(LibraryLookup.findItem(back, itemId)!.storedAt).toBeUndefined();
  });

  it('새로운 도서의 자료는 창고에 치울 수 없다 (습득 · 해내기 · 방출 중 하나로 정함)', () => {
    const world = new TestLibrary();
    const item = world.addTodoMemo('책 정리하기');
    expect(world.services.editor.setBookStored(world.library, item.id, true)).toBe(world.library);
  });

  it('꽂힌 책을 방출해도 도장 · LV은 줄지 않는다', () => {
    const { world, studyId, itemId } = withShelvedBook();
    const stampsBefore = world.services.growth.stampsOnShelf(world.library, studyId).length;
    const released = world.services.editor.releaseItem(world.library, itemId);
    expect(LibraryLookup.findItem(released, itemId)).toBeUndefined();
    expect(world.services.growth.stampsOnShelf(released, studyId).length).toBe(stampsBefore);
  });

  it('창고의 서가는 빈 방이 있어야 다시 배치된다', () => {
    const world = new TestLibrary();
    const { shelfRooms, editor } = world.services;
    for (const kind of ['fit', 'trip', 'money']) world.library = shelfRooms.addShelf(world.library, kind).library;
    const studyId = world.shelfIdOf('study');
    world.library = editor.setShelfStored(world.library, studyId, true);
    world.library = shelfRooms.addShelf(world.library, 'culture').library; // 비운 방에 새 서가가 들어옴
    expect(() => shelfRooms.bringShelfBack(world.library, studyId, editor)).toThrow('빈 방이 없어요');

    world.library = editor.setShelfStored(world.library, world.shelfIdOf('cook'), true);
    const back = shelfRooms.bringShelfBack(world.library, studyId, editor);
    expect(LibraryLookup.findShelf(back, studyId)!.stored).toBe(false);
  });

  it('1주일(설정 7일) 쓰지 않은 서가는 불이 꺼진다', () => {
    const { world, studyId } = withShelvedBook();
    expect(world.services.growth.isShelfLit(world.library, studyId)).toBe(true);
    world.device.clock.day = '2026-12-28'; // 6일 뒤
    expect(world.services.growth.isShelfLit(world.library, studyId)).toBe(true);
    world.device.clock.day = '2026-12-29'; // 7일 뒤
    expect(world.services.growth.isShelfLit(world.library, studyId)).toBe(false);
  });
});
