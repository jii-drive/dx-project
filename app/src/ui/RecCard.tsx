import { LibraryLookup } from '../domain/LibraryLookup';
import type { Library } from '../domain/model';
import { KoreanText } from './KoreanText';

export interface RecHandlers {
  open: (itemId: string) => void;
  check: (itemId: string, i: number) => void;
  skip: (k: string) => void;
  defer: (k: string) => void;
}

/** 오늘 추천 카드: 지식 = 펼쳐 보기 · 다른 거 · 나중에 / 할 일 = ✓ 해냈어요 · 다른 거 · 나중에 */
export function RecCard({ lib, k, h }: { lib: Library; k: string; h: RecHandlers }) {
  const [id, idx] = k.split(':');
  const it = LibraryLookup.findItem(lib, id);
  if (!it) return null;
  const i = idx === undefined ? -1 : +idx;
  return (
    <div class="q">
      <div>
      <div class="m">
        <span class={`tag ${it.shelfId ? '' : 'none'}`}>{KoreanText.shelfTagOf(lib, it)}</span>
        <span class={`badge ${it.branch}`}>{KoreanText.branchNameOf(it)}</span>
        {i >= 0 && <span>「{it.title}」의 할 일</span>}
      </div>
      <h4>{i >= 0 ? it.tasks[i].text : it.title}</h4>
      </div>
      <div class="a">
        {i >= 0 ? (
          <button class="btn pri" onClick={() => h.check(id, i)}>✓ 해냈어요</button>
        ) : (
          <button class="btn pri" onClick={() => h.open(id)}>펼쳐 보기</button>
        )}
        {i >= 0 && <button class="btn" onClick={() => h.open(id)}>자료 보기</button>}
        <button class="btn" onClick={() => h.skip(k)}>다른 거</button>
        <button class="btn" onClick={() => h.defer(k)}>나중에</button>
      </div>
    </div>
  );
}
