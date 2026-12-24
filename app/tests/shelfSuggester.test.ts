import { describe, expect, it } from 'vitest';
import { HintWordMatcher } from '../src/domain/HintWordMatcher';
import type { Item, Library } from '../src/domain/model';
import { TestDevice } from './testWorld';

// 새 서가 제안 (12/24 기획자 결정): 같은 주제의 서가 미정 책 3권 → 제안, 방은 8칸까지
const world = (kinds: string[] = ['study', 'work']) => {
  const device = new TestDevice();
  const services = device.services;
  let library = services.factory.createEmptyLibrary({ shelfKinds: kinds });
  const add = (title: string, changes: Partial<Item> = {}) => {
    const added = services.editor.addAnalyzedItem(library, { title, type: 'link', branch: 'know', shelfId: null, tasks: [], summary: [] }, true);
    library = services.editor.replaceItem(added.library, { ...added.item, ...changes });
    return added.item.id;
  };
  return { device, services, add, get library() { return library; }, set library(l: Library) { library = l; } };
};
const fillRooms = (w: ReturnType<typeof world>, count: number) => {
  const kinds = ['fit', 'trip', 'money', 'culture', 'study', 'work', 'fit', 'trip'];
  while (w.services.shelfRooms.shelvesOnMap(w.library).length < count) {
    if (!w.services.shelfRooms.hasEmptyRoom(w.library)) w.library = w.services.shelfRooms.growRoom(w.library);
    w.library = w.services.shelfRooms.addShelf(w.library, kinds.shift()!).library;
  }
};

describe('언제 제안하나', () => {
  it('미정 책이 많아도 주제가 다르면 제안하지 않고, 같은 주제가 3권이면 제안한다', () => {
    const w = world();
    w.add('김치찌개 레시피');
    w.add('몬스테라 분갈이');
    w.add('코바늘 가방');
    expect(w.services.suggester.suggest(w.library)).toBeNull();
    w.add('밀프렙 반찬 5가지');
    w.add('원팬 파스타 레시피');
    const s = w.services.suggester.suggest(w.library)!;
    expect(s).toMatchObject({ kind: 'newShelf', topicKey: 'cook', room: { state: 'empty' } });
    expect(s.itemIds).toHaveLength(3);
  });

  it('제목을 못 읽은 링크와 이미 서가가 정해진 책은 세지 않는다', () => {
    const w = world();
    w.add('김치찌개 레시피');
    w.add('된장찌개 레시피', { unreadable: true });
    w.add('파스타 레시피', { shelfId: w.library.shelves[0].id });
    w.add('카레 레시피');
    expect(w.services.suggester.suggest(w.library)).toBeNull();
  });

  it('하루에 한 번만 묻고, 소식이 오는 요일에는 쉰다', () => {
    const w = world();
    expect(w.services.suggester.mayAskToday(w.library)).toBe(true);
    w.library = w.services.suggester.rememberAsked(w.library);
    expect(w.services.suggester.mayAskToday(w.library)).toBe(false);
    w.device.clock.day = '2026-12-23';
    expect(w.services.suggester.mayAskToday(w.library)).toBe(true);
    w.device.clock.day = '2026-12-29'; // 도서관을 연 요일 = 소식 요일
    expect(w.services.suggester.mayAskToday(w.library)).toBe(false);
  });

  it('나중에 = 7일 뒤 다시, 만들지 않을래요 = 새 책이 3권 더 모이면 다시', () => {
    const w = world();
    for (const t of ['김치찌개 레시피', '카레 레시피', '반찬 모음']) w.add(t);
    const s = w.services.suggester.suggest(w.library)!;
    const later = w.services.suggester.decline(w.library, s, 'later');
    expect(w.services.suggester.suggest(later)).toBeNull();
    w.device.clock.day = '2026-12-29';
    expect(w.services.suggester.suggest(later)?.topicKey).toBe('cook');
    w.library = w.services.suggester.decline(w.library, s, 'never');
    w.add('볶음 요리');
    w.add('도시락 싸기');
    expect(w.services.suggester.suggest(w.library)).toBeNull();
    w.add('베이킹 첫걸음');
    expect(w.services.suggester.suggest(w.library)?.itemIds).toHaveLength(6);
  });
});

describe('무엇을 제안하나', () => {
  it('이미 있는 서가와 맞으면 새로 만들지 않고 그 서가를 권한다', () => {
    const w = world(['study']);
    for (const t of ['이력서 고치기', '면접 질문', '연봉 협상']) w.add(t);
    w.library = w.services.shelfRooms.addShelf(w.library, 'work').library;
    expect(w.services.suggester.suggest(w.library)).toMatchObject({ kind: 'useShelf', shelf: { kind: 'work' } });
  });

  it('창고에 맞는 서가가 있으면 다시 배치하고 책의 꽂을 곳을 정한다', () => {
    const w = world(['study', 'trip']);
    const trip = w.library.shelves[1];
    w.library = w.services.editor.setShelfStored(w.library, trip.id, true);
    const ids = ['제주 숙소', '부산 맛집', '강릉 카페'].map((t) => w.add(t));
    const s = w.services.suggester.suggest(w.library)!;
    expect(s.kind).toBe('bringBack');
    const accepted = w.services.suggester.accept(w.library, s, { itemIds: ids });
    expect(accepted.library.shelves.find((x) => x.id === trip.id)!.stored).toBe(false);
    expect(accepted.library.items.every((i) => i.shelfId === trip.id && i.where === 'new')).toBe(true);
  });

  it('AI가 묶은 주제도 같은 규칙을 지키고, 모르는 책 번호는 버린다', () => {
    const w = world();
    const ids = ['오늘의 별자리', '점성술 입문', '타로 읽기'].map((t) => w.add(t));
    const topic = { key: 'ai:운세 서가', name: '운세 서가', kind: 'custom', theme: 'lab', hintWords: ['타로'] };
    expect(w.services.suggester.worthAskingAi(w.library)).toBe(true);
    expect(w.services.suggester.suggest(w.library, [{ topic, itemIds: [ids[0], ids[1], '없는 책'] }])).toBeNull();
    const s = w.services.suggester.suggest(w.library, [{ topic, itemIds: ids }])!;
    const declined = w.services.suggester.decline(w.library, s, 'never');
    // 이름만 바꿔 다시 권해도 같은 책이면 묻지 않음
    expect(w.services.suggester.suggest(declined, [{ topic: { ...topic, key: 'ai:점술 서가', name: '점술 서가' }, itemIds: ids }])).toBeNull();
  });
});

describe('방 늘리기', () => {
  const cookBooks = (w: ReturnType<typeof world>) => ['김치찌개 레시피', '카레 레시피', '반찬 모음'].map((t) => w.add(t));

  it('6칸이 차면 받아들일 때 한 칸 늘고, 8칸이 차면 창고 보관만 된다', () => {
    const w = world();
    fillRooms(w, 6);
    const ids = cookBooks(w);
    const s = w.services.suggester.suggest(w.library)!;
    expect(s).toMatchObject({ kind: 'newShelf', room: { state: 'grow' } });
    const grown = w.services.suggester.accept(w.library, s, { itemIds: ids });
    expect(grown.roomGrew).toBe(true);
    expect(w.services.shelfRooms.roomCount(grown.library)).toBe(7);
    // 서가를 만드는 일에는 도장이 없음
    expect(grown.library.stamps).toHaveLength(0);

    const full = world();
    fillRooms(full, 8);
    const fullIds = cookBooks(full);
    const f = full.services.suggester.suggest(full.library)!;
    if (f.kind !== 'newShelf') throw new Error('새 서가 제안이어야 함');
    expect(f.room.state).toBe('full');
    expect(() => full.services.suggester.accept(full.library, f, { itemIds: fullIds })).toThrow('8칸까지');
    const swapped = full.services.suggester.accept(full.library, f, { itemIds: fullIds, storeShelfId: f.room.shelfToStore!.id });
    expect(full.services.shelfRooms.shelvesOnMap(swapped.library)).toHaveLength(8);
    expect(swapped.roomGrew).toBe(false);
  });

  it('새 서가는 고른 이름 · 테마로 들어가고, 이미 해낸 일의 밀린 도장을 찍는다', () => {
    const w = world();
    const ids = cookBooks(w);
    w.library = w.services.editor.replaceItem(w.library, { ...w.library.items[0], branch: 'todo', tasks: [{ text: '장보기', done: true }, { text: '끓이기', done: false }] });
    const s = w.services.suggester.suggest(w.library)!;
    const accepted = w.services.suggester.accept(w.library, s, { itemIds: ids.slice(0, 2), shelf: { name: '집밥 서가', theme: { id: 'kitchen', palette: 'night' } } });
    const shelf = accepted.library.shelves.at(-1)!;
    expect(shelf).toMatchObject({ name: '집밥 서가', kind: 'cook', theme: { id: 'kitchen', palette: 'night' } });
    expect(accepted).toMatchObject({ movedCount: 2, newStampCount: 1 });
    expect(accepted.library.items.find((i) => i.id === ids[2])!.shelfId).toBeNull();
    // 다음 책은 새 서가로 바로 감
    expect(w.services.classifier.guessShelfFor('두부 반찬 레시피', accepted.library.shelves)).toBe(shelf.id);
  });

  it('두 기기를 합쳐도 늘린 방은 줄지 않고, 거절한 기록은 모두 남는다', () => {
    const w = world();
    const mine = { ...w.library, extraRooms: 2, shelfAsks: { declined: [{ topic: 'cook', itemIds: ['a'] }], lastAskedOn: '2026-12-23' } };
    const theirs = { ...w.library, extraRooms: 1, shelfAsks: { declined: [{ topic: 'cook', itemIds: ['b'], until: '2026-12-30' }, { topic: 'lab', itemIds: ['c'] }], declinedWords: ['가방'] } };
    const ab = w.services.merger.merge(mine, theirs).library;
    const ba = w.services.merger.merge(theirs, mine).library;
    expect(ab.extraRooms).toBe(2);
    expect(ab.shelfAsks).toEqual({ declined: [{ topic: 'cook', itemIds: ['a', 'b'] }, { topic: 'lab', itemIds: ['c'] }], lastAskedOn: '2026-12-23', declinedWords: ['가방'] });
    expect(ba.shelfAsks).toEqual(ab.shelfAsks);
  });
});

describe('낱말로 서가 고르기 (12/24)', () => {
  it('먼저 만든 서가가 아니라 낱말이 더 많이 맞는 서가로 가고, 비기면 후보를 남긴다', () => {
    const w = world(['study', 'work']);
    const [study, work] = w.library.shelves;
    const { classifier } = w.services;
    expect(classifier.guessShelfFor('영어 면접 이력서 준비', w.library.shelves)).toBe(work.id);
    const tie = classifier.analyzeMemo('영어 면접 정리', w.library.shelves);
    expect(tie.shelfId).toBeNull();
    expect(tie.shelfCandidates).toEqual([study.id, work.id]);
    // 하나가 창고에 있으면 지도에 있는 쪽
    expect(classifier.guessShelfFor('영어 면접', [{ ...study, stored: true }, work])).toBe(work.id);
  });

  it('영어 낱말은 낱말 중간에 걸리지 않고, 머신러닝은 러닝이 아니다', () => {
    expect(HintWordMatcher.matches('email 정리', 'ai')).toBe(false);
    expect(HintWordMatcher.matches('AI로 일하기', 'ai')).toBe(true);
    expect(HintWordMatcher.matches('search 팁', 'rc')).toBe(false);
    expect(HintWordMatcher.best('머신러닝 입문', [{ value: 'fit', words: ['러닝'] }, { value: 'lab', words: ['머신러닝'] }])).toEqual(['lab']);
    expect(HintWordMatcher.best('러닝하며 듣는 머신러닝', [{ value: 'fit', words: ['러닝'] }, { value: 'lab', words: ['머신러닝'] }])).toEqual(['fit', 'lab']);
  });
});

describe('사서가 낱말 배우기', () => {
  it('제목에서 아직 모르는 낱말을 권하고, 기억하면 다음 책이 그 서가로 간다', () => {
    const w = world(['fit', 'work']);
    const fit = w.library.shelves[0];
    const id = w.add('2027 마라톤을 위한 추천 정리');
    const moved = w.services.editor.moveItemToShelf(w.library, id, fit.id);
    const words = w.services.learner.wordsToLearn(moved, moved.items[0], fit.id);
    expect(words).toEqual(['마라톤']);
    const learned = w.services.editor.personalizeShelf(moved, fit.id, { hintWords: [...w.services.learner.wordsOf(fit), words[0]] });
    expect(w.services.classifier.guessShelfFor('서울 마라톤 신청', learned.shelves)).toBe(fit.id);
    expect(w.services.classifier.guessShelfFor('요가 자세', learned.shelves)).toBe(fit.id); // 원래 낱말도 그대로
    expect(w.services.learner.wordsToLearn(learned, learned.items[0], fit.id)).toEqual([]);
    const declined = w.services.suggester.declineWords(moved, words);
    expect(w.services.learner.wordsToLearn(declined, declined.items[0], fit.id)).toEqual([]);
  });
});
