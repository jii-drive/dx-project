import { useState } from 'preact/hooks';
import { SCREEN_TEXT } from '../config';
import { LibraryLookup } from '../domain/LibraryLookup';
import type { Library, ShelfThemeChoice } from '../domain/model';
import type { ShelfSuggestion, SuggestionAnswer } from '../domain/ShelfSuggester';
import { KoreanText } from './KoreanText';
import { useSonia } from './SoniaContext';
import { ThemePicker } from './ThemePicker';
import { Win } from './Win';

/**
 * 사서의 새 서가 제안을 확인하는 창 (12/24). 이름 · 테마 · 옮길 책 · 들일 자리를 고친 뒤 들입니다.
 * 확인하기 전에는 아무것도 바뀌지 않습니다.
 */
export function NewShelfWindow({ lib, suggestion, onAccept, onClose }: {
  lib: Library;
  suggestion: Extract<ShelfSuggestion, { kind: 'newShelf' }>;
  onAccept: (answer: SuggestionAnswer) => void;
  onClose: () => void;
}) {
  const { shelfRooms } = useSonia();
  const { topic, room } = suggestion;
  const [name, setName] = useState(topic.name);
  const [intro, setIntro] = useState(topic.intro ?? '');
  const [theme, setTheme] = useState<ShelfThemeChoice>({ id: topic.theme });
  const [chosen, setChosen] = useState<string[]>(suggestion.itemIds);
  const [storeInstead, setStoreInstead] = useState(room.state === 'full');
  const [error, setError] = useState('');
  const toStore = room.state === 'empty' ? undefined : room.shelfToStore;

  const accept = () => {
    const trimmed = name.trim();
    if (!trimmed) return setError('서가 이름을 적어 주세요.');
    if (lib.shelves.some((shelf) => shelf.name === trimmed)) return setError('같은 이름의 서가가 있어요. 다른 이름을 적어 주세요.');
    onAccept({ itemIds: chosen, shelf: { name: trimmed, intro, theme }, storeShelfId: storeInstead ? toStore?.id : undefined });
  };

  return (
    <Win title="새 서가 들이기" onClose={onClose} wide>
      <div class={`field ${error ? 'bad' : ''}`}>
        <label for="new-shelf-name">서가 이름</label>
        <input id="new-shelf-name" value={name} maxLength={20} onInput={(e) => setName(e.currentTarget.value)} />
        {error && <p class="ferr">! {error}</p>}
      </div>
      <div class="field">
        <label for="new-shelf-intro">한 줄 소개 (선택)</label>
        <input id="new-shelf-intro" value={intro} maxLength={40} placeholder="예: 주말 캠핑 준비" onInput={(e) => setIntro(e.currentTarget.value)} />
      </div>
      <div class="sec">이 서가로 보낼 책 {chosen.length}권</div>
      <p class="cap">꽂을 곳만 정해 두고, 책은 {SCREEN_TEXT.newBooks}에 그대로 있어요. 해내거나 습득하면 서가에 꽂혀요.</p>
      <div class="picklist">
        {suggestion.itemIds.map((id) => (
          <label>
            <input type="checkbox" checked={chosen.includes(id)} onChange={() => setChosen(chosen.includes(id) ? chosen.filter((x) => x !== id) : [...chosen, id])} />
            {LibraryLookup.findItem(lib, id)?.title}
          </label>
        ))}
      </div>
      {room.state !== 'empty' && (
        <>
          <div class="sec">들일 자리</div>
          <div class="picklist">
            {room.state === 'grow' && (
              <label>
                <input type="radio" name="room" checked={!storeInstead} onChange={() => setStoreInstead(false)} />
                방을 하나 늘리기 ({shelfRooms.roomCount(lib)}칸 → {shelfRooms.roomCount(lib) + 1}칸)
              </label>
            )}
            {toStore && (
              <label>
                <input type="radio" name="room" checked={storeInstead} onChange={() => setStoreInstead(true)} />
                {KoreanText.withParticle(toStore.name, '을', '를')} 창고에 보관하고 그 방에 들이기
              </label>
            )}
          </div>
          {room.state === 'full' && <p class="cap">방 {shelfRooms.roomCount(lib)}칸이 모두 찼어요. 창고에 보관한 서가는 도장 · LV · 책 그대로 언제든 돌아와요.</p>}
        </>
      )}
      <div class="sec">방 테마</div>
      <ThemePicker first={topic.theme} kind={topic.kind} value={theme} onChange={setTheme} />
      <div class="actions">
        <button class="btn" onClick={onClose}>그만두기</button>
        <button class="btn pri" onClick={accept}>서가 들이기</button>
      </div>
    </Win>
  );
}
