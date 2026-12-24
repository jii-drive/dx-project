import { SCREEN_TEXT } from '../config';
import type { NewLibraryChoices } from '../domain/LibraryFactory';
import { BrowserTools } from './BrowserTools';
import { Home } from './Home';
import { Onboard } from './Onboard';
import { useSonia } from './SoniaContext';
import { useLibrary } from './useLibrary';

/**
 * 앱의 맨 바깥: 이 브라우저의 도서관을 열고, 동기화를 시작하고, 처음이면 S09를 보여 줍니다.
 *
 * 화면이 그리는 도서관은 언제나 LibraryKeeper가 알려 준 것입니다.
 * (이 기기에서 고친 것이든, 다른 기기에서 고쳐 서버에서 받아 온 것이든 같은 길로 들어옴)
 */
export function App() {
  const sonia = useSonia();
  const { opening, saveLibrary, lastSaveFailed } = useLibrary();

  const openNewLibrary = (choices: NewLibraryChoices) => {
    const library = sonia.factory.createEmptyLibrary(choices);
    return saveLibrary(sonia.recommender.refreshForToday(library).library);
  };

  if (opening.stage === 'opening') return <div class="wrap"><p class="cap">도서관을 여는 중이에요…</p></div>;
  if (opening.stage === 'failed')
    return (
      <div class="wrap">
        <div class="state">
          <b>도서관을 불러오지 못했어요</b>
          <p>{opening.message} 지금 저장된 내용은 지우지 않았어요.</p>
          <button class="btn pri" onClick={() => location.reload()}>다시 시도</button>
        </div>
      </div>
    );

  return (
    <div class="wrap">
      {!BrowserTools.isDesktopChrome() && <div class="notice">{SCREEN_TEXT.notChrome}</div>}
      {lastSaveFailed && <div class="err">저장하지 못했어요. 브라우저 저장 공간이 가득 찼거나 다른 탭에서 쓰는 중일 수 있어요. 아직 아무것도 바뀌지 않았어요.</div>}
      {opening.stage === 'firstVisit' ? <Onboard onDone={openNewLibrary} /> : <Home library={opening.library} saveLibrary={saveLibrary} />}
    </div>
  );
}
