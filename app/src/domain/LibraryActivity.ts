import { LibraryLookup } from './LibraryLookup';
import type { Day, Library } from './model';

/** 사서 활동 기록 한 줄 */
export interface ActivityLine {
  day: Day;
  text: string;
}

/**
 * 사서 활동 기록 (지도 옆 ACTIVITY). 프로토타입 v2와 같은 자리입니다.
 *
 * 따로 기록을 저장하지 않고, 도서관에 이미 있는 날짜(맡긴 날 · 도장 찍은 날 · 서가에 꽂은 날)에서 만듭니다.
 * 그래서 저장 모양(schema)을 바꾸지 않아도 되고, 다른 기기에서 합쳐진 활동도 그대로 보입니다.
 * 날짜만 있고 시각이 없으므로, 같은 날 안의 순서는 "맡김 → 해냄 · 습득 → 꽂힘" 순으로 둡니다.
 */
export class LibraryActivity {
  /** 가장 최근 것부터 count줄 */
  recentLines(library: Library, count: number): ActivityLine[] {
    const lines: { day: Day; order: number; text: string }[] = [];
    library.items.forEach((item, index) => {
      lines.push({ day: item.addedAt, order: index, text: `「${item.title}」 맡겨서 새로운 도서에 꽂았어요` });
      if (item.where === 'shelf' && item.shelvedAt) {
        const shelf = LibraryLookup.findShelf(library, item.shelfId);
        lines.push({ day: item.shelvedAt, order: 200000 + index, text: `「${item.title}」 ${shelf?.name ?? '서가'}에 꽂았어요` });
      }
    });
    library.stamps.forEach((stamp, index) => {
      const item = LibraryLookup.findItem(library, stamp.itemId);
      const shelf = LibraryLookup.findShelf(library, stamp.shelfId);
      if (stamp.kind === 'done') return; // 다 해냄은 "서가에 꽂았어요" 줄과 겹치므로 생략
      const what = item ? `「${item.title}」` : '자료';
      const verb = stamp.kind === 'absorb' ? '습득했어요' : '할 일을 해냈어요';
      lines.push({ day: stamp.at, order: 100000 + index, text: `${what} ${verb}. ${shelf?.name ?? '서가'} 대출 카드에 도장` });
    });
    return lines
      .sort((a, b) => (a.day === b.day ? b.order - a.order : a.day < b.day ? 1 : -1))
      .slice(0, count)
      .map(({ day, text }) => ({ day, text }));
  }
}
