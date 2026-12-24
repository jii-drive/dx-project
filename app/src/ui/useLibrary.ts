import { useEffect, useState } from 'preact/hooks';
import { UnreadableLibraryError } from '../domain/LibraryMigrator';
import type { Library } from '../domain/model';
import { useSonia } from './SoniaContext';

export type Opening = { stage: 'opening' } | { stage: 'firstVisit' } | { stage: 'ready'; library: Library } | { stage: 'failed'; message: string };

/** 도서관을 바꾸는 길. 백업을 불러올 때만 'import'(지금 것과 합치지 않고 통째로 바꿈) */
export type SaveLibrary = (library: Library, origin?: 'thisDevice' | 'import') => Promise<boolean>;

/**
 * 도서관 열기 · 저장 · 동기화 시작. 큰 창(App)과 작은 창(Mini)이 같은 길로 엽니다.
 * 화면이 그리는 도서관은 언제나 LibraryKeeper가 알려 준 것입니다.
 */
/** 처음부터 다시 시작한 뒤 아직 온보딩하지 않은 도서관이면 첫 화면, 아니면 도서관 (12/24) */
const stageFor = (library: Library): Opening => (library.awaitingSetup ? { stage: 'firstVisit' } : { stage: 'ready', library });

export function useLibrary() {
  const sonia = useSonia();
  const [opening, setOpening] = useState<Opening>({ stage: 'opening' });
  const [lastSaveFailed, setLastSaveFailed] = useState(false);

  useEffect(() => {
    const stopListening = sonia.keeper.subscribe((library) => setOpening(stageFor(library)));
    void openLibrary();
    // 다른 창에서 "이 브라우저에서 지우기"를 고르면 이 창도 처음부터 다시 엶
    const stopWatchingForget = sonia.keeper.onForgottenInAnotherWindow(() => location.reload());
    // 켜 둔 채 날이 바뀌어도(작은 창은 하루 종일 켜 두기 쉬움) 창으로 돌아오면 오늘 추천을 새로 고름
    const refreshWhenBack = () => {
      const current = sonia.keeper.current;
      if (document.visibilityState !== 'visible' || !current || current.awaitingSetup || current.recommendations.day === sonia.clock.today()) return;
      void sonia.keeper.replace(sonia.recommender.refreshForToday(current).library);
    };
    document.addEventListener('visibilitychange', refreshWhenBack);
    window.addEventListener('focus', refreshWhenBack);
    return () => {
      stopListening();
      stopWatchingForget();
      document.removeEventListener('visibilitychange', refreshWhenBack);
      window.removeEventListener('focus', refreshWhenBack);
    };

    async function openLibrary() {
      try {
        const saved = await sonia.keeper.loadFromThisDevice();
        if (saved) {
          // 날이 바뀌었으면 오늘 추천을 새로 고름 (고를 게 바뀌었을 때만 저장)
          const refreshed = saved.awaitingSetup ? saved : sonia.recommender.refreshForToday(saved).library;
          if (refreshed !== saved) await sonia.keeper.replace(refreshed);
          setOpening(stageFor(sonia.keeper.current ?? saved));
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
  const saveLibrary: SaveLibrary = async (library, origin) => {
    const saved = await sonia.keeper.replace(library, origin);
    setLastSaveFailed(!saved);
    return saved;
  };

  return { opening, saveLibrary, lastSaveFailed };
}
