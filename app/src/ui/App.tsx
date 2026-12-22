import { useEffect, useRef, useState } from 'preact/hooks';
import { CFG, TEXT } from '../config';
import { libLevel } from '../domain/growth';
import { emptyLibrary } from '../domain/library';
import { refreshDay } from '../domain/recommend';
import { SchemaError, type Library } from '../domain/schema';
import type { Storage } from '../ports/storage';
import { isDesktopChrome, newId, today } from './env';
import { draw, H, hit, W } from './map';
import { Onboard } from './Onboard';

const SCALE = 3;

type Load = { k: 'loading' } | { k: 'first' } | { k: 'ready'; lib: Library } | { k: 'error'; msg: string };

export function App({ storage }: { storage: Storage }) {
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

  const commit = async (lib: Library) => {
    try {
      await storage.save(lib);
      setSaveErr(false);
      setSt({ k: 'ready', lib });
    } catch {
      setSaveErr(true);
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
        <Home lib={st.lib} />
      )}
    </div>
  );
}

function Home({ lib }: { lib: Library }) {
  const cv = useRef<HTMLCanvasElement>(null);
  const [msg, setMsg] = useState('');
  const total = lib.stamps.length;
  const lv = libLevel(total);
  const nextAt = CFG.libAt[lv + 1];

  useEffect(() => {
    const c = cv.current!;
    const ctx = c.getContext('2d')!;
    ctx.setTransform(SCALE, 0, 0, SCALE, 0, 0);
    ctx.imageSmoothingEnabled = false;
    draw(ctx, lib, today());
  }, [lib]);

  const onClick = (e: MouseEvent) => {
    const c = cv.current!;
    const r = c.getBoundingClientRect();
    const t = hit(lib, ((e.clientX - r.left) / r.width) * W, ((e.clientY - r.top) / r.height) * H);
    if (t) setMsg(`(다음 단계) ${t} 창을 엽니다`);
  };

  return (
    <>
      <header class="hud">
        <h1>{lib.libName}</h1>
        <span class="lv">LV.{lv + 1}</span>
        <span class="cap">STAMP {total}{nextAt ? `/${nextAt}` : ''}</span>
        <nav>
          <button class="btn sm" disabled>{TEXT.newBooks} ({lib.items.filter((b) => b.where === 'new').length})</button>
          <button class="btn sm" disabled>{TEXT.folder}</button>
          <button class="btn pri" disabled title="다음 단계에서 연결">{TEXT.capture}</button>
        </nav>
      </header>
      <section class="map" aria-label="내 도서관 건물 지도">
        <canvas ref={cv} width={W * SCALE} height={H * SCALE} onClick={onClick} />
      </section>
      {msg && <p class="cap">{msg}</p>}
      <section class="panel">
        <h2>오늘 추천</h2>
        {lib.rec.picks.length === 0 && (
          <div class="state">
            <b>{TEXT.emptyLibraryTitle}</b>
            <p>{TEXT.emptyLibraryBody}</p>
            <button class="btn pri" disabled>{TEXT.capture}</button>
          </div>
        )}
      </section>
    </>
  );
}
