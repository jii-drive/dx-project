import { SummaryText } from '../domain/SummaryText';
import { useEffect, useRef, useState } from 'preact/hooks';
import { MenuBarApp, type GivenAnswer } from '../adapters/MenuBarApp';
import { DroppedTextReader } from '../adapters/DroppedTextReader';
import { SCREEN_TEXT } from '../config';
import { DailyRecommender } from '../domain/DailyRecommender';
import type { GrowthResult } from '../domain/GrowthKeeper';
import { LibraryLookup } from '../domain/LibraryLookup';
import type { Item, Library } from '../domain/model';
import type { SyncStatus } from '../services/LibrarySync';
import type { AiNote, HandOffOutcome } from '../services/HandOffService';
import { OutdatedNotice, SignInWithConsent, useSyncStatus } from './AccountWindow';
import { AiHelpSection } from './AiHelpSection';
import { BrowserTools } from './BrowserTools';
import type { Say } from './Dialog';
import { KoreanText } from './KoreanText';
import { useSonia } from './SoniaContext';
import { SoniaPortrait } from './SoniaPortrait';
import { useLibrary, type SaveLibrary } from './useLibrary';

const { withParticle, quotedWithObjectParticle: quoted, shelfTagOf, branchNameOf } = KoreanText;

/** 사서의 한마디가 저절로 인사말로 돌아가기까지 (고를 것이 있으면 돌아가지 않음) */
const SAYING_STAYS_MS = 8000;
/** 메뉴바에서 받은 링크를 꽂기 전에 서버의 새 내용을 기다리는 시간. 넘으면 이 맥의 것으로 진행하고 나중에 합침 */
const WAIT_FOR_LATEST_MS = 3000;

const wait = (milliseconds: number) => new Promise<void>((done) => setTimeout(done, milliseconds));

/** 이 화면을 감싼 메뉴바 앱. 브라우저에서 열었으면 null */
const menuBarApp = MenuBarApp.find();

/**
 * 작은 창 /mini (12/24): 사서에게 맡기는 칸 하나와 오늘의 추천 한 줄.
 * PC 메뉴바 앱(menubar-trial/)이 이 화면을 그대로 감쌉니다. 그래서 "맡기는 곳"만 하고,
 * 읽고 정하는 일(습득 · 방출 · 꽂을 곳)과 LEVEL UP은 큰 창(도서관)에 둡니다 (12/24 기획자 결정).
 * 같은 저장소를 쓰므로 여기서 한 일은 열려 있는 큰 창에도 바로 보입니다 (LibraryKeeper).
 */
export function Mini() {
  const { opening, saveLibrary, lastSaveFailed } = useLibrary();
  const { sync } = useSonia();
  const syncStatus = useSyncStatus();
  // 메뉴바 앱은 웹과 저장 공간이 달라, 로그인해야 맡긴 책이 도서관에 보임 → 로그인부터 (12/24)
  if (menuBarApp && opening.stage !== 'opening' && opening.stage !== 'failed' && sync.canSignIn) {
    if (!sync.hasCheckedAccount) return <div class="mini"><p class="cap">도서관을 여는 중이에요…</p></div>;
    if (syncStatus.kind === 'signedOut' || syncStatus.kind === 'differentAccountLinked') return <MenuBarSignIn otherAccount={syncStatus.kind === 'differentAccountLinked' ? syncStatus.account.email ?? '이 계정' : null} />;
    if (opening.stage === 'firstVisit' && syncStatus.kind !== 'upToDate')
      return <div class="mini"><p class="cap">{syncStatus.kind === 'waitingToRetry' ? '서버에 닿지 않아요. 잠시 뒤 다시 해 볼게요.' : '도서관을 가져오는 중이에요…'}</p></div>;
  }
  if (opening.stage === 'opening') return <div class="mini"><p class="cap">도서관을 여는 중이에요…</p></div>;
  if (opening.stage === 'failed')
    return (
      <div class="mini">
        <div class="state">
          <b>도서관을 불러오지 못했어요</b>
          <p>{opening.message} 지금 저장된 내용은 지우지 않았어요.</p>
          <button class="btn pri" onClick={() => location.reload()}>다시 시도</button>
        </div>
      </div>
    );
  if (opening.stage === 'firstVisit')
    return (
      <div class="mini">
        <div class="state">
          <b>아직 도서관이 없어요</b>
          <p>큰 창에서 도서관을 먼저 열어 주세요. 다 열면 이 창에도 바로 나타나요.</p>
          <button class="btn pri" onClick={() => BrowserTools.openLibraryWindow()}>도서관 열러 가기</button>
        </div>
      </div>
    );
  return <MiniDesk library={opening.library} saveLibrary={saveLibrary} lastSaveFailed={lastSaveFailed} />;
}

/** 메뉴바 앱의 첫 화면: 웹과 같은 동의를 받고 로그인. 다른 계정으로 로그인했으면 그 계정의 도서관을 열지 물음 */
function MenuBarSignIn({ otherAccount }: { otherAccount: string | null }) {
  const { sync } = useSonia();
  const [working, setWorking] = useState(false);
  const [problem, setProblem] = useState('');
  const run = async (work: () => Promise<void>) => {
    setWorking(true);
    setProblem('');
    try {
      await work();
    } catch (error) {
      setProblem(error instanceof Error ? error.message : String(error));
    } finally {
      setWorking(false);
    }
  };
  return (
    <div class="mini">
      <main class="minicard">
        <div class="minisay">
          <SoniaPortrait />
          <div class="bubble">
            <p>{otherAccount ? `지금 로그인한 계정은 ${otherAccount}이에요. 이 맥에는 다른 계정의 도서관이 있어요.` : '로그인하면 여기서 맡긴 책이 도서관에도 꽂혀요.'}</p>
          </div>
        </div>
        {problem && <div class="err">{problem}</div>}
        {otherAccount ? (
          <div class="actions">
            <button class="btn" disabled={working} onClick={() => run(() => sync.signOut({ keepLibraryOnThisDevice: true }))}>로그아웃</button>
            <button class="btn pri" disabled={working} onClick={() => run(() => sync.openAccountLibraryInsteadOfThisDevice())}>이 계정의 도서관 열기</button>
          </div>
        ) : (
          <SignInWithConsent buttonLabel={working ? '브라우저에서 로그인해 주세요…' : 'Google로 로그인'} disabled={working} onSignIn={() => run(() => sync.signInWithGoogle())} />
        )}
      </main>
    </div>
  );
}

function MiniDesk({ library, saveLibrary, lastSaveFailed }: { library: Library; saveLibrary: SaveLibrary; lastSaveFailed: boolean }) {
  const { handOff, recommender, growth, editor, shelfRooms, ai, aiKeys, sync } = useSonia();
  /** 메뉴바 앱의 설정(AI 도움 · 로그아웃)을 보는 중. 브라우저의 작은 창은 큰 창과 키 · 로그인을 함께 써서 필요 없음 */
  const [settingsOpen, setSettingsOpen] = useState(false);
  const syncStatus = useSyncStatus();
  // 사서가 읽는 동안 도서관이 바뀔 수 있어, 일을 시작할 때마다 최신 도서관을 봄
  const latest = useRef(library);
  latest.current = library;
  const [draft, setDraft] = useState('');
  const [working, setWorking] = useState(false);
  const workingNow = useRef(false);
  const [dragging, setDragging] = useState(false);
  /** null이면 인사말 */
  const [says, showSaying] = useState<Say | null>(null);
  /** 방금 한 말. 메뉴바 앱이 아이콘 아래 말풍선으로도 보여 주려고 기억함 */
  const lastSaying = useRef<Say | null>(null);
  const setSays = (say: Say | null) => {
    lastSaying.current = say;
    showSaying(say);
  };
  /** 오늘의 추천 가운데 지금 보여 주는 차례. 넘겨 보기만 하는 것이라 저장하지 않음 ("다른 거"와 다름) */
  const [pickTurn, setPickTurn] = useState(0);

  useEffect(() => {
    if (!says || says.choices?.length || working) return;
    const timer = setTimeout(() => setSays(null), SAYING_STAYS_MS);
    return () => clearTimeout(timer);
  }, [says, working]);

  const withFreshRecommendations = (changed: Library) => recommender.refreshForToday(changed).library;
  const draftKind = handOff.understandAnything(draft);
  const picks = library.recommendations.picks;
  const itemsInNewBooks = LibraryLookup.itemsWaitingInNewBooks(library).length;

  // ── 맡기기 ────────────────────────────────────────────────

  /** 사서가 읽는 일은 한 번에 하나씩 */
  const letLibrarianWork = async (text: string, job: () => Promise<void>) => {
    if (workingNow.current) return;
    workingNow.current = true;
    setWorking(true);
    setSays({ text });
    try {
      await job();
    } finally {
      workingNow.current = false;
      setWorking(false);
    }
  };

  /** 맡긴 글만 칸에서 비움. 끌어 놓은 링크를 읽는 동안 칸에 적던 다른 글은 남김 */
  const clearDraftOf = (givenText: string) => setDraft((now) => (now === givenText ? '' : now));

  const giveToLibrarian = async (text: string) => {
    const kind = handOff.understandAnything(text);
    if (kind === 'empty') return;
    await letLibrarianWork('읽어 보는 중이에요…', async () => {
      if (kind === 'manyLinks') {
        const result = await handOff.handOffPastedLinks(latest.current, text);
        if (!(await saveLibrary(result.library))) return setSays(null);
        clearDraftOf(text);
        const unsure = result.addedItems.filter((item) => item.branchCheck === 'ask').length;
        const already = result.alreadyHandedOffCount;
        return setSays({
          text: `링크 ${result.addedItems.length}개를 새로운 도서에 꽂았어요.${already ? ` 이미 맡긴 ${already}개는 건너뛰었어요.` : ''}${unsure ? `\n할 일인지 지식인지 헷갈리는 ${unsure}권은 도서관에서 골라 주세요.` : ''}`,
        });
      }
      const outcome = kind === 'oneLink' ? await handOff.handOffLink(latest.current, text.trim()) : await handOff.handOffMemo(latest.current, text);
      await finishHandOff(outcome, text);
    });
  };

  const finishHandOff = async (outcome: HandOffOutcome, givenText: string) => {
    if (outcome.kind === 'alreadyHandedOff') {
      clearDraftOf(givenText);
      return setSays({ text: `이미 맡겨 주신 자료예요. 「${outcome.existingItem.title}」` });
    }
    // 창고에 있는 서가의 책: 작은 창에서는 묻지 않고 새로운 도서에 둠. 다시 배치할지는 습득하거나 해낼 때, 또는 도서관에서
    const placed = outcome.kind === 'placed' ? outcome : handOff.placeInNewBooks(latest.current, outcome.analysis, outcome.aiNote, false);
    if (!(await saveLibrary(placed.library))) return setSays(null);
    clearDraftOf(givenText);
    sayWhatWasRead(placed.library, placed.item, outcome.aiNote);
  };

  const sayWhatWasRead = (updated: Library, item: Item, aiNote: AiNote) => {
    const aiLine = aiNote === 'failed' ? '\n(AI 도움에 연결하지 못해 낱말과 주소로 정했어요)' : '';
    if (item.branchCheck === 'ask')
      return setSays({
        text: `${quoted(item.title)} 새로운 도서에 꽂았어요.\n그런데 해 볼 일일까요, 알아 둘 지식일까요?`,
        choices: [
          { label: '할 일로 구분해 줘', run: () => chooseBranch(item.id, 'todo') },
          { label: '지식으로 정리해 줘', run: () => chooseBranch(item.id, 'know') },
          { label: '나중에 정할게요' },
        ],
      });
    setSays({
      text: `잘 받았어요. ${quoted(item.title)} 새로운 도서에 꽂았어요.\n${shelfTagOf(updated, item)} · ${branchNameOf(item)}${item.branch === 'todo' ? ` ${item.tasks.length}개` : ''}${aiLine}`,
    });
  };

  const chooseBranch = (itemId: string, branch: 'todo' | 'know') =>
    void letLibrarianWork(branch === 'todo' ? '할 일로 나누는 중이에요…' : '정리하는 중이에요…', async () => {
      const result = await handOff.chooseBranch(latest.current, itemId, branch);
      if (!result) return setSays({ text: '이미 해낸 할 일이 있거나 서가에 꽂힌 자료라 갈래를 바꾸지 않았어요.' });
      if (!(await saveLibrary(result.library))) return setSays(null);
      setSays({
        text: `${branch === 'todo' ? `할 일 ${result.item.tasks.length}개로 나눴어요.` : `핵심 ${SummaryText.plain(result.item.summary).length}줄로 정리했어요.`}${result.aiFailed ? '\n(AI 도움 없이 갈래만 바꿨어요)' : ''}`,
      });
    });

  /** 메뉴바 아이콘에 놓은 링크. 창이 닫혀 있어도 받고, 사서의 답을 앱에 돌려줌 */
  const giveFromMenuBar = async (text: string): Promise<GivenAnswer> => {
    while (workingNow.current) await wait(200); // 앞의 것을 읽는 중이면 차례를 기다림
    // 창이 닫혀 있는 동안은 서버를 보지 않으므로, 웹에서 이미 맡긴 링크인지 알려면 먼저 맞춰야 함
    await Promise.race([sync.syncNow(), wait(WAIT_FOR_LATEST_MS)]);
    await wait(50); // 받아 온 도서관이 화면에 반영될 틈
    await giveToLibrarian(text);
    const answer = lastSaying.current;
    if (!answer) {
      // 저장 실패: 링크를 잃지 않게 칸에 적어 두고 창을 열어 보여 줌
      setDraft((now) => (now ? `${now}\n${text}` : text));
      return { text: '저장하지 못했어요. 다시 맡겨 주세요.', needsAttention: true };
    }
    return { text: answer.text, needsAttention: !!answer.choices?.length };
  };
  const giveFromMenuBarRef = useRef(giveFromMenuBar);
  giveFromMenuBarRef.current = giveFromMenuBar;
  useEffect(() => menuBarApp?.receiveLinks((text) => giveFromMenuBarRef.current(text)), []);

  /** 메뉴바 앱에서 로그아웃: 이 맥의 사본과 AI 키를 지움. 아직 서버에 못 올린 것이 있으면 잃게 되므로 막음 */
  const [signOutProblem, setSignOutProblem] = useState('');
  const signOutOfMenuBar = async () => {
    if (!(await sync.uploadEverythingBeforeSignOut())) return setSignOutProblem('아직 서버에 올리지 못한 책이 있어요. 인터넷이 이어지면 다시 눌러 주세요.');
    aiKeys.forget();
    await sync.signOut();
    location.reload();
  };

  // ── 추천받은 할 일 해내기 ───────────────────────────

  /** 꽂을 서가가 창고에 있으면 먼저 다시 배치할지 물음 (큰 창과 같은 규칙) */
  const askIfShelfIsStored = (itemId: string, continueWith: (base: Library) => void) => {
    const current = latest.current;
    const shelf = LibraryLookup.findShelf(current, LibraryLookup.findItem(current, itemId)?.shelfId ?? null);
    if (!shelf?.stored) return continueWith(current);
    if (!shelfRooms.hasEmptyRoom(current)) return setSays({ text: `${withParticle(shelf.name, '은', '는')} 창고에 있는데 지금은 빈 방이 없어요. 도서관에서 방을 비우면 꽂을 수 있어요.` });
    setSays({
      text: `${withParticle(shelf.name, '은', '는')} 창고에 있어요. 다시 배치하고 꽂을까요?`,
      choices: [{ label: '다시 배치하기', kind: 'pri', run: () => continueWith(shelfRooms.bringShelfBack(latest.current, shelf.id, editor)) }, { label: '그만두기' }],
    });
  };

  const saveGrowth = async (result: GrowthResult, item: Item) => {
    if (!(await saveLibrary(withFreshRecommendations(result.library)))) return;
    const shelf = LibraryLookup.findShelf(result.library, item.shelfId);
    const stamps = result.newStamps.length ? ` 도장 ${result.newStamps.length}개를 찍었어요.` : ' 꽂을 서가가 정해지면 그때 도장을 찍어 드릴게요.';
    const what = result.wasShelved && shelf ? `${quoted(item.title)} ${shelf.name}에 꽂았어요.` : '해냈어요!';
    // LV이 올라도 여기서는 말하지 않음: 큰 창이나 매주 도서관 소식에서 볼 수 있어서 (12/24 기획자 결정)
    setSays({ text: what + stamps });
  };

  const completeTask = (itemId: string, taskIndex: number) =>
    askIfShelfIsStored(itemId, (base) => void saveGrowth(growth.completeTask(base, itemId, taskIndex), LibraryLookup.findItem(base, itemId)!));

  const pickOneMore = async () => {
    const result = recommender.pickOneMore(latest.current);
    if (!result.picked) return setSays({ text: '지금은 새로운 도서에 더 고를 게 없어요.' });
    await saveLibrary(result.library);
  };

  // ── 화면 ──────────────────────────────────────────────────

  // 창 어디에 놓아도 받음. 칸에 글이 끼워 넣어지지 않게 창 전체에서 막음
  const giveRef = useRef(giveToLibrarian);
  giveRef.current = giveToLibrarian;
  useEffect(() => {
    const over = (event: DragEvent) => (event.preventDefault(), setDragging(true));
    const leave = (event: DragEvent) => event.relatedTarget === null && setDragging(false);
    const drop = (event: DragEvent) => {
      event.preventDefault();
      setDragging(false);
      const text = event.dataTransfer ? DroppedTextReader.readText(event.dataTransfer) : '';
      if (!text) return;
      // 앞의 것을 읽는 중이면 잃지 않도록 칸에 적어 둠
      if (workingNow.current) setDraft((now) => (now ? `${now}\n${text}` : text));
      else void giveRef.current(text);
    };
    addEventListener('dragover', over);
    addEventListener('dragleave', leave);
    addEventListener('drop', drop);
    return () => {
      removeEventListener('dragover', over);
      removeEventListener('dragleave', leave);
      removeEventListener('drop', drop);
    };
  }, []);

  const pick = picks.length ? picks[pickTurn % picks.length] : undefined;
  const hint =
    draftKind === 'oneLink' ? '링크로 맡겨요.'
    : draftKind === 'manyLinks' ? '여러 링크를 한꺼번에 맡겨요.'
    : draftKind === 'memo' ? (ai.isEnabled ? '메모로 맡겨요. 사서가 메모(앞 2,000자)를 AI로 읽고 갈래와 서가를 정해요.' : '메모로 맡겨요. 줄마다 할 일 하나가 돼요.')
    : '링크는 창 아무 데나 놓아도 돼요.';

  // 링크를 받는 일(receiveLinks)은 이 부품이 맡고 있어, 설정을 보는 동안에도 부품은 그대로 두고 그림만 바꿈
  if (settingsOpen)
    return (
      <div class="mini">
      <OutdatedNotice />
        <main class="minicard miniset">
          <div class="head">
            <b>설정</b>
            <button class="btn sm" onClick={() => setSettingsOpen(false)}>닫기 ✕</button>
          </div>
          <div>
            <AiHelpSection keptIn="이 맥의 메뉴바 앱" onChange={() => undefined} />
          </div>
          {sync.canSignIn && (
            <div>
              <div class="sec">계정</div>
              <p class="cap">로그아웃하면 이 맥의 메뉴바 앱에 둔 도서관 사본과 AI 키를 지워요. 서버의 도서관은 그대로예요.</p>
              {signOutProblem && <p class="ferr">! {signOutProblem}</p>}
              <div class="actions"><button class="btn" onClick={signOutOfMenuBar}>로그아웃</button></div>
            </div>
          )}
        </main>
      </div>
    );

  return (
    <div class="mini">
      <OutdatedNotice />
      <main class="minicard">
        <div class="minisay" role="status" aria-live="polite">
          <SoniaPortrait />
          <div class="bubble">
            <p>{says?.text ?? '정리할 게 있다면 언제든 맡겨 주세요!'}</p>
            {says?.choices?.map((choice) => (
              <button key={choice.label} class={`btn sm ${choice.kind ?? ''}`} onClick={() => (setSays(null), choice.run?.())}>▶ {choice.label}</button>
            ))}
          </div>
        </div>
        {lastSaveFailed && <div class="err">저장하지 못했어요. 아직 아무것도 바뀌지 않았어요. 다시 눌러 주세요.</div>}

        <div class="field">
          <textarea
            aria-label="맡길 링크나 메모"
            rows={3}
            value={draft}
            placeholder="링크나 메모를 적어 주세요"
            onInput={(event) => setDraft(event.currentTarget.value)}
            onKeyDown={(event) => {
              if (event.key === 'Enter' && (event.metaKey || event.ctrlKey)) void giveToLibrarian(draft);
            }}
          />
          <div class="minigive">
            <small>{hint}</small>
            <button class="btn pri" disabled={working || draftKind === 'empty'} onClick={() => giveToLibrarian(draft)}>
              {working ? '읽는 중…' : SCREEN_TEXT.handOffButton}
            </button>
          </div>
        </div>

        <section class="minipick" aria-label={SCREEN_TEXT.todayPicks}>
          <div class="head">
            <span>{SCREEN_TEXT.todayPicks}</span>
            {picks.length > 0 && <span class="n">{(pickTurn % picks.length) + 1}/{picks.length}</span>}
          </div>
          {pick ? (
            <PickLine key={pick} library={library} pick={pick} onCheck={completeTask} onNext={picks.length > 1 ? () => setPickTurn((pickTurn + 1) % picks.length) : undefined} />
          ) : (
            <div class="line">
              <span class="t">{itemsInNewBooks ? '오늘 고른 건 다 봤어요' : '새로운 도서가 없어요!'}</span>
              {itemsInNewBooks > 0 && <button class="btn sm" onClick={pickOneMore}>하나 더</button>}
            </div>
          )}
        </section>
      </main>

      <footer class="minifoot">
        <span>{syncLine(syncStatus.kind)}</span>
        {menuBarApp && <button class="btn sm" onClick={() => setSettingsOpen(true)}>설정</button>}
        <button class="btn sm" onClick={() => BrowserTools.openLibraryWindow()}>도서관 열기</button>
      </footer>
      {dragging && <div class="minidrop"><b>▼</b>여기에 놓아 주세요</div>}
    </div>
  );
}

/**
 * 오늘의 추천 한 줄. 할 일은 여기서 바로 체크하고, 지식은 요약을 읽고 정해야 해서 큰 창에서 펼칩니다.
 * 제목을 누르면 할 일도 큰 창에서 펼쳐짐.
 */
function PickLine({ library, pick, onCheck, onNext }: { library: Library; pick: string; onCheck: (itemId: string, taskIndex: number) => void; onNext?: () => void }) {
  const item = LibraryLookup.findItem(library, DailyRecommender.itemIdOf(pick));
  if (!item) return null;
  const taskIndex = DailyRecommender.taskIndexOf(pick);
  const title = taskIndex >= 0 ? item.tasks[taskIndex].text : item.title;
  return (
    <div class="line">
      {taskIndex >= 0 ? (
        // 창고의 서가라 먼저 물을 때는 아직 해낸 것이 아니므로, 체크 표시는 저장된 값만 따름
        <button class="tick" role="checkbox" aria-checked={false} aria-label={`${title} 해냈어요`} title="해냈어요" onClick={() => onCheck(item.id, taskIndex)} />
      ) : (
        <span class="badge know">{SCREEN_TEXT.branchNames.know}</span>
      )}
      <button class="t" title={`${title} — 도서관에서 펼치기`} onClick={() => BrowserTools.openLibraryWindow(item.id)}>{title}</button>
      {onNext && <button class="btn sm" aria-label="다음 추천 보기" onClick={onNext}>다음</button>}
    </div>
  );
}

/** 맡긴 것이 지금 어디에 저장되는지 한 줄로 */
function syncLine(kind: SyncStatus['kind']): string {
  if (kind === 'upToDate') return '서버에도 저장했어요.';
  if (kind === 'syncing') return '서버와 맞추는 중이에요…';
  if (kind === 'waitingToRetry') return '서버와는 잠시 뒤 다시 맞춰요.';
  if (kind === 'firstSignInChoiceNeeded' || kind === 'differentAccountLinked') return '계정과 어떻게 이을지 도서관에서 골라 주세요.';
  return '이 브라우저에만 저장돼요.';
}
