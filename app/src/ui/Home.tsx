import { useEffect, useRef, useState } from 'preact/hooks';
import { CFG, TEXT } from '../config';
import { dayLabel } from '../domain/dates';
import { absorb, completeTask, libLevel, type GrowthResult } from '../domain/growth';
import { appendWiki, EditError, editTasks, moveItem, reclassify, setWhen, setWiki } from '../domain/edit';
import { book, newBooks, releaseItem, renameShelf, setStored, shelf } from '../domain/library';
import { wikiSection } from '../domain/markdown';
import { deferPick, freshPicks, keepItem, pickOneMore, refreshDay, skipPick } from '../domain/recommend';
import type { Item, Library } from '../domain/schema';
import { textFromDrop } from '../adapters/drop-capture';
import type { AIProvider } from '../ports/ai';
import { classifyInput, handOffBulk, handOffLink, handOffMemo, place, type AiNote, type Ctx, type Outcome } from '../services/handoff';
import { CaptureWindow, type CaptureSubmit } from './CaptureWindow';
import { Dialog, type Say } from './Dialog';
import { newId, today } from './env';
import { draw, H, hit, W } from './map';
import { BookWindow, ConfirmRelease, type BookHandlers } from './BookWindow';
import { LevelUp } from './LevelUp';
import { NewBooks } from './NewBooks';
import { RecCard, type RecHandlers } from './RecCard';
import { ShelfWindow, StorageWindow, type ShelfHandlers, type ShelfTab } from './ShelfWindow';
import { branchName, jo, qo, shelfTag, tag } from './text';

const SCALE = 3;

type WinState = { k: 'new' } | { k: 'book'; id: string } | { k: 'release'; id: string } | { k: 'levelup'; shelfName: string; from: number; to: number; back: WinState | null } | { k: 'shelf'; id: string; tab?: ShelfTab } | { k: 'storage' };

export function Home({ lib, ai, commit }: { lib: Library; ai: AIProvider; commit: (l: Library) => Promise<boolean> }) {
  const cv = useRef<HTMLCanvasElement>(null);
  const [say, setSay] = useState<Say | null>({ text: `어서 오세요, ${jo(lib.libName, '이에요', '예요')}.\n크롬 주소창의 링크를 끌어서 지도 위 저에게 놓아 주세요.` });
  const [capture, setCapture] = useState<null | { tab: 'link' | 'memo'; text: string; err?: string }>(null);
  const [busy, setBusy] = useState(false);
  const [drag, setDrag] = useState(false);
  const [toast, setToast] = useState('');
  const [win, setWin] = useState<WinState | null>(null);
  const total = lib.stamps.length;
  const lv = libLevel(total);
  const nextAt = CFG.libAt[lv + 1];

  useEffect(() => {
    const ctx = cv.current!.getContext('2d')!;
    ctx.setTransform(SCALE, 0, 0, SCALE, 0, 0);
    ctx.imageSmoothingEnabled = false;
    draw(ctx, lib, today());
  }, [lib]);

  useEffect(() => {
    if (!toast) return;
    const t = setTimeout(() => setToast(''), 2600);
    return () => clearTimeout(t);
  }, [toast]);

  const ctx = (): Ctx => ({ lib, today: today(), newId, ai });

  const aiLine = (n: AiNote, it: Item) =>
    n === 'failed' ? '\n(AI 도움에 연결하지 못해 제목과 주소로 정했어요)' : n === 'off' && it.type === 'link' && it.branch === 'know' && !it.unreadable ? '\n(AI 도움이 꺼져 있어 요약은 비워 뒀어요)' : '';

  const report = (next: Library, it: Item, n: AiNote) => {
    if (it.unreadable) return setSay({ text: `어느 서가인지 모르겠어요. 서가 미정으로 새로운 도서에 둘게요.\n한 줄만 적어 주시면 다시 분류할게요.${aiLine(n, it)}` });
    const head = `읽어 봤어요! ① 서가: ${shelfTag(next, it)} ② 갈래: ${branchName(it)}${it.branch === 'todo' ? ` ③ 할 일 ${it.tasks.length}개로 나눴어요` : ''}`;
    const inRec = next.rec.picks.some((k) => k.split(':')[0] === it.id);
    const tail = `새로운 도서에 ${qo(it.title)} 꽂았어요.${inRec ? (it.branch === 'todo' ? ' 첫 할 일은 오늘 추천에도 올려 뒀어요.' : ' 오늘 추천에도 올려 뒀어요.') : ''}`;
    setSay({
      text: `${head}\n${tail}${it.shelfId ? '' : '\n꽂을 서가를 못 정해 서가 미정으로 두었어요.'}${aiLine(n, it)}`,
      choices: [{ label: '펼쳐 보기', kind: 'pri', run: () => setWin({ k: 'book', id: it.id }) }, { label: '계속하기' }],
    });
  };

  const settle = async (o: Outcome) => {
    if (o.k === 'duplicate') return setSay({ text: `이미 맡겨 주신 자료예요. ${qo(o.item.title).slice(0, -1)}`, choices: [{ label: '괜찮아요' }] });
    if (o.k === 'stored') {
      const name = o.shelfName;
      const finishWith = async (replace: boolean) => {
        const r = place(ctx(), o.analysis, o.aiNote, replace);
        if (await commit(r.lib)) report(r.lib, r.item, o.aiNote);
      };
      return setSay({
        text: `${name.replace(/\s*서가$/, '')} 책 같아요. ${jo(name, '은', '는')} 창고에 보관해 두었는데, ${jo(name, '을', '를')} 다시 배치할까요?`,
        choices: [
          { label: '다시 배치하기', kind: 'pri', run: () => finishWith(true) },
          { label: '아니요, 새로운 도서에만', run: () => finishWith(false) },
        ],
      });
    }
    if (await commit(o.lib)) report(o.lib, o.item, o.aiNote);
  };

  const run = async (job: () => Promise<void>) => {
    if (busy) return setToast('잠시만요, 앞의 책을 꽂는 중이에요.');
    setBusy(true);
    setSay({ text: '읽어 보는 중이에요…' });
    try {
      await job();
    } finally {
      setBusy(false);
    }
  };

  const submit = (s: CaptureSubmit) => {
    setCapture(null);
    if (s.k === 'link') return run(async () => settle(await handOffLink(s.link, ctx())));
    if (s.k === 'memo') return run(async () => settle(handOffMemo(s.text, ctx(), { branch: s.branch, shelfId: s.shelfId })));
    return run(async () => {
      const r = await handOffBulk(s.text, ctx());
      if (!(await commit(r.lib))) return;
      const c = (f: (i: Item) => boolean) => r.added.filter(f).length;
      const extra = [r.duplicates && `이미 맡긴 링크 ${r.duplicates}개`, r.skipped && `링크가 아닌 줄 ${r.skipped}개`].filter(Boolean).join(' · ');
      setSay({
        text: `옮기기 끝! 링크 ${r.added.length}개를 새로운 도서에 꽂았어요.\n할 일 ${c((i) => i.branch === 'todo')}권 · 지식 ${c((i) => i.branch === 'know' && !i.unreadable)}권 · 서가 미정 ${c((i) => !i.shelfId)}권${extra ? `\n(${extra}는 건너뜀)` : ''}`,
      });
    });
  };

  /** 꽂을 곳 서가가 창고에 있으면 먼저 다시 배치할지 묻고, 답하면 go를 이어서 부릅니다 */
  const withPlaced = (itemId: string, go: (l: Library) => void) => {
    const it = book(lib, itemId);
    const s = it && shelf(lib, it.shelfId);
    if (!s?.stored) return go(lib);
    setSay({
      text: `${jo(s.name, '은', '는')} 창고에 보관해 두었어요. ${jo(s.name, '을', '를')} 다시 배치하고 꽂을까요?`,
      choices: [
        { label: '다시 배치하기', kind: 'pri', run: () => go(setStored(lib, s.id, false)) },
        { label: '그만두기' },
      ],
    });
  };

  const afterGrowth = async (r: GrowthResult, it: Item, verb: 'check' | 'absorb') => {
    const next = refreshDay(r.lib, today()).lib;
    if (!(await commit(next))) return;
    const s = shelf(next, it.shelfId);
    const left = book(next, it.id)?.tasks.filter((t) => !t.done).length ?? 0;
    if (verb === 'absorb') setSay({ text: `${s!.name}에 ${qo(it.title)} 꽂았어요. 습득 도장을 찍고, 소냐 폴더에 md 파일로 남겼어요.` });
    else if (!r.stamps.length) setSay({ text: `해냈어요! 꽂을 서가가 정해지면 다음부터 도장을 찍을게요.${left ? ` 할 일 ${left}개가 남았어요.` : ''}` });
    else if (r.shelved) setSay({ text: `${qo(it.title).replace(/을$|를$/, '')}의 할 일을 모두 해냈어요!\n${s!.name}에 꽂고 다 해냄 도장까지 찍었어요.` });
    else setSay({ text: `대출 카드에 도장을 찍었어요.\n${qo(it.title).replace(/을$|를$/, '')}에 할 일 ${left}개가 남았어요. 모두 해내면 ${s!.name}에 꽂을게요.` });
    // LEVEL UP 창을 닫으면 보던 창(자료 펼치기 · 새로운 도서)으로 돌아갑니다
    if (r.levelUp && s) setWin((w) => ({ k: 'levelup', shelfName: s.name, from: r.levelUp![0], to: r.levelUp![1], back: w?.k === 'levelup' ? w.back : w }));
  };

  const check = (itemId: string, i: number) =>
    withPlaced(itemId, (base) => {
      const it = book(base, itemId)!;
      afterGrowth(completeTask(base, itemId, i, today()), it, 'check');
    });

  const doAbsorb = (itemId: string) =>
    withPlaced(itemId, (base) => {
      const it = book(base, itemId)!;
      setWin(null);
      afterGrowth(absorb(base, itemId, today()), it, 'absorb');
    });

  const doRelease = async (itemId: string) => {
    const it = book(lib, itemId);
    if (!it) return;
    if (!(await commit(refreshDay(releaseItem(lib, itemId), today()).lib))) return;
    setWin(null);
    setSay({ text: `${qo(it.title)} 방출했어요. 도장과 서가 단계는 그대로예요.`, choices: [{ label: '새로운 도서 보기', run: () => setWin({ k: 'new' }) }, { label: '계속하기' }] });
  };

  const skip = async (k: string) => {
    const r = skipPick(lib, k, today());
    if (!(await commit(r.lib))) return;
    const it = book(r.lib, k.split(':')[0])!;
    if (r.askAgain) {
      setWin(null);
      return setSay({
        text: `${qo(it.title)} ${r.lib.rec.skips[it.id]}번 넘기셨어요. 아직 볼 거예요?\n방출해도 되고, 며칠 미뤄 둬도 돼요. 아무 벌칙도 없어요.`,
        choices: [
          { label: '아직 볼게요', run: () => commit(keepItem(r.lib, it.id)).then((ok) => ok && setToast('알겠어요. 다음에 또 골라 올게요.')) },
          { label: `${CFG.laterDays}일 미루기`, run: () => commit(deferPick(r.lib, k, today()).lib) },
          { label: '방출하기', run: () => setWin({ k: 'release', id: it.id }) },
        ],
      });
    }
    setToast(r.replacement ? '사서가 다른 걸 골라 왔어요. 넘긴 건 내일부터 다시 골라요.' : '지금은 더 고를 게 없어요. 넘긴 건 내일부터 다시 골라요.');
  };

  const defer = async (k: string) => {
    const r = deferPick(lib, k, today());
    if (await commit(r.lib)) setToast(`${dayLabel(r.until)}에 다시 골라 올게요. 그때까지는 추천하지 않아요.`);
  };

  const morePick = async () => {
    const r = pickOneMore(lib, today());
    if (!r.picked) return setToast('지금은 새로운 도서에 고를 게 없어요.');
    if (await commit(r.lib)) setToast('사서가 하나 더 골라 왔어요.');
  };

  const recH: RecHandlers = { open: (id) => setWin({ k: 'book', id }), check, skip, defer };

  const tidy = (l: Library) => refreshDay(l, today()).lib;

  const bookH: BookHandlers = {
    check,
    absorb: doAbsorb,
    release: (id) => setWin({ k: 'release', id }),
    move: async (id, shelfId) => {
      if (!(await commit(tidy(moveItem(lib, id, shelfId))))) return;
      const s = shelf(lib, shelfId);
      setToast(s ? `꽂을 곳을 ${jo(tag(s.name), '으로', '로')} 바꿨어요.` : '서가 미정으로 두었어요.');
    },
    editTasks: async (id, texts) => {
      try {
        if (!(await commit(tidy(editTasks(lib, id, texts))))) return '저장하지 못했어요. 다시 눌러 주세요.';
        setToast('할 일을 고쳤어요.');
        return null;
      } catch (e) {
        if (e instanceof EditError) return e.message;
        throw e;
      }
    },
    setWhen: async (id, i, when) => {
      if (await commit(setWhen(lib, id, i, when))) setToast(when ? `${when}에 할게요. 그때쯤 알려 드릴게요.` : '할 때를 비워 두었어요.');
    },
    reclassify: async (id, hint) => {
      const r = reclassify(lib, id, hint);
      if (!(await commit(tidy(r.lib)))) return;
      const s = shelf(r.lib, r.shelfId);
      setSay({ text: s ? `알겠어요! ${s.name}에 꽂을게요. 할 일을 해내거나 습득하면 서가에 들어가요.` : '아직 어느 서가인지 모르겠어요. 꽂을 곳에서 서가를 직접 골라 주세요.' });
    },
    toWiki: async (id) => {
      const it = book(lib, id);
      const s = it && shelf(lib, it.shelfId);
      if (!it || !s) return;
      if (!(await commit(appendWiki(lib, s.id, id, wikiSection(it, []))))) return;
      setWin(null);
      setSay({
        text: `${s.name} 위키에 ${qo(it.title).replace(/」을$|」를$/, '」')} 요약을 더하고 [[${it.title}]]로 엮어 두었어요.\n위키는 직접 고쳐도 돼요.`,
        choices: [{ label: '위키 보기', kind: 'pri', run: () => setWin({ k: 'shelf', id: s.id, tab: 'wiki' }) }, { label: '계속하기' }],
      });
    },
  };

  const shelfH: ShelfHandlers = {
    openBook: (id) => setWin({ k: 'book', id }),
    saveWiki: async (id, text) => {
      const ok = await commit(setWiki(lib, id, text));
      if (ok) setToast('위키를 저장했어요.');
      return ok;
    },
    rename: async (id, name) => {
      const ok = await commit(renameShelf(lib, id, name));
      if (ok) setToast(`서가 이름을 ${jo(name, '으로', '로')} 바꿨어요.`);
      return ok;
    },
    store: async (id) => {
      const s = shelf(lib, id)!;
      if (!(await commit(setStored(lib, id, true)))) return;
      setWin(null);
      setSay({ text: `${jo(s.name, '을', '를')} 창고에 보관했어요. 지도에는 빈 자리로 남고, 도장과 단계는 그대로예요.\n빈 자리를 누르면 언제든 다시 배치할 수 있어요.` });
    },
  };

  const placeBack = async (id: string) => {
    const s = shelf(lib, id)!;
    if (!(await commit(setStored(lib, id, false)))) return;
    setWin(null);
    setSay({ text: `${jo(s.name, '을', '를')} 다시 배치했어요. 도장 · 단계 · 책 그대로예요.` });
  };

  const onDrop = (e: DragEvent) => {
    e.preventDefault();
    setDrag(false);
    const text = textFromDrop(e.dataTransfer!);
    const c = classifyInput(text);
    if (c.k === 'link') return submit({ k: 'link', link: c.link });
    if (c.k === 'bulk') return submit({ k: 'bulk', text });
    if (c.k === 'notLink') return setCapture({ tab: 'link', text, err: '링크 모양이 아니에요 (https:// 로 시작하는 주소). 메모로 맡길까요?' });
  };

  const onClick = (e: MouseEvent) => {
    const r = cv.current!.getBoundingClientRect();
    const t = hit(lib, ((e.clientX - r.left) / r.width) * W, ((e.clientY - r.top) / r.height) * H);
    if (t === 'new') setWin({ k: 'new' });
    else if (t === 'storage') setWin({ k: 'storage' });
    else if (t?.startsWith('shelf:')) setWin({ k: 'shelf', id: t.slice(6) });
    else if (t === 'folder') setToast('소냐 폴더는 다음 단계에서 열려요.');
  };

  const nNew = newBooks(lib).length;

  return (
    <>
      <header class="hud">
        <h1>{lib.libName}</h1>
        <span class="lv">LV.{lv + 1}</span>
        <span class="cap">STAMP {total}{nextAt ? `/${nextAt}` : ''}</span>
        <nav>
          <button class="btn sm" onClick={() => setWin({ k: 'new' })}>{TEXT.newBooks} ({nNew})</button>
          <button class="btn sm" onClick={() => setToast('소냐 폴더는 다음 단계에서 열려요.')}>{TEXT.folder}</button>
          <button class="btn pri" onClick={() => setCapture({ tab: 'link', text: '' })}>{TEXT.capture}</button>
        </nav>
      </header>
      <section
        class={`map ${drag ? 'drop' : ''}`}
        aria-label="내 도서관 건물 지도. 링크를 끌어 사서에게 놓으면 맡길 수 있습니다"
        onDragOver={(e) => (e.preventDefault(), setDrag(true))}
        onDragLeave={() => setDrag(false)}
        onDrop={onDrop}
      >
        <canvas ref={cv} width={W * SCALE} height={H * SCALE} onClick={onClick} />
        {drag && <div class="drophint">여기에 놓으면 {jo(lib.librarianName, '이', '가')} 받아요</div>}
      </section>
      {say && <Dialog name={`사서 ${lib.librarianName}`} say={say} onClose={() => setSay(null)} />}
      <section class="panel">
        <h2>오늘 추천</h2>
        {lib.rec.picks.length > 0 ? (
          <div class="recs">
            {lib.rec.picks.map((k) => (
              <RecCard key={k} lib={lib} k={k} h={recH} />
            ))}
          </div>
        ) : nNew > 0 ? (
          <div class="state">
            <b>오늘 고른 건 다 봤어요</b>
            <p>새로운 도서에 {nNew}권이 더 있어요. {freshPicks(lib, today()).length ? '더 하고 싶으면 하나 더 골라 올게요.' : '오늘은 더 고를 게 없어서 내일 다시 골라 올게요. 새로운 도서에서 직접 골라도 돼요.'}</p>
            <button class="btn pri" onClick={morePick}>하나 더 골라 줘요</button> <button class="btn" onClick={() => setWin({ k: 'new' })}>새로운 도서 보기</button>
          </div>
        ) : (
          <div class="state">
            <b>{lib.items.length ? '새로운 도서가 비었어요' : TEXT.emptyLibraryTitle}</b>
            <p>{lib.items.length ? '맡긴 자료를 모두 해내거나 습득했어요. 새 링크를 맡기면 사서가 다시 골라 올게요.' : TEXT.emptyLibraryBody}</p>
            <button class="btn pri" onClick={() => setCapture({ tab: 'link', text: '' })}>{TEXT.capture}</button>
          </div>
        )}
      </section>
      {capture && <CaptureWindow lib={lib} initial={capture} onSubmit={submit} onClose={() => setCapture(null)} />}
      {win?.k === 'new' && <NewBooks lib={lib} today={today()} h={recH} onCapture={() => (setWin(null), setCapture({ tab: 'link', text: '' }))} onClose={() => setWin(null)} />}
      {win?.k === 'book' && <BookWindow key={win.id} lib={lib} id={win.id} h={bookH} onClose={() => setWin(null)} />}
      {win?.k === 'shelf' && <ShelfWindow key={win.id + (win.tab ?? '')} lib={lib} id={win.id} today={today()} tab0={win.tab} h={shelfH} onClose={() => setWin(null)} />}
      {win?.k === 'storage' && <StorageWindow lib={lib} onPlace={placeBack} onClose={() => setWin(null)} />}
      {win?.k === 'release' && <ConfirmRelease title={book(lib, win.id)?.title ?? ''} onYes={() => doRelease(win.id)} onClose={() => setWin(null)} />}
      {win?.k === 'levelup' && <LevelUp shelfName={win.shelfName} from={win.from} to={win.to} onClose={() => setWin(win.back)} />}
      {toast && <div class="toast" role="status">{toast}</div>}
    </>
  );
}
