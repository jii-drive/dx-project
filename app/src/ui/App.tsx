import { useEffect, useState } from 'preact/hooks';
import { TEXT } from '../config';
import { emptyLibrary } from '../domain/library';
import { refreshDay } from '../domain/recommend';
import { SchemaError, type Library } from '../domain/schema';
import type { AIProvider } from '../ports/ai';
import type { Storage } from '../ports/storage';
import { isDesktopChrome, newId, today } from './env';
import { Home } from './Home';
import { Onboard } from './Onboard';

type Load = { k: 'loading' } | { k: 'first' } | { k: 'ready'; lib: Library } | { k: 'error'; msg: string };

export function App({ storage, ai }: { storage: Storage; ai: AIProvider }) {
  const [st, setSt] = useState<Load>({ k: 'loading' });
  const [saveErr, setSaveErr] = useState(false);

  useEffect(() => {
    storage
      .load()
      .then((lib) => setSt(lib ? { k: 'ready', lib: refreshDay(lib, today()).lib } : { k: 'first' }))
      .catch((e) =>
        setSt({
          k: 'error',
          msg: e instanceof SchemaError ? `저장된 도서관의 형식을 모르겠어요 (schemaVersion: ${String(e.found)}).` : '브라우저 저장 공간을 열지 못했어요.',
        }),
      );
  }, [storage]);

  /** 저장이 된 뒤에만 화면을 바꿉니다. 실패하면 false (도장 · 꽂기를 보여 주지 않음) */
  const commit = async (lib: Library): Promise<boolean> => {
    try {
      await storage.save(lib);
      setSaveErr(false);
      setSt({ k: 'ready', lib });
      return true;
    } catch {
      setSaveErr(true);
      return false;
    }
  };

  if (st.k === 'loading') return <div class="wrap"><p class="cap">도서관을 여는 중이에요…</p></div>;
  if (st.k === 'error')
    return (
      <div class="wrap">
        <div class="state">
          <b>도서관을 불러오지 못했어요</b>
          <p>{st.msg} 지금 저장된 내용은 지우지 않았어요.</p>
          <button class="btn pri" onClick={() => location.reload()}>다시 시도</button>
        </div>
      </div>
    );

  return (
    <div class="wrap">
      {!isDesktopChrome() && <div class="notice">{TEXT.notChrome}</div>}
      {saveErr && <div class="err">저장하지 못했어요. 브라우저 저장 공간이 가득 찼거나 다른 탭에서 쓰는 중일 수 있어요. 아직 아무것도 바뀌지 않았어요.</div>}
      {st.k === 'first' ? (
        <Onboard onDone={(o) => commit(refreshDay(emptyLibrary(today(), { ...o, newId }), today()).lib)} />
      ) : (
        <Home lib={st.lib} ai={ai} commit={commit} />
      )}
    </div>
  );
}

