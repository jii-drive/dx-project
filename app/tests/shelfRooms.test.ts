import { describe, expect, it } from 'vitest';
import { TestDevice } from './testWorld';

// 지도의 서가 방 (12/23 기획자 결정, docs/grip T6): 빈 방에 새 서가 들이기, 방 6칸
describe('ShelfRooms', () => {
  const startWith = (kinds: string[]) => {
    const device = new TestDevice();
    const library = device.services.factory.createEmptyLibrary({ shelfKinds: kinds });
    return { rooms: device.services.shelfRooms, library };
  };

  it('빈 방에 새 서가를 들이면 맨 뒤 방에 들어가고, 없는 종류를 먼저 권한다', () => {
    const { rooms, library } = startWith(['study', 'work']);
    expect(rooms.roomCount(library)).toBe(6);
    expect(rooms.kindsToOffer(library).slice(-2).map((k) => k.kind).sort()).toEqual(['study', 'work']);
    const added = rooms.addShelf(library, 'culture');
    expect(added.library.shelves.map((s) => s.kind)).toEqual(['study', 'work', 'culture']);
    expect(added.library.shelves[2].id).toBe(added.shelfId);
  });

  it('방 6칸이 차면 더 들이지 않고, 창고에 보관하면 그 방이 빈 방이 된다 (V2)', () => {
    let { rooms, library } = startWith(['study', 'work', 'fit']);
    expect(rooms.emptyRoomCount(library)).toBe(3);
    for (const kind of ['trip', 'money', 'culture']) library = rooms.addShelf(library, kind).library;
    expect(rooms.hasEmptyRoom(library)).toBe(false);
    expect(() => rooms.addShelf(library, 'study')).toThrow('빈 방이 없어요');
    library = { ...library, shelves: library.shelves.map((s, i) => (i === 0 ? { ...s, stored: true } : s)) };
    expect(rooms.emptyRoomCount(library)).toBe(1);
    expect(rooms.shelvesOnMap(library).map((s) => s.kind)).toEqual(['work', 'fit', 'trip', 'money', 'culture']);
  });

  it('뺀 종류(요리)는 권하지 않고 들일 수도 없다 (12/23, docs/grip T10)', () => {
    const { rooms, library } = startWith(['study']);
    expect(rooms.kindsToOffer(library).map((k) => k.kind)).not.toContain('cook');
    expect(rooms.kindsToOffer(library).map((k) => k.kind).sort()).toEqual(['culture', 'fit', 'money', 'study', 'trip', 'work']);
    expect(() => rooms.addShelf(library, 'cook')).toThrow();
  });
});

describe('서가만의 짐작 낱말 (개인화 자리, docs/grip T10)', () => {
  it('서가에 낱말을 따로 두면 종류의 낱말 대신 쓴다', () => {
    const device = new TestDevice();
    const library = device.services.factory.createEmptyLibrary({ shelfKinds: ['study', 'culture'] });
    const shelves = library.shelves.map((s) => (s.kind === 'culture' ? { ...s, hintWords: ['보드게임'] } : s));
    const classifier = device.services.classifier;
    expect(classifier.guessShelfFor('주말 보드게임 카페', shelves)).toBe(shelves[1].id);
    expect(classifier.guessShelfFor('넷플릭스 볼 거', shelves)).toBeNull(); // 종류 낱말 대신 서가 낱말만 봄
  });
});
