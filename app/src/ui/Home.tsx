import { useEffect, useRef, useState } from 'preact/hooks';
import { CFG, TEXT } from '../config';
import { libLevel } from '../domain/growth';
import { book, newBooks } from '../domain/library';
import type { Item, Library } from '../domain/schema';
import { textFromDrop } from '../adapters/drop-capture';
import type { AIProvider } from '../ports/ai';
import { classifyInput, handOffBulk, handOffLink, handOffMemo, place, type AiNote, type Ctx, type Outcome } from '../services/handoff';
import { CaptureWindow, type CaptureSubmit } from './CaptureWindow';
import { Dialog, type Say } from './Dialog';
import { newId, today } from './env';
import { draw, H, hit, W } from './map';
import { branchName, jo, qo, shelfTag } from './text';

const SCALE = 3;

export function Home({ lib, ai, commit }: { lib: Library; ai: AIProvider; commit: (l: Library) => Promise<boolean> }) {
  const cv = useRef<HTMLCanvasElement>(null);
  const [say, setSay] = useState<Say | null>({ text: `어서 오세요, ${jo(lib.libName, '이에요', '예요')}.\n크롬 주소창의 링크를 끌어서 지도 위 저에게 놓아 주세요.` });
  const [capture, setCapture] = useState<null | { tab: 'link' | 'memo'; text: string; err?: string }>(null);
  const [busy, setBusy] = useState(false);
  const [drag, setDrag] = useState(false);
  const [toast, setToast] = useState('');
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
    n === 'failed' ? '\n(AI 도움에 연결하지 못해 제목과 주소로 정했어요)' : n === 'off' && it.type === 'link' && it.branch === 'know' ? '\n(AI 도움이 꺼져 있어 요약은 비워 뒀어요)' : '';

  const report = (next: Library, it: Item, n: AiNote) => {
    if (it.unreadable) return setSay({ text: `어느 서가인지 모르겠어요. 서가 미정으로 새로운 도서에 둘게요.\n한 줄만 적어 주시면 다시 분류할게요.${aiLine(n, it)}` });
    const head = `읽어 봤어요! ① 서가: ${shelfTag(next, it)} ② 갈래: ${branchName(it)}${it.branch === 'todo' ? ` ③ 할 일 ${it.tasks.length}개로 나눴어요` : ''}`;
    const inRec = next.rec.picks.some((k) => k.split(':')[0] === it.id);
    const tail = `새로운 도서에 ${qo(it.title)} 꽂았어요.${inRec ? (it.branch === 'todo' ? ' 첫 할 일은 오늘 추천에도 올려 뒀어요.' : ' 오늘 추천에도 올려 뒀어요.') : ''}`;
    setSay({
      text: `${head}\n${tail}${it.shelfId ? '' : '\n꽂을 서가를 못 정해 서가 미정으로 두었어요.'}${aiLine(n, it)}`,
      choices: [{ label: '펼쳐 보기', kind: 'pri', run: () => setToast('자료 펼치기는 다음 단계에서 열려요.') }, { label: '계속하기' }],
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
    if (t) setToast(t === 'new' ? '새로운 도서 창은 다음 단계에서 열려요.' : t === 'folder' ? '소냐 폴더는 다음 단계에서 열려요.' : '서가 창은 다음 단계에서 열려요.');
  };

  const picks = lib.rec.picks.map((k) => ({ k, it: book(lib, k.split(':')[0]), i: k.includes(':') ? +k.split(':')[1] : -1 })).filter((x) => x.it);

  return (
    <>
      <header class="hud">
        <h1>{lib.libName}</h1>
        <span class="lv">LV.{lv + 1}</span>
        <span class="cap">STAMP {total}{nextAt ? `/${nextAt}` : ''}</span>
        <nav>
          <button class="btn sm" onClick={() => setToast('새로운 도서 창은 다음 단계에서 열려요.')}>{TEXT.newBooks} ({newBooks(lib).length})</button>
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
        {picks.length === 0 ? (
          <div class="state">
            <b>{lib.items.length ? '새로운 도서가 비었어요' : TEXT.emptyLibraryTitle}</b>
            <p>{lib.items.length ? '맡긴 자료를 모두 해내거나 습득했어요. 새 링크를 맡기면 사서가 다시 골라 올게요.' : TEXT.emptyLibraryBody}</p>
            <button class="btn pri" onClick={() => setCapture({ tab: 'link', text: '' })}>{TEXT.capture}</button>
          </div>
        ) : (
          <div class="recs">
            {picks.map(({ k, it, i }) => (
              <div class="q" key={k}>
                <div class="m">
                  <span class={`badge ${it!.branch}`}>{branchName(it!)}</span>
                  <span class={`tag ${it!.shelfId ? '' : 'none'}`}>{shelfTag(lib, it!)}</span>
                  {i >= 0 && <span>「{it!.title}」의 할 일</span>}
                </div>
                <h4>{i >= 0 ? it!.tasks[i].t : it!.title}</h4>
              </div>
            ))}
          </div>
        )}
      </section>
      {capture && <CaptureWindow lib={lib} initial={capture} onSubmit={submit} onClose={() => setCapture(null)} />}
      {toast && <div class="toast" role="status">{toast}</div>}
    </>
  );
}
