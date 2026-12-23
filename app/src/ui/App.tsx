import { useEffect, useState } from 'preact/hooks';
import { SCREEN_TEXT } from '../config';
import type { NewLibraryChoices } from '../domain/LibraryFactory';
import { UnreadableLibraryError } from '../domain/LibraryMigrator';
import type { Library } from '../domain/model';
import { BrowserTools } from './BrowserTools';
import { Home } from './Home';
import { Onboard } from './Onboard';
import { useSonia } from './SoniaContext';

type Opening = { stage: 'opening' } | { stage: 'firstVisit' } | { stage: 'ready'; library: Library } | { stage: 'failed'; message: string };

/**
 * 앱의 맨 바깥: 이 브라우저의 도서관을 열고, 동기화를 시작하고, 처음이면 S09를 보여 줍니다.
 *
 * 화면이 그리는 도서관은 언제나 LibraryKeeper가 알려 준 것입니다.
 * (이 기기에서 고친 것이든, 다른 기기에서 고쳐 서버에서 받아 온 것이든 같은 길로 들어옴)
 */
export function App() {
  const sonia = useSonia();
  const [opening, setOpening] = useState<Opening>({ stage: 'opening' });
  const [lastSaveFailed, setLastSaveFailed] = useState(false);

  useEffect(() => {
    const stopListening = sonia.keeper.subscribe((library) => setOpening({ stage: 'ready', library }));
    void openLibrary();
    return stopListening;

    async function openLibrary() {
      try {
        const saved = await sonia.keeper.loadFromThisDevice();
        if (saved) {
          // 날이 바뀌었으면 오늘 추천을 새로 고름 (고를 게 바뀌었을 때만 저장)
          const refreshed = sonia.recommender.refreshForToday(saved).library;
          if (refreshed !== saved) await sonia.keeper.replace(refreshed);
          setOpening({ stage: 'ready', library: sonia.keeper.current ?? saved });
        } else {
          setOpening({ stage: 'firstVisit' });
        }
      } catch (error) {
        setOpening({
          stage: 'failed',
          message:
            error instanceof UnreadableLibraryError
              ? `저장된 도서관의 형식을 모르겠어요 (schemaVersion: ${String(error.foundVersion)}). 더 새 버전의 소냐에서 쓴 도서관일 수 있어요.`
              : '브라우저 저장 공간을 열지 못했어요.',
        });
        return;
      }
      // 동기화는 화면을 띄운 뒤에 시작 (로그인하지 않았으면 아무것도 보내지 않음)
      void sonia.sync.start();
    }
  }, [sonia]);

  /** 화면이 도서관을 바꿀 때 부르는 단 하나의 길. 저장이 된 뒤에만 화면이 바뀌고, 실패하면 false */
  const saveLibrary = async (library: Library): Promise<boolean> => {
    const saved = await sonia.keeper.replace(library);
    setLastSaveFailed(!saved);
    return saved;
  };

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
