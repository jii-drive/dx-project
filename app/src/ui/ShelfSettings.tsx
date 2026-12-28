import { KoreanText } from './KoreanText';
import { useState } from 'preact/hooks';
import type { CustomTheme, Library, Shelf, ShelfThemeChoice } from '../domain/model';
import { useSonia } from './SoniaContext';
import { ThemeMaker, ThemePicker, ThemePreview } from './ThemePicker';
import { ThemeOfShelf } from './ThemeOfShelf';

export type PersonalizeShelf = (shelfId: string, changes: Partial<Pick<Shelf, 'name' | 'intro' | 'hintWords' | 'theme' | 'madeTheme'>>) => Promise<boolean>;

/** 서가 설정 탭 (12/24 서가 개인화): 이름 · 한 줄 소개 · 낱말 · 방 테마 · 창고. 무엇을 바꿔도 도장 · LV · 책은 그대로 */
export function ShelfSettings({ lib, shelf, onPersonalize, onStore }: { lib: Library; shelf: Shelf; onPersonalize: PersonalizeShelf; onStore: () => void }) {
  const { learner, growth } = useSonia();
  const [name, setName] = useState(shelf.name);
  const [intro, setIntro] = useState(shelf.intro ?? '');
  const wordsNow = learner.wordsOf(shelf).join(', ');
  const [words, setWords] = useState(wordsNow);
  const [error, setError] = useState('');
  const [theme, setTheme] = useState<ShelfThemeChoice | undefined>(shelf.theme);
  const [made, setMade] = useState<CustomTheme | undefined>(shelf.madeTheme);

  const personalityChanged = name.trim() !== shelf.name || intro.trim() !== (shelf.intro ?? '') || words.trim() !== wordsNow;
  const themeChanged = JSON.stringify(theme) !== JSON.stringify(shelf.theme) || made !== shelf.madeTheme;
  const preview = ThemeOfShelf.resolve({ kind: shelf.kind, theme, madeTheme: made });

  const savePersonality = async () => {
    const trimmed = name.trim();
    if (!trimmed) return setError('서가 이름을 적어 주세요.');
    if (lib.shelves.some((other) => other.id !== shelf.id && other.name === trimmed)) return setError('같은 이름의 서가가 있어요. 다른 이름을 적어 주세요.');
    setError('');
    // 낱말을 고치지 않았으면 종류의 낱말을 계속 따르게 비워 둠
    await onPersonalize(shelf.id, { name: trimmed, intro, ...(words.trim() !== wordsNow ? { hintWords: words.split(/[,\n]/) } : {}) });
  };

  return (
    <>
      <div class={`field ${error ? 'bad' : ''}`}>
        <label for="sh-name">서가 이름</label>
        <input id="sh-name" value={name} maxLength={20} onInput={(e) => setName(e.currentTarget.value)} />
        {error && <p class="ferr">! {error}</p>}
      </div>
      <div class="field">
        <label for="sh-intro">한 줄 소개</label>
        <input id="sh-intro" value={intro} maxLength={40} placeholder="예: 내년 봄 이직 준비" onInput={(e) => setIntro(e.currentTarget.value)} />
        <small>AI 도움을 켰다면 사서가 책 꽂을 곳을 정할 때 함께 봐요.</small>
      </div>
      <div class="field">
        <label for="sh-words">이 서가로 보낼 낱말</label>
        <textarea id="sh-words" rows={3} value={words} onInput={(e) => setWords(e.currentTarget.value)} />
        <small>쉼표로 나눠 적어 주세요. 제목에 이 낱말이 있으면 사서가 이 서가로 보내요. 이미 맡긴 책은 옮기지 않아요.</small>
      </div>
      <div class="actions"><button class="btn pri" disabled={!personalityChanged} onClick={savePersonality}>저장하기</button></div>

      <div class="sec">방 테마</div>
      <p class="cap">테마를 바꿔도 도장 · LV · 책은 그대로예요.</p>
      {preview && (
        <div class="themebig">
          <ThemePreview theme={preview} width={210} height={96} level={Math.max(4, growth.shelfLevelFor(growth.stampsOnShelf(lib, shelf.id).length))} />
          <span>{preview.label}{themeChanged ? ' 미리보기' : ''}</span>
        </div>
      )}
      <ThemePicker kind={shelf.kind} value={theme} madeTheme={made} onChange={setTheme} />
      <ThemeMaker shelf={shelf} onMade={(made) => (setMade(made), setTheme({ id: 'made', palette: 'basic' }))} />
      <div class="actions">
        <button class="btn pri" disabled={!themeChanged || !theme} onClick={() => onPersonalize(shelf.id, { theme, ...(made ? { madeTheme: made } : {}) })}>테마 적용하기</button>
      </div>

      <div class="sec">창고에 보관하기</div>
      <p class="cap">덜 볼 서가를 통째로 치워 둬요. 지우지 않고 {KoreanText.folderNameOf(lib)}의 창고/ 에 두며, 이 방은 빈 방이 되어 다른 서가를 들일 수 있어요. 도장과 LV은 그대로이고, 언제든 다시 배치할 수 있어요.</p>
      <div class="actions"><button class="btn" onClick={onStore}>창고에 보관하기</button></div>
    </>
  );
}
