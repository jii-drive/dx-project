import { useEffect, useMemo, useRef, useState } from 'preact/hooks';
import { DroppedTextReader } from '../adapters/DroppedTextReader';
import { SCREEN_TEXT } from '../config';
import { BackupImportError } from '../domain/BackupService';
import { DailyRecommender } from '../domain/DailyRecommender';
import { DateMath } from '../domain/DateMath';
import type { GrowthResult } from '../domain/GrowthKeeper';
import { EditRefusedError } from '../domain/LibraryEditor';
import { LibraryLookup } from '../domain/LibraryLookup';
import { WhenToDo } from '../domain/WhenToDo';
import type { Item, Library, Shelf } from '../domain/model';
import type { AiNote, HandOffOutcome } from '../services/HandOffService';
import { AccountButton, AccountWindow, useSyncStatus } from './AccountWindow';
import { LibrarySidebar, type SidebarHandlers } from './LibrarySidebar';
import { StampCard } from './StampCard';
import { SaveOfferMemory } from '../adapters/SaveOfferMemory';
import { StartOverWindow } from './StartOverWindow';
import { AskLibrarianWindow, SettingsWindow, type SettingsHandlers } from './SettingsWindow';
import { BookWindow, ConfirmRelease, type BookHandlers } from './BookWindow';
import { BrowserTools } from './BrowserTools';
import { CaptureWindow, type CaptureSubmit } from './CaptureWindow';
import { Dialog, type Say } from './Dialog';
import { ConfirmImport, FolderWindow, type FolderHandlers } from './FolderWindow';
import { KoreanText } from './KoreanText';
import type { ShelfLevelUp } from '../domain/GrowthKeeper';
import { LevelUp, type AddedPropView } from './LevelUp';
import { NewsWindow, type NewsHandlers } from './NewsWindow';
import { SummaryText } from '../domain/SummaryText';
import type { LibraryNewsReport } from '../domain/LibraryNews';
import { LibrarianWalker, type LibrarianPose } from './LibrarianWalker';
import { LibraryMap, type WalkTarget } from './LibraryMap';
import { MapLayout } from './MapLayout';
import { SoniaPortrait } from './SoniaPortrait';
import { NewBooks } from './NewBooks';
import { NewShelfWindow } from './NewShelfWindow';
import type { ShelfSuggestion, SuggestionAnswer } from '../domain/ShelfSuggester';
import { SHELF_THEMES } from './ShelfThemes';
import { RecCard, type RecHandlers } from './RecCard';
import { ShelfWindow, StorageWindow, type ShelfHandlers, type ShelfTab } from './ShelfWindow';
import { useSonia } from './SoniaContext';
import type { SaveLibrary } from './useLibrary';

/** 지도 픽셀을 몇 배로 키워 그릴지 (픽셀 그림이 흐려지지 않게 정수배) */

/** 지도 위에 떠 있는 창 하나 (한 번에 하나만) */
type OpenWindow =
  | { kind: 'newBooks' }
  | { kind: 'book'; itemId: string }
  | { kind: 'confirmRelease'; itemId: string }
  | { kind: 'news' }
  | { kind: 'levelUp'; shelfName: string; change: ShelfLevelUp; addedProps: AddedPropView[]; stampsToNextProp: number; returnTo: OpenWindow | null }
  | { kind: 'shelf'; shelfId: string; tab?: ShelfTab; focusItemId?: string }
  | { kind: 'storage'; fromEmptyRoom?: boolean }
  | { kind: 'newShelf'; suggestion: Extract<ShelfSuggestion, { kind: 'newShelf' }> }
  | { kind: 'folder' }
  | { kind: 'confirmImport'; importedLibrary: Library }
  | { kind: 'account' }
  | { kind: 'settings' }
  | { kind: 'startOver' }
  | { kind: 'askLibrarian' };

type CaptureDraft = { tab: 'link' | 'memo'; text: string; err?: string };

const { withParticle, quotedWithObjectParticle: quoted, shelfTagOf, shelfTagFromName, branchNameOf } = KoreanText;

/**
 * 첫 화면: 머리띠(HUD) · 도서관 지도 · 사서 대화창 · 오늘 추천, 그리고 그 위에 뜨는 창들.
 *
 * 이 화면은 도메인 규칙을 직접 계산하지 않습니다.
 * 사서의 서비스(useSonia)에 "이렇게 바꿔 주세요"를 부탁해 새 도서관을 받고, saveLibrary로 저장한 뒤
 * 사서의 말(say) · 알림(toast)으로 결과를 알려 줄 뿐입니다.
 */
/** 사서가 소식을 알릴 때 한 줄: 가장 자란 서가, 없으면 도장 수, 그것도 없으면 담담하게 */
function newsHeadline(report: LibraryNewsReport): string {
  const top = report.shelves.find((shelf) => shelf.levelAfter > shelf.levelBefore);
  if (top) return `${top.name}${top.sizeAfter > top.sizeBefore ? '가 넓어지고' : '가'} LV.${top.levelAfter}이 됐어요.`;
  if (report.stamps) return `지난 한 주 도장 ${report.stamps}개를 모았어요.`;
  return '조용한 한 주였어요. 서가는 그대로 기다리고 있어요.';
}

/** 기기에서 "움직임 줄이기"를 켰는지 */
const prefersReducedMotion = () => typeof matchMedia === 'function' && matchMedia('(prefers-reduced-motion: reduce)').matches;

export function Home({ library, saveLibrary }: { library: Library; saveLibrary: SaveLibrary }) {
  const sonia = useSonia();
  const { growth, recommender, editor, handOff, backup, exporter, shelfRooms, settings } = sonia;
  // 지도 세로는 화면의 지도 칸 비율을 따릅니다 (지도 칸은 옆 도서관 현황 높이에 맞춰짐, 12/23 기획자 요청)
  const mapBox = useRef<HTMLDivElement>(null);
  // 지도 격자: 지도 1칸 = 기기 픽셀 cellPixels개 (정수). 칸 수는 지도 칸 크기에서 정함 (MapLayout.gridFor)
  const [mapGrid, setMapGrid] = useState(() => MapLayout.gridFor(0, 0, window.devicePixelRatio));
  useEffect(() => {
    const box = mapBox.current;
    if (!box) return;
    const measure = () => {
      const next = MapLayout.gridFor(box.clientWidth, box.clientHeight, window.devicePixelRatio);
      setMapGrid((now) => (now.cellPixels === next.cellPixels && now.width === next.width && now.height === next.height ? now : next));
    };
    measure();
    const observer = new ResizeObserver(measure);
    observer.observe(box);
    return () => observer.disconnect();
  }, []);
  // 지도 칸(stage)은 첫 화면에 스크롤 없이 꼭 차게 (12/23 기획자 요청).
  // 위 머리띠(hud) 높이는 버튼이 줄바꿈되면 달라지므로 재서 CSS 변수 --hud-h로 넘깁니다 (styles.css .stage)
  const hudBar = useRef<HTMLElement>(null);
  useEffect(() => {
    const hud = hudBar.current;
    if (!hud) return;
    const measure = () => document.documentElement.style.setProperty('--hud-h', `${hud.offsetHeight}px`);
    measure();
    const observer = new ResizeObserver(measure);
    observer.observe(hud);
    return () => observer.disconnect();
  }, []);
  const libraryMap = useMemo(() => new LibraryMap(growth, shelfRooms, mapGrid.width, mapGrid.height), [growth, shelfRooms, mapGrid]);
  const mapWidth = libraryMap.width(library);
  const mapHeight = libraryMap.height(library);
  const mapCanvas = useRef<HTMLCanvasElement>(null);
  const syncStatus = useSyncStatus();

  // 사서의 말에 붙은 버튼은 나중에 눌리므로, 누를 때의 최신 도서관을 보려고 (그 사이 저장된 도서관)
  const latestLibrary = useRef(library);
  latestLibrary.current = library;

  const [librarianSays, setLibrarianSays] = useState<Say | null>(() =>
    // 소식 요일이 지나 읽지 않은 도서관 소식이 있으면, 첫 인사 대신 사서가 소식을 알림 (12/23, 창은 누르면 열림)
    sonia.news.isNewsWaiting(library)
      ? {
          text: `${withParticle(library.librarianName, '이에요', '예요')}. 이번 주 도서관 소식이 왔어요!\n${newsHeadline(sonia.news.latest(library))}`,
          choices: [{ label: '소식 보기', kind: 'pri', run: () => openNews() }, { label: '나중에' }],
        }
      : {
          // 첫 인사는 사서가 자기 이름으로 합니다 (도서관 이름이 아니라, 12/23 기획자 요청)
          text: `어서 오세요, ${library.libName}의 사서 ${withParticle(library.librarianName, '이에요', '예요')}.\n크롬 주소창의 링크를 끌어서 지도 위 저에게 놓아 주세요.`,
        },
  );
  const [captureDraft, setCaptureDraft] = useState<CaptureDraft | null>(null);
  const [isHandingOff, setIsHandingOff] = useState(false);
  const [isDraggingOverMap, setIsDraggingOverMap] = useState(false);
  const [toast, setToast] = useState('');
  const [openWindow, setOpenWindow] = useState<OpenWindow | null>(null);

  // 작은 창에서 추천 제목을 누르면 그 책을 펼침 (12/24, BrowserTools.openLibraryWindow)
  useEffect(() => {
    const openAskedBook = () => {
      const itemId = BrowserTools.takeBookToOpen();
      if (itemId) setOpenWindow({ kind: 'book', itemId });
    };
    openAskedBook();
    addEventListener('hashchange', openAskedBook);
    return () => removeEventListener('hashchange', openAskedBook);
  }, []);
  // 나중에 끝나는 일(연출)이 "그때 열려 있던 창"을 알려고
  const openWindowNow = useRef(openWindow);
  openWindowNow.current = openWindow;
  // AI 도움이 켜지고 꺼질 때 화면을 다시 그리려고 (키는 도서관 밖, 이 브라우저에만 있으므로)
  const [, setAiVersion] = useState(0);

  const totalStamps = library.stamps.length;
  const libraryLevel = growth.libraryLevelFor(totalStamps);
  const stampsForNextLevel = growth.stampsNeededForNextLibraryLevel(totalStamps);
  // 위쪽 STAMP 막대: 이번 LV을 시작한 도장 수부터 다음 LV까지 얼마나 왔는지 (끝이면 가득)
  const stampsAtThisLevel = settings.stampsForLibraryLevel[libraryLevel] ?? 0;
  const libraryLevelProgress = stampsForNextLevel ? Math.min(100, ((totalStamps - stampsAtThisLevel) / (stampsForNextLevel - stampsAtThisLevel)) * 100) : 100;
  const itemsInNewBooks = LibraryLookup.itemsWaitingInNewBooks(library).length;

  // ── 지도 그리기 · 걷는 사서 ──────────────────────────────────
  // 방 · 가구는 도서관이 바뀔 때만 따로 그려 두고(background), 매 장면에는 그 위에 걷는 사서만 다시 그립니다.
  const walker = useMemo(() => new LibrarianWalker(libraryMap.librarianHome), []);
  useEffect(() => walker.moveDesk(libraryMap.librarianHome), [walker, libraryMap]);
  const mapBackground = useMemo(() => document.createElement('canvas'), []);
  /**
   * LEVEL UP 연출 동안 지도 배경을 "오르기 전" 도서관으로 붙잡아 둠 (12/23).
   * 새 소품이 내려앉거나 방이 넓어지는 순간에 놓아 주어(null), 바뀌는 모습을 사용자가 보게 합니다.
   */
  const [mapHeldAt, setMapHeldAt] = useState<Library | null>(null);
  const libraryOnMap = mapHeldAt ?? library;
  /** 방이 넓어질 때: 옛 지도 그림이 0.6초 동안 서서히 사라짐 */
  const fadingMap = useRef<{ canvas: HTMLCanvasElement; startedAt: number; ms: number } | null>(null);
  useEffect(() => {
    mapBackground.width = mapWidth * mapGrid.cellPixels;
    mapBackground.height = mapHeight * mapGrid.cellPixels;
    const ctx = mapBackground.getContext('2d')!;
    ctx.setTransform(mapGrid.cellPixels, 0, 0, mapGrid.cellPixels, 0, 0);
    ctx.imageSmoothingEnabled = false;
    libraryMap.paint(ctx, libraryOnMap);
  }, [libraryOnMap, libraryMap, mapBackground, mapWidth, mapHeight, mapGrid]);
  useEffect(() => {
    let frame = 0;
    const drawScene = (now: number) => {
      const canvas = mapCanvas.current;
      if (canvas) {
        const ctx = canvas.getContext('2d')!;
        ctx.setTransform(1, 0, 0, 1, 0, 0);
        ctx.drawImage(mapBackground, 0, 0);
        const fading = fadingMap.current;
        if (fading) {
          const t = (now - fading.startedAt) / fading.ms;
          if (t >= 1) fadingMap.current = null;
          else {
            ctx.globalAlpha = 1 - t;
            ctx.drawImage(fading.canvas, 0, 0);
            ctx.globalAlpha = 1;
          }
        }
        ctx.setTransform(mapGrid.cellPixels, 0, 0, mapGrid.cellPixels, 0, 0);
        walker.step();
        walker.paint(ctx, now);
      }
      frame = requestAnimationFrame(drawScene);
    };
    frame = requestAnimationFrame(drawScene);
    return () => cancelAnimationFrame(frame);
  }, [walker, mapBackground, mapGrid]);

  /** 사서를 지도의 한 곳으로 걷게 함 (도착하면 풀리는 약속) */
  const walkTo = (target: WalkTarget, pose: LibrarianPose = {}, onLibrary: Library = latestLibrary.current) =>
    walker.walk(libraryMap.routeFromDesk(onLibrary, target), pose);
  /** 그 방 위로 반짝이. big이면 테두리도 깜빡임 (LEVEL UP · 새 서가) */
  const sparkleAt = (target: WalkTarget, onLibrary: Library, big = false) => {
    const room = libraryMap.roomOf(onLibrary, target);
    if (!room) return;
    walker.sparkle(room, big ? 100 : 45);
    if (big) walker.flashRoom(room);
  };
  /** 잠시 그 자리에서 일하다가(쓰기 등) 책상으로 돌아옴 */
  const pause = (ms: number) => new Promise((resolve) => setTimeout(resolve, ms));
  const comeBackToDeskSoon = () => setTimeout(() => walker.isWalking || void walker.walkHome(), 1800);

  // 링크를 끌고 지도 위에 있을 때: 사서 둘레가 깜빡임
  useEffect(() => {
    walker.highlighted = isDraggingOverMap;
  }, [walker, isDraggingOverMap]);

  // 한동안 한가하면 사서가 불 켜진 서가 하나를 둘러보고 돌아옴 (살아 있는 도서관 느낌, 도장과는 상관없음)
  useEffect(() => {
    const timer = setInterval(() => {
      if (!walker.isHome || performance.now() - walker.lastBusyAt < 15000) return;
      const lit = libraryMap.shelvesOnMap(latestLibrary.current).filter((shelf) => !shelf.stored && growth.isShelfLit(latestLibrary.current, shelf.id));
      if (!lit.length) return;
      const shelf = lit[Math.floor(Math.random() * lit.length)];
      void walkTo({ kind: 'shelf', shelfId: shelf.id }).then(() => setTimeout(() => walker.isWalking || void walker.walkHome(), 2500));
    }, 5000);
    return () => clearInterval(timer);
  }, [walker, libraryMap, growth]);

  const [saveOfferPostponed, setSaveOfferPostponed] = useState(() => SaveOfferMemory.wasPostponed());

  // 알림은 잠시 보였다가 사라짐
  useEffect(() => {
    if (!toast) return;
    const timer = setTimeout(() => setToast(''), 2600);
    return () => clearTimeout(timer);
  }, [toast]);

  // 동기화가 알려 주는 일: 다른 기기에서 처음부터 다시 시작했을 때 · 다른 기기에서 고친 것을 받았을 때
  useEffect(
    () =>
      sonia.sync.onNotice((notice) => {
        if (notice.kind === 'libraryStartedOverElsewhere') setToast('계정의 도서관이 바뀌어서 이 창도 새 도서관을 열었어요.');
        else {
          const parts = [notice.itemsAdded && `새 책 ${notice.itemsAdded}권`, notice.itemsRemoved && `방출된 책 ${notice.itemsRemoved}권`].filter(Boolean).join(' · ');
          setToast(`다른 기기에서 고친 내용을 받아 왔어요 (${parts}).`);
        }
      }),
    [sonia],
  );

  // 이 브라우저가 다른 계정과 이어져 있거나, 처음 로그인에서 두 도서관을 어떻게 할지 정해야 하면 바로 물어봄
  useEffect(() => {
    if (syncStatus.kind === 'differentAccountLinked' || syncStatus.kind === 'firstSignInChoiceNeeded') setOpenWindow({ kind: 'account' });
  }, [syncStatus.kind]);

  /** 오늘 추천을 다시 채운 도서관 (자료가 늘거나 줄었을 때) */
  const withFreshRecommendations = (changed: Library) => recommender.refreshForToday(changed).library;

  // ── 맡기기 ────────────────────────────────────────────────

  const aiNoteLine = (note: AiNote, item: Item) => {
    if (note === 'failed') return item.type === 'memo' ? '\n(AI 도움에 연결하지 못해 메모의 낱말로 정했어요)' : '\n(AI 도움에 연결하지 못해 제목과 주소로 정했어요)';
    // 메모 읽기 (12/23): 사서가 큰 할 일을 단계로 나눴거나 다듬었으면, 원문은 남겨 두었다고 알림
    if (note === null && item.type === 'memo' && item.note) {
      const memoLineCount = item.note.split('\n').filter((line) => line.trim()).length;
      return item.branch === 'todo' && item.tasks.length > memoLineCount
        ? '\n큰 할 일이라 해 볼 수 있는 단계로 나눠 봤어요. 원문은 "내 메모"에 남겨 뒀어요.'
        : '\n원문은 "내 메모"에 남겨 뒀어요.';
    }
    const summaryWasSkipped = note === 'off' && item.type === 'link' && item.branch === 'know' && !item.unreadable;
    return summaryWasSkipped ? '\n(AI 도움이 꺼져 있어 요약은 비워 뒀어요)' : '';
  };

  /**
   * "할 일로 구분해 줘 / 지식으로 정리해 줘" (12/23, 링크 읽기).
   * 사서가 페이지를 다시 읽고 고른 갈래로 정리한 뒤, 무엇을 했는지 말해 줍니다.
   */
  const chooseBranchAndTell = async (itemId: string, branch: 'todo' | 'know') => {
    setOpenWindow(null);
    const readingWhat = LibraryLookup.findItem(latestLibrary.current, itemId)?.type === 'memo' ? '메모를 다시 읽고' : '페이지를 읽고';
    setLibrarianSays({ text: branch === 'todo' ? `${readingWhat} 할 일로 나누는 중이에요…` : `${readingWhat} 정리하는 중이에요…` });
    void walkTo({ kind: 'newBooks' }, { thinking: true });
    const result = await handOff.chooseBranch(latestLibrary.current, itemId, branch);
    if (!result) {
      walker.setPose({});
      comeBackToDeskSoon();
      return setLibrarianSays({ text: '이미 해낸 할 일이 있거나 서가에 꽂힌 자료라 갈래를 바꾸지 않았어요.' });
    }
    if (!(await saveLibrary(result.library))) return walker.setPose({});
    // 새로운 도서 방에서 정리해 적는 모습을 잠깐 보여 줌
    walker.setPose({ writing: true });
    await pause(900);
    walker.setPose({});
    sparkleAt({ kind: 'newBooks' }, result.library);
    comeBackToDeskSoon();
    const { item } = result;
    const aiNote = result.aiFailed ? (sonia.ai.isEnabled ? '\n(AI 도움에 연결하지 못해 갈래만 바꿨어요)' : '\n(AI 도움이 꺼져 있어 갈래만 바꿨어요)') : '';
    const readNote = item.readFrom === 'description' ? '\n(페이지 설명만 보고 정리했어요)' : item.readFrom === 'title' ? '\n(제목만 읽을 수 있었어요)' : item.readFrom === 'link-only' ? '\n(페이지를 열지 못해 주소만 봤어요)' : '';
    const body =
      branch === 'todo'
        ? `${quoted(item.title)} 할 일 ${item.tasks.length}개로 나눴어요.\n${item.tasks.map((task, index) => `${index + 1}. ${task.text}`).join('\n')}`
        : !item.summary.length
          ? `${quoted(item.title)} 지식으로 두었어요.`
          : `${quoted(item.title)} 핵심 ${SummaryText.plain(item.summary).length}줄로 정리해 두었어요. 습득하면 서가 위키에도 들어가요.`;
    setLibrarianSays({
      text: body + readNote + aiNote,
      choices: [{ label: '펼쳐 보기', kind: 'pri', run: () => setOpenWindow({ kind: 'book', itemId: item.id }) }, { label: '계속하기' }],
    });
  };

  /** 사서가 책을 들고 새로운 도서 방으로 가서 꽂은 뒤, 어떻게 읽었는지 말함 */
  const tellWhatLibrarianRead = async (updated: Library, item: Item, note: AiNote, shelfCandidates?: string[]) => {
    await walkTo({ kind: 'newBooks' }, { carrying: true }, updated);
    walker.setPose({});
    sparkleAt({ kind: 'newBooks' }, updated);
    comeBackToDeskSoon();
    sayWhatLibrarianRead(updated, item, note, shelfCandidates);
  };

  /** 맡긴 자료를 사서가 어떻게 읽었는지 알려 줌 (① 서가 ② 갈래 ③ 할 일 수) */
  const sayWhatLibrarianRead = (updated: Library, item: Item, note: AiNote, shelfCandidates: string[] = []) => {
    // 링크 읽기 (12/23): 할 일인지 지식인지 확신이 없으면 한 번만 묻기
    if (item.branchCheck === 'ask')
      return setLibrarianSays({
        text: `읽어 봤어요! ${quoted(item.title)} 새로운 도서에 꽂았어요.\n그런데 해 볼 일일까요, 알아 둘 지식일까요?`,
        choices: [
          // 사서가 어느 쪽도 권하지 않게 두 버튼을 같은 모양으로
          { label: '할 일로 구분해 줘', run: () => chooseBranchAndTell(item.id, 'todo') },
          { label: '지식으로 정리해 줘', run: () => chooseBranchAndTell(item.id, 'know') },
          { label: '나중에 정할게요' },
        ],
      });
    if (item.unreadable)
      return setLibrarianSays({ text: `어느 서가인지 모르겠어요. 서가 미정으로 새로운 도서에 둘게요.\n한 줄만 적어 주시면 다시 분류할게요.${aiNoteLine(note, item)}` });
    // 낱말이 똑같이 맞은 서가가 여럿이면 한 번 묻기 (12/24)
    if (shelfCandidates.length > 1)
      return setLibrarianSays({
        text: `읽어 봤어요! ${quoted(item.title)} 새로운 도서에 꽂았어요.\n그런데 어느 서가 책일까요?${aiNoteLine(note, item)}`,
        choices: [
          ...shelfCandidates.slice(0, 3).map((id) => ({ label: LibraryLookup.findShelf(updated, id)?.name ?? '', run: () => void bookHandlers.move(item.id, id) })),
          { label: '나중에 정할게요' },
        ],
      });
    // 이 책으로 같은 주제가 다 모였으면 바로 새 서가를 제안 (12/24)
    const suggestion = item.shelfId || !sonia.suggester.mayAskToday(updated) ? null : sonia.suggester.suggest(updated);
    if (suggestion?.itemIds.includes(item.id)) return void sayShelfSuggestion(updated, suggestion, `${quoted(item.title)} 새로운 도서에 꽂았어요.\n`);
    const howItWasRead = `읽어 봤어요! ① 서가: ${shelfTagOf(updated, item)} ② 갈래: ${branchNameOf(item)}${item.branch === 'todo' ? ` ③ 할 일 ${item.tasks.length}개로 나눴어요` : ''}`;
    const isRecommendedToday = updated.recommendations.picks.some((key) => DailyRecommender.itemIdOf(key) === item.id);
    const recommendationNote = isRecommendedToday ? (item.branch === 'todo' ? ' 첫 할 일은 오늘의 추천에도 올려 뒀어요.' : ' 오늘의 추천에도 올려 뒀어요.') : '';
    setLibrarianSays({
      text: `${howItWasRead}\n새로운 도서에 ${quoted(item.title)} 꽂았어요.${recommendationNote}${item.shelfId ? '' : '\n꽂을 서가를 못 정해 서가 미정으로 두었어요.'}${aiNoteLine(note, item)}`,
      choices: [{ label: '펼쳐 보기', kind: 'pri', run: () => setOpenWindow({ kind: 'book', itemId: item.id }) }, { label: '계속하기', run: () => void suggestShelfIfReady() }],
    });
  };

  const finishHandOff = async (outcome: HandOffOutcome) => {
    if (outcome.kind === 'alreadyHandedOff')
      return setLibrarianSays({ text: `이미 맡겨 주신 자료예요. 「${outcome.existingItem.title}」`, choices: [{ label: '괜찮아요' }] });
    if (outcome.kind === 'shelfIsInStorage') {
      const shelfName = outcome.storedShelfName;
      const placeAndTell = async (bringShelfBack: boolean) => {
        const placed = handOff.placeInNewBooks(library, outcome.analysis, outcome.aiNote, bringShelfBack);
        if (await saveLibrary(placed.library)) tellWhatLibrarianRead(placed.library, placed.item, outcome.aiNote);
      };
      // 다시 배치하려면 빈 방이 있어야 함 (12/23 V2). 없으면 새로운 도서에만 두고 그렇게 알림
      if (!shelfRooms.hasEmptyRoom(library))
        return setLibrarianSays({
          text: `${shelfName.replace(/\s*서가$/, '')} 책 같아요. ${withParticle(shelfName, '은', '는')} 창고에 있고 지금은 빈 방이 없어서, 새로운 도서에 꽂아 둘게요.`,
          choices: [{ label: '좋아요', kind: 'pri', run: () => placeAndTell(false) }],
        });
      return setLibrarianSays({
        text: `${shelfName.replace(/\s*서가$/, '')} 책 같아요. ${withParticle(shelfName, '은', '는')} 창고에 보관해 두었는데, ${withParticle(shelfName, '을', '를')} 다시 배치할까요?`,
        choices: [
          { label: '다시 배치하기', kind: 'pri', run: () => placeAndTell(true) },
          { label: '아니요, 새로운 도서에만', run: () => placeAndTell(false) },
        ],
      });
    }
    if (await saveLibrary(outcome.library)) tellWhatLibrarianRead(outcome.library, outcome.item, outcome.aiNote, outcome.shelfCandidates);
  };

  /** 맡기기는 한 번에 하나씩 (앞의 책을 꽂는 동안 또 받으면 도서관이 엇갈릴 수 있어서) */
  const handOffOneAtATime = async (job: () => Promise<void>) => {
    if (isHandingOff) return setToast('잠시만요, 앞의 책을 꽂는 중이에요.');
    setIsHandingOff(true);
    setLibrarianSays({ text: '읽어 보는 중이에요…' });
    void walker.walkHome().then(() => walker.setPose({ thinking: true }));
    try {
      await job();
    } finally {
      setIsHandingOff(false);
    }
  };

  const submitCapture = (submitted: CaptureSubmit) => {
    setCaptureDraft(null);
    if (submitted.k === 'link') return handOffOneAtATime(async () => finishHandOff(await handOff.handOffLink(library, submitted.link)));
    if (submitted.k === 'memo')
      return handOffOneAtATime(async () => finishHandOff(await handOff.handOffMemo(library, submitted.text, { branch: submitted.branch, shelfId: submitted.shelfId })));
    return handOffOneAtATime(async () => {
      const result = await handOff.handOffPastedLinks(library, submitted.text);
      if (!(await saveLibrary(result.library))) return;
      await walkTo({ kind: 'newBooks' }, { carrying: true }, result.library);
      walker.setPose({});
      sparkleAt({ kind: 'newBooks' }, result.library, result.addedItems.length > 3);
      comeBackToDeskSoon();
      const count = (matches: (item: Item) => boolean) => result.addedItems.filter(matches).length;
      const skippedNote = [result.alreadyHandedOffCount && `이미 맡긴 링크 ${result.alreadyHandedOffCount}개`, result.notALinkLineCount && `링크가 아닌 줄 ${result.notALinkLineCount}개`]
        .filter(Boolean)
        .join(' · ');
      setLibrarianSays({
        text: `옮기기 끝! 링크 ${result.addedItems.length}개를 새로운 도서에 꽂았어요.\n할 일 ${count((i) => i.branch === 'todo')}권 · 지식 ${count((i) => i.branch === 'know' && !i.unreadable)}권 · 서가 미정 ${count((i) => !i.shelfId)}권${count((i) => i.branchCheck === 'ask') ? `\n할 일인지 지식인지 헷갈리는 ${count((i) => i.branchCheck === 'ask')}권은 "확인 필요"를 붙여 두었어요. 펼쳐 보며 골라 주세요.` : ''}${skippedNote ? `\n(${skippedNote}는 건너뜀)` : ''}`,
        choices: [{ label: '계속하기', run: () => void suggestShelfIfReady() }],
      });
    });
  };

  // ── 해내기 · 습득하기 · 방출하기 ───────────────────────────

  /** 꽂을 곳 서가가 창고에 있으면 먼저 다시 배치할지 묻고, 답하면 continueWith를 이어서 부릅니다 */
  const askToBringShelfBackIfStored = (itemId: string, continueWith: (base: Library) => void, library: Library = latestLibrary.current) => {
    const item = LibraryLookup.findItem(library, itemId);
    const shelf = item && LibraryLookup.findShelf(library, item.shelfId);
    if (!shelf?.stored) return continueWith(library);
    if (!shelfRooms.hasEmptyRoom(library))
      return setLibrarianSays({
        text: `${withParticle(shelf.name, '은', '는')} 창고에 있는데 지금은 빈 방이 없어요. 다른 서가를 창고에 보관하면 ${withParticle(shelf.name, '을', '를')} 다시 배치하고 꽂을 수 있어요.`,
      });
    setLibrarianSays({
      text: `${withParticle(shelf.name, '은', '는')} 창고에 보관해 두었어요. ${withParticle(shelf.name, '을', '를')} 다시 배치하고 꽂을까요?`,
      choices: [
        { label: '다시 배치하기', kind: 'pri', run: () => continueWith(shelfRooms.bringShelfBack(library, shelf.id, editor)) },
        { label: '그만두기' },
      ],
    });
  };

  /** 도장을 찍은 뒤: 저장 → 사서의 말 → 단계가 올랐으면 LEVEL UP 창 */
  const celebrateGrowth = async (result: GrowthResult, item: Item, action: 'completeTask' | 'absorb' | 'shelfChosen') => {
    const updated = withFreshRecommendations(result.library);
    const before = latestLibrary.current;
    const shelf = LibraryLookup.findShelf(updated, item.shelfId);
    const levelUp = result.shelfLevelUp;
    // LEVEL UP 연출(12/23): 연출 줄이기를 켰거나 기기가 움직임 줄이기면 하지 않고 창만 띄움
    const showLevelUpOnMap = Boolean(levelUp && shelf && !updated.calmerEffects && !prefersReducedMotion());
    // 연출 동안에는 보던 창을 잠시 내려 지도가 보이게 하고, LEVEL UP 창을 닫으면 그 창으로 돌아감
    const windowBeforeLevelUp = openWindowNow.current;
    if (showLevelUpOnMap) {
      setMapHeldAt(before);
      setOpenWindow(null);
    }
    if (!(await saveLibrary(updated))) return setMapHeldAt(null);
    // 사서의 몸짓: 서가에 꽂히면 책을 들고 그 서가로, 도장만 찍혔으면 그 서가로 가서 도장, 습득하며 위키에 넣으면 위키에 쓰는 모습
    if (shelf && result.newStamps.length) {
      const target: WalkTarget = { kind: 'shelf', shelfId: shelf.id };
      await walkTo(target, { carrying: result.wasShelved }, showLevelUpOnMap ? before : updated);
      if (result.wroteToWiki) {
        walker.setPose({ writing: true });
        await pause(900);
      }
      walker.setPose({});
      if (showLevelUpOnMap && levelUp) await playLevelUpOnMap(updated, shelf.id, levelUp);
      else sparkleAt(target, updated, Boolean(levelUp));
      comeBackToDeskSoon();
    } else sparkleAt({ kind: 'newBooks' }, updated);
    const tasksLeft = LibraryLookup.findItem(updated, item.id)?.tasks.filter((task) => !task.done).length ?? 0;
    const titleOnly = `「${item.title}」`;
    if (action === 'shelfChosen')
      setLibrarianSays({
        text: `${shelf!.name}에 꽂기로 했어요. 서가가 정해지기 전에 해낸 일에도 도장 ${result.newStamps.length}개를 찍었어요.${result.wasShelved ? `\n할 일을 모두 해내서 ${shelf!.name}에 꽂았어요.` : ''}`,
      });
    else if (action === 'absorb')
      setLibrarianSays({ text: `${shelf!.name}에 ${quoted(item.title)} 꽂았어요. 습득 도장을 찍고, ${KoreanText.folderNameOf(updated)}에 md 파일로 남겼어요.${result.wroteToWiki ? `\n제가 정리한 요약은 ${shelf!.name} 위키에도 넣고 [[${item.title}]]로 엮어 두었어요.` : ''}` });
    else if (!result.newStamps.length) setLibrarianSays({ text: `해냈어요! 꽂을 서가가 정해지면 그때 도장을 찍어 드릴게요.${tasksLeft ? ` 할 일 ${tasksLeft}개가 남았어요.` : ''}` });
    else if (result.wasShelved) setLibrarianSays({ text: `${titleOnly}의 할 일을 모두 해냈어요!\n${shelf!.name}에 꽂고 다 해냄 도장까지 찍었어요.` });
    else setLibrarianSays({ text: `대출 카드에 도장을 찍었어요.\n${titleOnly}에 할 일 ${tasksLeft}개가 남았어요. 모두 해내면 ${shelf!.name}에 꽂을게요.` });
    // LEVEL UP 창을 닫으면 보던 창(자료 펼치기 · 새로운 도서)으로 돌아갑니다
    if (levelUp && shelf) openLevelUpWindow(updated, shelf, levelUp, (current) => (showLevelUpOnMap ? windowBeforeLevelUp : current));
  };

  const openLevelUpWindow = (updated: Library, shelf: Shelf, levelUp: ShelfLevelUp, returnTo: (current: OpenWindow | null) => OpenWindow | null) =>
    setOpenWindow((current) => ({
      kind: 'levelUp',
      shelfName: shelf.name,
      change: levelUp,
      addedProps: libraryMap.addedPropsOf(updated, shelf.id, levelUp.fromLevel, levelUp.toLevel).map(({ prop, rect }) => ({ prop, placed: rect !== null })),
      stampsToNextProp: growth.stampsToNextShelfLevel(growth.stampsOnShelf(updated, shelf.id).length),
      returnTo: ((w) => (w?.kind === 'levelUp' ? w.returnTo : w))(returnTo(current)),
    }));

  /**
   * LEVEL UP을 지도에서 먼저 보여 줌 (12/23, 약 1.5초). 창은 이 연출이 끝난 뒤 뜹니다.
   * 1) 방이 넓어졌으면 옛 지도가 0.6초 동안 사라지며 새 크기로 바뀜
   * 2) 그 방만 밝게 두고 나머지를 어둡게
   * 3) 새 소품이 제자리에 "톡" 내려앉고(평수가 그대로일 때), 사서가 기뻐함
   */
  const playLevelUpOnMap = async (updated: Library, shelfId: string, change: ShelfLevelUp) => {
    const target: WalkTarget = { kind: 'shelf', shelfId };
    try {
      const grew = change.toSize > change.fromSize;
      const added = libraryMap.addedPropsOf(updated, shelfId, change.fromLevel, change.toLevel).filter((a) => a.rect);
      if (grew) {
        const snapshot = document.createElement('canvas');
        snapshot.width = mapBackground.width;
        snapshot.height = mapBackground.height;
        snapshot.getContext('2d')!.drawImage(mapBackground, 0, 0);
        fadingMap.current = { canvas: snapshot, startedAt: performance.now(), ms: 600 };
        setMapHeldAt(null);
        await pause(650);
      }
      const room = libraryMap.roomOf(updated, target);
      if (room) walker.spotlight(room, grew || !added.length ? 1400 : 2000);
      await pause(250);
      if (!grew && added.length) {
        // 어떤 까닭으로 내려앉음이 끝나지 않아도 1.5초 뒤에는 넘어가 LEVEL UP 창이 꼭 뜨게
        await Promise.race([Promise.all(added.map((a) => walker.dropProp(a.prop, a.rect!))), pause(1500)]);
        setMapHeldAt(null);
      } else {
        setMapHeldAt(null);
        for (const a of added) walker.sparkle(a.rect!, 30);
      }
      walker.setPose({ cheering: true });
      sparkleAt(target, updated, true);
      await pause(800);
    } finally {
      setMapHeldAt(null);
      walker.setPose({});
    }
  };

  const completeTask = (itemId: string, taskIndex: number) =>
    askToBringShelfBackIfStored(itemId, (base) => {
      const item = LibraryLookup.findItem(base, itemId)!;
      void celebrateGrowth(growth.completeTask(base, itemId, taskIndex), item, 'completeTask');
    });

  const absorbKnowledge = (itemId: string) =>
    askToBringShelfBackIfStored(itemId, (base) => {
      const item = LibraryLookup.findItem(base, itemId)!;
      setOpenWindow(null);
      void celebrateGrowth(growth.absorbKnowledge(base, itemId), item, 'absorb');
    });

  const releaseItem = async (itemId: string) => {
    const item = LibraryLookup.findItem(library, itemId);
    if (!item) return;
    if (!(await saveLibrary(withFreshRecommendations(editor.releaseItem(library, itemId))))) return;
    setOpenWindow(null);
    // 방출: 사서가 그 책이 있던 곳(새로운 도서 방 · 서가)에 가서 책을 빼 옴 (반짝이 없음)
    const wasShelvedOn = item.where === 'shelf' && !item.storedAt ? LibraryLookup.findShelf(library, item.shelfId) : undefined;
    void walkTo(wasShelvedOn && !wasShelvedOn.stored ? { kind: 'shelf', shelfId: wasShelvedOn.id } : item.where === 'shelf' ? { kind: 'storage' } : { kind: 'newBooks' }).then(comeBackToDeskSoon);
    setLibrarianSays({
      text: `${quoted(item.title)} 방출했어요. 도장과 서가 LV은 그대로예요.`,
      choices: [{ label: '새로운 도서 보기', run: () => setOpenWindow({ kind: 'newBooks' }) }, { label: '계속하기' }],
    });
  };

  // ── 오늘 추천에 답하기 ─────────────────────────────────────

  const skipForToday = async (key: string) => {
    const result = recommender.skipForToday(library, key);
    if (!(await saveLibrary(result.library))) return;
    const item = LibraryLookup.findItem(result.library, DailyRecommender.itemIdOf(key))!;
    if (result.shouldAskIfStillWanted) {
      setOpenWindow(null);
      return setLibrarianSays({
        text: `${quoted(item.title)} ${result.library.recommendations.skipCounts[item.id]}번 넘기셨어요. 아직 볼 거예요?\n방출해도 되고, 며칠 미뤄 둬도 돼요. 아무 벌칙도 없어요.`,
        choices: [
          { label: '아직 볼게요', run: () => saveLibrary(recommender.keepWatching(result.library, item.id)).then((ok) => ok && setToast('알겠어요. 다음에 또 골라 올게요.')) },
          { label: `${settings.daysToPostpone}일 미루기`, run: () => saveLibrary(recommender.postpone(result.library, key).library) },
          { label: '방출하기', run: () => setOpenWindow({ kind: 'confirmRelease', itemId: item.id }) },
        ],
      });
    }
    setToast(result.replacement ? '사서가 다른 걸 골라 왔어요. 넘긴 건 내일부터 다시 골라요.' : '지금은 더 고를 게 없어요. 넘긴 건 내일부터 다시 골라요.');
  };

  const postpone = async (key: string) => {
    const result = recommender.postpone(library, key);
    if (await saveLibrary(result.library)) setToast(`${DateMath.shortLabel(result.until)}에 다시 골라 올게요. 그때까지는 추천하지 않아요.`);
  };

  const pickOneMore = async () => {
    const result = recommender.pickOneMore(library);
    if (!result.picked) return setToast('지금은 새로운 도서에 고를 게 없어요.');
    if (await saveLibrary(result.library)) setToast('사서가 하나 더 골라 왔어요.');
  };

  const recommendationHandlers: RecHandlers = {
    open: (itemId) => setOpenWindow({ kind: 'book', itemId }),
    check: completeTask,
    skip: skipForToday,
    defer: postpone,
  };

  // ── 자료 펼치기 ───────────────────────────────────────────

  const bookHandlers: BookHandlers = {
    check: completeTask,
    absorb: absorbKnowledge,
    chooseBranch: (itemId, branch) => void chooseBranchAndTell(itemId, branch),
    release: (itemId) => setOpenWindow({ kind: 'confirmRelease', itemId }),
    store: (itemId) => void storeBook(itemId),
    // 위키에 기록한 책 → 그 서가 창의 위키 탭에서 그 덩어리를 비춤 (12/23)
    showInWiki: (itemId) => {
      const item = LibraryLookup.findItem(library, itemId);
      if (item?.shelfId) setOpenWindow({ kind: 'shelf', shelfId: item.shelfId, tab: 'wiki', focusItemId: itemId });
    },
    bringBack: (itemId) => void bringBookBack(itemId),
    move: async (itemId, shelfId) => {
      // 서가 미정에서 서가를 정했으면 밀린 도장부터 (docs/grip T8)
      // 사서의 말에 붙은 버튼으로도 부르므로 누를 때의 최신 도서관을 씀
      const current = latestLibrary.current;
      if (shelfId && LibraryLookup.findItem(current, itemId)?.where === 'shelf') return moveShelvedBook(itemId, shelfId);
      const moved = editor.moveItemToShelf(current, itemId, shelfId);
      const caughtUp = growth.catchUpStampsAfterShelfChosen(moved, itemId);
      if (caughtUp.newStamps.length || caughtUp.wasShelved) return celebrateGrowth(caughtUp, LibraryLookup.findItem(moved, itemId)!, 'shelfChosen');
      if (!(await saveLibrary(withFreshRecommendations(moved)))) return;
      const shelf = LibraryLookup.findShelf(moved, shelfId);
      setToast(shelf ? `꽂을 곳을 ${withParticle(shelfTagFromName(shelf.name), '으로', '로')} 바꿨어요.` : '서가 미정으로 두었어요.');
      if (shelf) askToLearnWord(moved, itemId, shelf);
    },
    editTasks: async (itemId, taskLines) => {
      try {
        if (!(await saveLibrary(withFreshRecommendations(editor.rewriteTasks(library, itemId, taskLines))))) return '저장하지 못했어요. 다시 눌러 주세요.';
        setToast('할 일을 고쳤어요.');
        return null;
      } catch (error) {
        if (error instanceof EditRefusedError) return error.message;
        throw error;
      }
    },
    setWhen: async (itemId, taskIndex, when) => {
      // 알림 대신, 고른 때가 되면 오늘 추천 맨 앞에 올림 (12/23 기획자 결정, docs/grip T7)
      const updated = editor.setWhenToDoTask(library, itemId, taskIndex, when);
      const dueOn = LibraryLookup.findItem(updated, itemId)?.tasks[taskIndex]?.dueOn;
      if (await saveLibrary(updated)) setToast(WhenToDo.confirmationFor(when, dueOn, sonia.clock.today()));
    },
    reclassify: async (itemId, hint) => {
      const result = editor.reclassifyWithHint(library, itemId, hint, sonia.classifier);
      const caughtUp = growth.catchUpStampsAfterShelfChosen(result.library, itemId);
      if (caughtUp.newStamps.length || caughtUp.wasShelved) return celebrateGrowth(caughtUp, LibraryLookup.findItem(result.library, itemId)!, 'shelfChosen');
      if (!(await saveLibrary(withFreshRecommendations(result.library)))) return;
      const shelf = LibraryLookup.findShelf(result.library, result.shelfId);
      setLibrarianSays({
        text: shelf ? `알겠어요! ${shelf.name}에 꽂을게요. 할 일을 해내거나 습득하면 서가에 들어가요.` : '아직 어느 서가인지 모르겠어요. 꽂을 곳에서 서가를 직접 골라 주세요.',
      });
    },
    toWiki: async (itemId) => {
      const item = LibraryLookup.findItem(library, itemId);
      const shelf = item && LibraryLookup.findShelf(library, item.shelfId);
      if (!item || !shelf) return;
      // 이미 정리된 자료는 다시 줄이지 않고 그대로 (12/24). 할 일 이름만 있으면 AI에 제목과 할 일을 보내 요약하고, 꺼져 있거나 실패하면 할 일을 그대로 씀
      let summaryLines: string[] = [];
      let aiSummaryFailed = false;
      if (sonia.ai.isEnabled && !SummaryText.isDetailed(item)) {
        try {
          summaryLines = await sonia.ai.summarize(item.title, item.tasks.map((task) => task.text));
        } catch {
          aiSummaryFailed = true;
        }
      }
      const withWiki = editor.appendToShelfWiki(library, shelf.id, itemId, exporter.wikiSectionFor(item, summaryLines));
      if (!(await saveLibrary(withWiki))) return;
      setOpenWindow(null);
      // 사서가 그 서가로 가서 위키에 적는 모습
      const target: WalkTarget = { kind: 'shelf', shelfId: shelf.id };
      await walkTo(target, { writing: false }, withWiki);
      walker.setPose({ writing: true });
      await pause(1100);
      walker.setPose({});
      sparkleAt(target, withWiki);
      comeBackToDeskSoon();
      setLibrarianSays({
        text: `${shelf.name} 위키에 「${item.title}」 요약을 더하고 [[${item.title}]]로 엮어 두었어요.\n위키는 직접 고쳐도 돼요.${aiSummaryFailed ? '\n(AI 도움에 연결하지 못해 할 일로 요약을 대신했어요)' : ''}`,
        choices: [{ label: '위키 보기', kind: 'pri', run: () => setOpenWindow({ kind: 'shelf', shelfId: shelf.id, tab: 'wiki' }) }, { label: '계속하기' }],
      });
    },
  };

  // ── 지도 옆 도서관 현황 ─────────────────────────────────────

  // ── 도서관 소식 (S11) ─────────────────────────────────────

  /** 소식 창을 열고, 한 주 소식이면 읽음으로 남김 (그 주에는 사서가 다시 알리지 않음) */
  const openNews = () => {
    const current = latestLibrary.current;
    const report = sonia.news.latest(current);
    setOpenWindow({ kind: 'news' });
    if (report.span === 'week' && current.newsReadForWeekOf !== report.weekOf)
      void saveLibrary(editor.updateLibrarySettings(current, { newsReadForWeekOf: report.weekOf }));
  };
  const newsHandlers: NewsHandlers = {
    storeShelf: (shelfId) => void storeShelf(shelfId),
    keepWatching: (itemId) =>
      void saveLibrary(recommender.keepWatching(library, itemId)).then((ok) => ok && setToast('알겠어요. 다음에 또 골라 올게요.')),
    release: (itemId) => setOpenWindow({ kind: 'confirmRelease', itemId }),
    openShelf: (shelfId) => setOpenWindow({ kind: 'shelf', shelfId }),
  };

  const sidebarHandlers: SidebarHandlers = {
    openNews,
    openNewBooks: () => setOpenWindow({ kind: 'newBooks' }),
    openShelf: (shelfId) => openShelfOrSuggestStoring(shelfId),
    openStorage: () => setOpenWindow({ kind: 'storage' }),
    openEmptyRoom: () => setOpenWindow({ kind: 'storage', fromEmptyRoom: true }),
  };

  // ── 설정 · 사서에게 묻기 ───────────────────────────────────

  const settingsHandlers: SettingsHandlers = {
    openStartOver: () => setOpenWindow({ kind: 'startOver' }),
    saveOptions: async (changes) => {
      const ok = await saveLibrary(editor.updateLibrarySettings(library, changes));
      if (ok) setToast(changes.newsWeekday !== undefined ? '소식 요일을 바꿨어요. 다음 소식부터 새 요일로 와요.' : changes.calmerEffects ? '연출을 줄였어요.' : '연출을 다시 켰어요.');
      return ok;
    },
    saveNames: async (libName, librarianName) => {
      const ok = await saveLibrary(editor.updateLibrarySettings(library, { libName, librarianName }));
      if (ok) setToast('이름을 바꿨어요.');
      return ok;
    },
    aiChanged: () => setAiVersion((version) => version + 1),
  };

  /** 사서에게 묻기의 후보: 새로운 도서에서 추천할 수 있는 것 전부 (제목과 할 일만, 최대 15개) */
  const candidatesToAskAbout = () =>
    recommender
      .allCandidates(library)
      .slice(0, 15)
      .map((key) => {
        const item = LibraryLookup.findItem(library, DailyRecommender.itemIdOf(key))!;
        const task = item.tasks[DailyRecommender.taskIndexOf(key)];
        return { key, label: task ? `${item.title} — 할 일: ${task.text}` : `${item.title} (지식)` };
      });

  const showLibrariansPick = (key: string, why: string) => {
    const item = LibraryLookup.findItem(library, DailyRecommender.itemIdOf(key));
    if (!item) return;
    setOpenWindow(null);
    setLibrarianSays({
      text: `${quoted(item.title)} 어때요?\n${why}`,
      choices: [{ label: '펼쳐 보기', kind: 'pri', run: () => setOpenWindow({ kind: 'book', itemId: item.id }) }, { label: '계속하기' }],
    });
  };

  // ── 서가 · 창고 ───────────────────────────────────────────

  const shelfHandlers: ShelfHandlers = {
    openBook: (itemId) => setOpenWindow({ kind: 'book', itemId }),
    saveWiki: async (shelfId, wikiText) => {
      const saved = await saveLibrary(editor.replaceShelfWiki(library, shelfId, wikiText));
      if (saved) setToast('위키를 저장했어요.');
      return saved;
    },
    personalize: async (shelfId, changes) => {
      const saved = await saveLibrary(editor.personalizeShelf(library, shelfId, changes));
      if (saved) setToast(changes.theme ? '방 테마를 바꿨어요. 지도에서 확인해 보세요.' : '서가 설정을 저장했어요.');
      return saved;
    },
    store: (shelfId) => void storeShelf(shelfId),
    storeBook: (itemId) => void storeBook(itemId),
    toWiki: (itemId) => bookHandlers.toWiki(itemId),
  };

  /**
   * 서가를 창고에 보관 (12/23 V2): 사서가 그 방에 가서 책을 안고 → 사서 방 뒤 창고로 옮긴 뒤 → 방이 빈 방("+")이 됨.
   * 저장은 옮기기를 마친 뒤에 합니다. 먼저 저장하면 방이 사라져 사서가 갈 곳이 없어지므로.
   */
  const storeShelf = async (shelfId: string) => {
    const shelf = LibraryLookup.findShelf(library, shelfId);
    if (!shelf) return;
    setOpenWindow(null);
    setLibrarianSays({ text: `${shelf.name} 책을 창고로 옮기는 중이에요…` });
    await walkTo({ kind: 'shelf', shelfId }, { carrying: true });
    await pause(350);
    await walkTo({ kind: 'storage' }, { carrying: true });
    const stored = editor.setShelfStored(latestLibrary.current, shelfId, true);
    if (!(await saveLibrary(stored))) return void walker.walkHome();
    walker.setPose({});
    sparkleAt({ kind: 'storage' }, stored);
    comeBackToDeskSoon();
    setLibrarianSays({
      text: `${withParticle(shelf.name, '을', '를')} 창고에 보관했어요. 방은 빈 방이 되었고, 도장 · LV · 책은 그대로예요.\n사서 방 뒤 창고를 누르면 언제든 다시 배치할 수 있어요.`,
    });
  };

  /** 꽂힌 책 한 권을 창고로 (12/23 V2): 사서가 그 서가에서 책을 빼 창고 문으로 가져감 */
  const storeBook = async (itemId: string) => {
    const item = LibraryLookup.findItem(library, itemId);
    if (!item?.shelfId) return;
    setOpenWindow(null);
    await walkTo({ kind: 'shelf', shelfId: item.shelfId }, { carrying: true });
    await walkTo({ kind: 'storage' }, { carrying: true });
    const stored = editor.setBookStored(latestLibrary.current, itemId, true);
    if (!(await saveLibrary(stored))) return void walker.walkHome();
    walker.setPose({});
    sparkleAt({ kind: 'storage' }, stored);
    comeBackToDeskSoon();
    setLibrarianSays({ text: `${quoted(item.title)} 창고에 치워 두었어요. 도장은 그대로이고, 창고에서 언제든 다시 꽂을 수 있어요.` });
  };

  /** 꽂힌 책을 다른 서가로 (12/24): 사서가 옛 서가에서 책을 들고 새 서가로 감. 도장은 옛 서가에 남음을 알림 */
  const moveShelvedBook = async (itemId: string, toShelfId: string) => {
    const before = latestLibrary.current;
    const item = LibraryLookup.findItem(before, itemId);
    const from = item && LibraryLookup.findShelf(before, item.shelfId);
    const to = LibraryLookup.findShelf(before, toShelfId);
    const { library: moved, movedWiki } = editor.moveShelvedBook(before, itemId, toShelfId);
    if (!item || !to || moved === before) return;
    if (!(await saveLibrary(moved))) return;
    setOpenWindow(null);
    const inStorage = !!item.storedAt;
    await walkTo(from && !from.stored && !inStorage ? { kind: 'shelf', shelfId: from.id } : { kind: 'storage' }, { carrying: true }, moved);
    const target: WalkTarget = inStorage ? { kind: 'storage' } : { kind: 'shelf', shelfId: to.id };
    if (!inStorage) await walkTo(target, { carrying: true }, moved);
    walker.setPose({});
    sparkleAt(target, moved);
    comeBackToDeskSoon();
    const stampsLeft = from ? moved.stamps.filter((stamp) => stamp.itemId === itemId && stamp.shelfId === from.id).length : 0;
    setLibrarianSays({
      text: [
        `${quoted(item.title)} ${withParticle(to.name, '으로', '로')} 옮겼어요.${movedWiki ? ' 위키에 적은 글도 함께 옮겼어요.' : ''}`,
        ...(stampsLeft ? [`도장 ${stampsLeft}개는 해낸 기록이라 ${from!.name}에 그대로 남아요.`] : []),
        ...(item.inWiki && !movedWiki && from ? [`위키 글은 다른 글과 섞여 있어 ${from.name} 위키에 그대로 두었어요.`] : []),
      ].join('\n'),
      choices: [
        { label: '계속하기' },
        ...(from && !from.stored ? [{ label: '되돌리기', run: () => void moveShelvedBook(itemId, from.id) }] : []),
      ],
    });
  };

  /** 창고에 치운 책을 서가에 다시 꽂기 */
  const bringBookBack = async (itemId: string) => {
    const item = LibraryLookup.findItem(library, itemId);
    if (!item?.shelfId) return;
    const back = editor.setBookStored(library, itemId, false);
    if (!(await saveLibrary(back))) return;
    setOpenWindow(null);
    const shelf = LibraryLookup.findShelf(back, item.shelfId);
    if (shelf && !shelf.stored) {
      await walkTo({ kind: 'storage' }, { carrying: true }, back);
      await walkTo({ kind: 'shelf', shelfId: shelf.id }, { carrying: true }, back);
      walker.setPose({});
      sparkleAt({ kind: 'shelf', shelfId: shelf.id }, back);
      comeBackToDeskSoon();
    }
    setLibrarianSays({ text: `${quoted(item.title)} ${shelf?.name ?? '서가'}에 다시 꽂았어요.` });
  };

  /**
   * 불 꺼진 서가를 누르면 (12/23 V2): 바로 열지 않고 사서가 창고 보관을 제안합니다.
   * 보관은 지우는 게 아니고 언제든 되돌릴 수 있어서, 덜 보는 서가를 치워 지도를 가볍게 하자는 뜻입니다.
   */
  const openShelfOrSuggestStoring = (shelfId: string) => {
    const shelf = LibraryLookup.findShelf(library, shelfId);
    if (!shelf || shelf.stored || growth.isShelfLit(library, shelfId)) return setOpenWindow({ kind: 'shelf', shelfId });
    const quietDays = growth.daysSinceShelfActive(library, shelfId);
    setLibrarianSays({
      text: `${withParticle(shelf.name, '은', '는')} ${quietDays}일째 조용해서 불을 꺼 두었어요.\n창고에 보관해 둘까요? 지우는 게 아니라서 도장 · LV · 책은 그대로이고, 언제든 다시 배치할 수 있어요.`,
      choices: [
        { label: '창고에 보관하기', kind: 'pri', run: () => void storeShelf(shelfId) },
        { label: '서가 열어 보기', run: () => setOpenWindow({ kind: 'shelf', shelfId }) },
        { label: '그대로 두기' },
      ],
    });
  };

  // ── 새 서가 제안 · 낱말 배우기 (12/24) ──────────────────────

  /**
   * 사서가 새 서가를 제안할 때인지 보고, 맞으면 말을 겁니다 (하루 한 번, ShelfSuggester).
   * 규칙으로 묶이지 않는데 미정 책이 충분하고 AI 도움이 켜져 있으면 AI에게 묶어 달라고 합니다.
   */
  const suggestShelfIfReady = async () => {
    const current = latestLibrary.current;
    if (!sonia.suggester.mayAskToday(current)) return;
    const byRules = sonia.suggester.suggest(current);
    if (byRules) return sayShelfSuggestion(current, byRules);
    if (!sonia.ai.isEnabled || !sonia.suggester.worthAskingAi(current)) return;
    // 답이 없거나 실패해도 오늘은 다시 묻지 않게 먼저 남김 (사용자의 AI 요금을 아끼려고)
    if (!(await saveLibrary(sonia.suggester.rememberAsked(current)))) return;
    try {
      const books = sonia.suggester.unassignedBooks(current).map(({ id, title, summary }) => ({ id, title, summary }));
      const themes = Object.entries(SHELF_THEMES).map(([key, theme]) => ({ key, label: theme.label }));
      const groups = await sonia.ai.groupTopics(books, current.shelves, themes, settings.booksBeforeSuggestingShelf);
      const suggestion = sonia.suggester.suggest(latestLibrary.current, groups);
      if (suggestion) await sayShelfSuggestion(latestLibrary.current, suggestion);
    } catch {
      // 제안은 덤이라, 실패하면 조용히 넘어감 (미정 책은 그대로 있음)
    }
  };

  const sayShelfSuggestion = async (current: Library, suggestion: ShelfSuggestion, lead = '') => {
    if (!(await saveLibrary(sonia.suggester.rememberAsked(current)))) return;
    const titles = suggestion.itemIds.slice(0, 3).map((id) => `「${LibraryLookup.findItem(current, id)?.title}」`).join(' ');
    const count = suggestion.itemIds.length;
    const refuse = (how: 'later' | 'never') => async () => {
      if (await saveLibrary(sonia.suggester.decline(latestLibrary.current, suggestion, how)))
        setToast(how === 'later' ? `알겠어요. ${settings.daysToPostponeShelfSuggestion}일 뒤에 다시 여쭤볼게요.` : '알겠어요. 책은 서가 미정으로 그대로 둘게요.');
    };
    const later = { label: '나중에', run: refuse('later') };
    if (suggestion.kind === 'useShelf')
      return setLibrarianSays({
        text: `${lead}서가 미정 책 ${count}권이 ${withParticle(suggestion.shelf.name, '과', '와')} 어울려요.\n${titles}\n꽂을 곳을 ${withParticle(suggestion.shelf.name, '으로', '로')} 정할까요?`,
        choices: [{ label: '좋아요', kind: 'pri', run: () => void acceptSuggestion(suggestion, { itemIds: suggestion.itemIds }) }, later, { label: '그대로 둘래요', run: refuse('never') }],
      });
    const { room } = suggestion;
    if (suggestion.kind === 'bringBack') {
      const store = room.state === 'full' ? room.shelfToStore : undefined;
      const place = room.state === 'grow' ? ' 방이 다 차서 한 칸 늘릴게요.' : store ? ` 방이 다 차서 ${withParticle(store.name, '을', '를')} 대신 창고에 보관할게요.` : '';
      return setLibrarianSays({
        text: `${lead}창고에 있는 ${withParticle(suggestion.shelf.name, '과', '와')} 어울리는 책이 ${count}권 모였어요.\n${titles}\n${withParticle(suggestion.shelf.name, '을', '를')} 다시 배치할까요?${place}`,
        choices: [
          { label: '다시 배치하기', kind: 'pri', run: () => void acceptSuggestion(suggestion, { itemIds: suggestion.itemIds, storeShelfId: store?.id }) },
          later,
          { label: '그대로 둘래요', run: refuse('never') },
        ],
      });
    }
    const place = room.state === 'empty' ? '' : room.state === 'grow' ? ' 방이 다 차서 한 칸 늘려야 해요.' : ' 방이 모두 차서 서가 하나를 창고에 보관해야 해요.';
    setLibrarianSays({
      text: `${lead}비슷한 책이 ${count}권 모였어요.\n${titles}\n${withParticle(suggestion.topic.name, '을', '를')} 새로 들일까요?${place}`,
      choices: [{ label: '살펴보기', kind: 'pri', run: () => setOpenWindow({ kind: 'newShelf', suggestion }) }, later, { label: '만들지 않을래요', run: refuse('never') }],
    });
  };

  /** 제안을 받아들임: 서가를 들이고(필요하면 방을 늘리거나 창고에 보관) 책의 꽂을 곳을 정함 */
  const acceptSuggestion = async (suggestion: ShelfSuggestion, answer: SuggestionAnswer) => {
    let accepted: ReturnType<typeof sonia.suggester.accept>;
    try {
      accepted = sonia.suggester.accept(latestLibrary.current, suggestion, answer);
    } catch (error) {
      if (error instanceof EditRefusedError) return setLibrarianSays({ text: error.message });
      throw error;
    }
    const updated = withFreshRecommendations(accepted.library);
    if (!(await saveLibrary(updated))) return;
    setOpenWindow(null);
    const shelf = LibraryLookup.findShelf(updated, accepted.shelfId)!;
    const target: WalkTarget = { kind: 'shelf', shelfId: shelf.id };
    await walkTo(target, { carrying: true }, updated);
    walker.setPose({});
    sparkleAt(target, updated, true);
    comeBackToDeskSoon();
    const whatHappened = suggestion.kind === 'newShelf' ? `${withParticle(shelf.name, '을', '를')} 들였어요!` : suggestion.kind === 'bringBack' ? `${withParticle(shelf.name, '을', '를')} 다시 배치했어요!` : '꽂을 곳을 정했어요!';
    setLibrarianSays({
      text: `${whatHappened}${accepted.roomGrew ? ' 지도에 방이 한 칸 늘었어요.' : ''}\n책 ${accepted.movedCount}권은 해내거나 습득하면 ${shelf.name}에 꽂을게요.${accepted.newStampCount ? `\n서가가 정해지기 전에 해낸 일에도 도장 ${accepted.newStampCount}개를 찍었어요.` : ''}`,
    });
    if (accepted.shelfLevelUp) openLevelUpWindow(updated, shelf, accepted.shelfLevelUp, () => null);
  };

  /** 사서가 배우기: 사용자가 꽂을 곳을 직접 고르면, 다음에도 그 서가로 보낼 낱말을 물어봄 (고른 낱말만 기억) */
  const askToLearnWord = (current: Library, itemId: string, shelf: Shelf) => {
    const item = LibraryLookup.findItem(current, itemId)!;
    // 이미 아는 낱말로 그 서가를 떠올릴 수 있었으면(비겨서 물은 때 등) 더 배우지 않음
    if (sonia.classifier.guessShelves(item.title, current.shelves).includes(shelf.id)) return;
    const words = sonia.learner.wordsToLearn(current, item, shelf.id);
    if (!words.length) return;
    const learn = async (word: string) => {
      const now = latestLibrary.current;
      const latestShelf = LibraryLookup.findShelf(now, shelf.id);
      if (!latestShelf) return;
      if (await saveLibrary(editor.personalizeShelf(now, shelf.id, { hintWords: [...sonia.learner.wordsOf(latestShelf), word] })))
        setToast(`기억했어요. "${word}" 책은 ${withParticle(latestShelf.name, '으로', '로')} 보낼게요.`);
    };
    setLibrarianSays({
      text: `${shelf.name} 책이군요! 다음에도 제가 알아볼 수 있게 낱말을 하나 기억해 둘까요?\n제목에 그 낱말이 있으면 ${withParticle(shelf.name, '으로', '로')} 보낼게요.`,
      choices: [
        ...words.map((word) => ({ label: `"${word}" 기억하기`, run: () => void learn(word) })),
        { label: '괜찮아요', run: () => void saveLibrary(sonia.suggester.declineWords(latestLibrary.current, words)) },
      ],
    });
  };

  // 처음 열었을 때: 소식이 와 있거나 다른 창이 떠 있으면 쉬고, 아니면 새 서가를 제안할 때인지 봄
  // (1.2초 뒤에는 지도 크기가 정해진 뒤이므로, 처음 그릴 때가 아니라 그때의 함수를 부름)
  const suggestShelfNow = useRef(suggestShelfIfReady);
  suggestShelfNow.current = suggestShelfIfReady;
  useEffect(() => {
    const timer = setTimeout(() => {
      if (!openWindowNow.current && !sonia.news.isNewsWaiting(latestLibrary.current)) void suggestShelfNow.current();
    }, 1200);
    return () => clearTimeout(timer);
  }, []);

  /** 빈 방에 새 서가 들이기 (12/23 기획자 결정, docs/grip T6) */
  const addNewShelf = async (kind: string) => {
    const added = shelfRooms.addShelf(library, kind);
    if (!(await saveLibrary(added.library))) return;
    const shelf = LibraryLookup.findShelf(added.library, added.shelfId)!;
    setOpenWindow(null);
    // 새 서가: 사서가 그 방으로 가서 불을 켜고, 방이 반짝임
    await walkTo({ kind: 'shelf', shelfId: shelf.id }, { carrying: true }, added.library);
    walker.setPose({});
    sparkleAt({ kind: 'shelf', shelfId: shelf.id }, added.library, true);
    comeBackToDeskSoon();
    setLibrarianSays({ text: `빈 방에 ${withParticle(shelf.name, '을', '를')} 들였어요. 이 서가 책을 맡기면 여기로 꽂을게요.` });
  };

  /** 창고의 서가를 다시 배치 (빈 방이 있어야 함, ShelfRooms.bringShelfBack). 사서가 창고 문에서 그 방으로 책을 옮김 */
  const bringShelfBack = async (shelfId: string) => {
    const shelf = LibraryLookup.findShelf(library, shelfId)!;
    let back: Library;
    try {
      back = shelfRooms.bringShelfBack(library, shelfId, editor);
    } catch (error) {
      if (error instanceof EditRefusedError) return setLibrarianSays({ text: error.message });
      throw error;
    }
    if (!(await saveLibrary(back))) return;
    setOpenWindow(null);
    await walkTo({ kind: 'storage' }, { carrying: true }, back);
    await walkTo({ kind: 'shelf', shelfId }, { carrying: true }, back);
    walker.setPose({});
    sparkleAt({ kind: 'shelf', shelfId }, back, true);
    comeBackToDeskSoon();
    setLibrarianSays({ text: `${withParticle(shelf.name, '을', '를')} 다시 배치했어요. 도장 · LV · 책 그대로예요.` });
  };

  // ── 소냐 폴더 · 내보내기 · 불러오기 ─────────────────────────

  const exportNow = async () => {
    const result = backup.createBackup(library);
    const safeLibraryName = library.libName.replace(/[\\/:*?"<>|]/g, ' ').trim() || SCREEN_TEXT.defaultLibraryName;
    const fileName = `${safeLibraryName}-${result.library.lastBackupAt}.zip`;
    BrowserTools.downloadFile(fileName, result.zip, 'application/zip');
    if (await saveLibrary(result.library)) setToast(`${fileName} 파일로 내보냈어요. 안전한 곳에 두세요.`);
  };

  const folderHandlers: FolderHandlers = {
    openBook: (itemId) => setOpenWindow({ kind: 'book', itemId }),
    saveWiki: shelfHandlers.saveWiki,
    // 자료 파일 고치기 (12/24): 글을 먼저 저장하고, 새로 체크한 할 일이 있으면 자료 펼치기에서 해냈을 때와 똑같이 도장을 찍음
    saveItem: async (itemId, body) => {
      const edited = editor.rewriteItemFromFile(latestLibrary.current, itemId, body);
      if (!(await saveLibrary(withFreshRecommendations(edited.library)))) return null;
      const saved = edited.library;
      const finish = (base: Library) => {
        const grown = growth.completeTasksCheckedInFile(base, itemId, edited.newlyChecked);
        if (edited.newlyChecked.length || grown.newStamps.length || grown.wasShelved) void celebrateGrowth(grown, LibraryLookup.findItem(base, itemId)!, 'completeTask');
        return grown;
      };
      const shelfId = LibraryLookup.findItem(saved, itemId)?.shelfId ?? null;
      if (edited.newlyChecked.length && LibraryLookup.findShelf(saved, shelfId)?.stored) {
        // 창고에 보관한 서가면 다시 배치할지 사서가 물음: PC가 사서의 말을 가리므로 PC를 끔
        setOpenWindow(null);
        askToBringShelfBackIfStored(itemId, (base) => void finish(base), saved);
        return '저장했어요';
      }
      const stamps = finish(saved).newStamps.length;
      // 사서의 말은 PC에 가려 보이지 않으므로 PC 아래 줄에서도 알림
      if (stamps) return `저장했어요. 대출 카드에 도장 ${stamps}개를 찍었어요`;
      if (edited.newlyChecked.length) return '저장했어요. 꽂을 서가가 정해지면 도장을 찍어요';
      if (edited.keptDone) return '저장했어요. 해낸 일의 체크는 풀리지 않아요';
      if (edited.movedToNote) return '저장했어요. 칸 밖에 쓴 글은 내 메모로 옮겼어요';
      return '저장했어요';
    },
    exportNow,
    pickImport: async (file) => {
      try {
        const importedLibrary = backup.readBackupFile(file.name, new Uint8Array(await file.arrayBuffer()));
        setOpenWindow({ kind: 'confirmImport', importedLibrary });
      } catch (error) {
        setLibrarianSays({
          text: `불러오지 못했어요. ${error instanceof BackupImportError ? error.message : '파일을 읽지 못했어요.'}\n지금 도서관은 그대로예요.`,
          choices: [{ label: '다른 파일 고르기', kind: 'pri', run: () => setOpenWindow({ kind: 'folder' }) }, { label: '닫기' }],
        });
      }
    },
  };

  const replaceWithImported = async (importedLibrary: Library) => {
    if (!(await saveLibrary(withFreshRecommendations(importedLibrary), 'import'))) return;
    setOpenWindow(null);
    setLibrarianSays({
      text: `「${importedLibrary.libName}」 백업을 불러왔어요. 서가 ${importedLibrary.shelves.length}개 · 자료 ${importedLibrary.items.length}권 · 도장 ${importedLibrary.stamps.length}개예요.`,
    });
  };

  // 첫 책을 맡겨 본 뒤, 로그인하지 않았으면 계정에 저장할지 한 번 권함 (12/24). 써 보기 전에는 로그인을 말하지 않음
  const offersToSave = syncStatus.kind === 'signedOut' && sonia.sync.hasCheckedAccount && library.items.length > 0 && !saveOfferPostponed;
  // 두 띠를 겹쳐 띄우지 않음
  const backupReminder = offersToSave ? null : backup.reminderFor(library);

  // ── 지도 ─────────────────────────────────────────────────

  const handOffDroppedText = (event: DragEvent) => {
    event.preventDefault();
    setIsDraggingOverMap(false);
    const text = DroppedTextReader.readText(event.dataTransfer!);
    const input = handOff.understandLinkBox(text);
    if (input.kind === 'oneLink') return submitCapture({ k: 'link', link: input.link });
    if (input.kind === 'manyLines') return submitCapture({ k: 'bulk', text });
    if (input.kind === 'notALink') return setCaptureDraft({ tab: 'link', text, err: '링크 모양이 아니에요 (https:// 로 시작하는 주소). 메모로 맡길까요?' });
  };

  const openWhatWasClicked = (event: MouseEvent) => {
    const box = mapCanvas.current!.getBoundingClientRect();
    const spot = libraryMap.spotAt(
      library,
      ((event.clientX - box.left) / box.width) * mapWidth,
      ((event.clientY - box.top) / box.height) * mapHeight,
    );
    if (spot?.kind === 'newBooks') setOpenWindow({ kind: 'newBooks' });
    else if (spot?.kind === 'storage') setOpenWindow({ kind: 'storage' });
    else if (spot?.kind === 'emptyRoom') setOpenWindow({ kind: 'storage', fromEmptyRoom: true });
    else if (spot?.kind === 'shelf') openShelfOrSuggestStoring(spot.shelfId);
    else if (spot?.kind === 'folder') setOpenWindow({ kind: 'folder' });
    else if (spot?.kind === 'librarian') openCapture();
    else if (spot?.kind === 'recommendations') document.getElementById('today-recs')?.scrollIntoView({ behavior: 'smooth', block: 'start' });
  };

  const openCapture = () => setCaptureDraft({ tab: 'link', text: '' });
  const closeWindow = () => setOpenWindow(null);
  const picks = library.recommendations.picks;

  return (
    <>
      <header class="hud" ref={hudBar}>
        {/* 설정은 도서관 이름 옆 톱니 하나로 엽니다 (12/23 기획자 요청: 메뉴의 "설정" 버튼은 뺌) */}
        <button class="logo" onClick={() => setOpenWindow({ kind: 'settings' })} title={`설정 · 이름 바꾸기${sonia.ai.isEnabled ? ' · AI 도움 켜짐' : ''}`} aria-label="설정 열기">
          <i />
          <span>{library.libName}</span>
          <small class="gear" aria-hidden="true">⚙</small>
        </button>
        <div class="chip">
          LV.{libraryLevel + 1} <span class="chip-word">도서관</span>
        </div>
        <div class="chip">
          STAMP {totalStamps}
          {stampsForNextLevel ? `/${stampsForNextLevel}` : ''}
          <span class="bar">
            <b style={{ width: `${libraryLevelProgress}%` }} />
          </span>
        </div>
        <nav>
          <button class="btn" onClick={() => setOpenWindow({ kind: 'newBooks' })}>
            {SCREEN_TEXT.newBooks} ({itemsInNewBooks})
          </button>
          <button class="btn" onClick={() => setOpenWindow({ kind: 'folder' })}>{KoreanText.folderNameOf(library)}</button>
          <button class="btn" onClick={() => BrowserTools.openMiniWindow()} title="맡기기와 오늘의 추천만 있는 작은 창을 따로 띄워요">작은 창</button>
          <AccountButton onOpen={() => setOpenWindow({ kind: 'account' })} />
          <button class="btn pri" onClick={openCapture}>{SCREEN_TEXT.handOffButton}</button>
        </nav>
      </header>
      {offersToSave && (
        <div class="backup" role="status">
          <span>이 도서관은 아직 이 브라우저에만 있어요. 로그인하면 계정에 저장되어 잃어버리지 않고, 다른 기기에서도 열 수 있어요.</span>
          <button class="btn sm" onClick={() => (SaveOfferMemory.postpone(), setSaveOfferPostponed(true))}>나중에</button>
          <button class="btn sm pri" onClick={() => setOpenWindow({ kind: 'account' })}>계정에 저장하기</button>
        </div>
      )}
      {backupReminder && (
        <div class="backup" role="status">
          <span>
            {backupReminder.reason === 'neverBackedUp'
              ? `맡긴 자료가 ${library.items.length}권이 되었어요. 아직 한 번도 내보내지 않았어요.`
              : `마지막으로 내보낸 지 ${backupReminder.daysSinceLastBackup}일 지났어요.`}{' '}
            {syncStatus.kind === 'upToDate' ? '서버에도 백업되고 있지만, 파일로도 내보내 두면 더 안전해요.' : '브라우저 데이터를 지우면 사라지니 내보내 두세요.'}
          </span>
          <button class="btn sm" onClick={exportNow}>내보내기</button>
        </div>
      )}
      {/* 프로토타입 v2와 같은 배치: 위 = 지도 | 도서관 현황 · 활동 기록, 아래 = 오늘 추천 | 대출 카드 · 도장판 */}
      <section class="stage" aria-label="내 도서관">
        <div class="mapwrap">
          <div
            ref={mapBox}
            class={`map ${isDraggingOverMap ? 'drop' : ''}`}
            aria-label="내 도서관 건물 지도. 링크를 끌어 사서에게 놓으면 맡길 수 있습니다"
            onDragOver={(event) => (event.preventDefault(), setIsDraggingOverMap(true))}
            onDragLeave={() => setIsDraggingOverMap(false)}
            onDrop={handOffDroppedText}
          >
            {/* 캔버스는 격자 크기 그대로(늘이거나 줄이지 않음): 픽셀이 다시 계산되지 않아 고르고 또렷함. 남는 1~3px은 가운데 정렬 */}
            <div class="mapgrid" style={{ width: `${(mapWidth * mapGrid.cellPixels) / window.devicePixelRatio}px`, height: `${(mapHeight * mapGrid.cellPixels) / window.devicePixelRatio}px` }}>
            <canvas ref={mapCanvas} width={mapWidth * mapGrid.cellPixels} height={mapHeight * mapGrid.cellPixels} onClick={openWhatWasClicked} />
            {/* 이름표: 캔버스 글자 대신 화면 글자로 (서비스 글자 체계와 같은 크기 · 글꼴, 12/23) */}
            {libraryMap.labels(libraryOnMap).map((label) => (
              <span key={label.key} class={`maplabel ml-${label.tone}${label.align ? ` at-${label.align}` : ''}`} style={{ left: `${(label.x / mapWidth) * 100}%`, top: `${(label.y / mapHeight) * 100}%`, maxWidth: label.maxWidth ? `${(label.maxWidth / mapWidth) * 100}%` : undefined }}>
                <span>{label.name}</span>
                {label.detail && <small>{label.detail}</small>}
              </span>
            ))}
            </div>
            {isDraggingOverMap && <div class="drophint">여기에 놓으면 {withParticle(library.librarianName, '이', '가')} 받아요</div>}
          </div>
          <div class="mapcap">MAP · 1F — 링크를 끌어 사서에게 놓아 보세요. 방을 누르면 서가가 열려요</div>
          {librarianSays && <Dialog name={library.librarianName} say={librarianSays} onClose={() => setLibrarianSays(null)} />}
        </div>
        <LibrarySidebar lib={library} h={sidebarHandlers} />
      </section>
      <section class="desk">
        <section class="panel paper" id="today-recs">
          <h3>
            {SCREEN_TEXT.todayPicks} <span class="sk">NEW: {itemsInNewBooks}</span>
          </h3>
          <div class="intro">
            <SoniaPortrait />
            <p>
              {itemsInNewBooks
                ? `"${SCREEN_TEXT.newBooks} ${itemsInNewBooks}권 중에서 오늘 해 볼 만한 것을 ${picks.length}개만 골라 왔어요. 할 일은 체크하면 해낸 거고, 지식은 펼쳐서 습득하거나 방출할 수 있어요."`
                : `"${SCREEN_TEXT.newBooks}가 없어요. 링크나 메모를 언제든 맡겨 주세요."`}
            </p>
          </div>
          {picks.length > 0 ? (
            <div class="recs">
              {picks.map((key) => (
                <RecCard key={key} lib={library} k={key} h={recommendationHandlers} />
              ))}
            </div>
          ) : itemsInNewBooks > 0 ? (
            <div class="state">
              <b>오늘 고른 건 다 봤어요</b>
              <p>
                새로운 도서에 {itemsInNewBooks}권이 더 있어요.{' '}
                {recommender.freshCandidates(library).length
                  ? '더 하고 싶으면 하나 더 골라 올게요.'
                  : '오늘은 더 고를 게 없어서 내일 다시 골라 올게요. 새로운 도서에서 직접 골라도 돼요.'}
              </p>
              <button class="btn pri" onClick={pickOneMore}>하나 더 골라 줘요</button>{' '}
              <button class="btn" onClick={() => setOpenWindow({ kind: 'newBooks' })}>새로운 도서 보기</button>
            </div>
          ) : (
            <div class="state">
              <b>{library.items.length ? '새로운 도서가 없어요!' : SCREEN_TEXT.emptyLibraryTitle}</b>
              <p>{library.items.length ? `자료를 모두 확인했어요. 새 링크나 메모를 ${library.librarianName}에게 맡겨 주시면 정리를 도와드릴게요.` : SCREEN_TEXT.emptyLibraryBody}</p>
              <button class="btn pri" onClick={openCapture}>{SCREEN_TEXT.handOffButton}</button>
            </div>
          )}
          {sonia.ai.isEnabled ? (
            itemsInNewBooks > 0 && (
              <button class="btn acc wide" onClick={() => setOpenWindow({ kind: 'askLibrarian' })}>
                {library.librarianName}에게 묻기 · 오늘 상황에 맞게 골라 줘요
              </button>
            )
          ) : (
            <p class="aihint">
              <span>AI 도움(내 OpenAI API 키)을 켜면 오늘 상황을 말하고 사서에게 골라 달라고 할 수 있어요.</span>
              <button class="btn sm" onClick={() => setOpenWindow({ kind: 'settings' })}>AI 도움 켜기</button>
            </p>
          )}
          <button class="btn wide" onClick={() => setOpenWindow({ kind: 'newBooks' })}>
            {SCREEN_TEXT.newBooks} 모두 보기 ({itemsInNewBooks})
          </button>
        </section>
        <StampCard lib={library} />
      </section>
      {captureDraft && <CaptureWindow lib={library} initial={captureDraft} onSubmit={submitCapture} onClose={() => setCaptureDraft(null)} />}
      {openWindow?.kind === 'newBooks' && <NewBooks lib={library} h={recommendationHandlers} onCapture={() => (closeWindow(), openCapture())} onClose={closeWindow} />}
      {openWindow?.kind === 'book' && <BookWindow key={openWindow.itemId} lib={library} id={openWindow.itemId} h={bookHandlers} onClose={closeWindow} />}
      {openWindow?.kind === 'shelf' && (
        <ShelfWindow
          key={openWindow.shelfId + (openWindow.tab ?? '') + (openWindow.focusItemId ?? '')}
          lib={library}
          id={openWindow.shelfId}
          tab0={openWindow.tab}
          focusItemId={openWindow.focusItemId}
          h={shelfHandlers}
          onClose={closeWindow}
        />
      )}
      {openWindow?.kind === 'storage' && (
        <StorageWindow lib={library} offerNewShelf={!!openWindow.fromEmptyRoom} onPlace={bringShelfBack} onPlaceBook={bringBookBack} onOpenBook={(itemId) => setOpenWindow({ kind: 'book', itemId })} onAddShelf={addNewShelf} onClose={closeWindow} />
      )}
      {openWindow?.kind === 'newShelf' && (
        <NewShelfWindow lib={library} suggestion={openWindow.suggestion} onAccept={(answer) => void acceptSuggestion(openWindow.suggestion, answer)} onClose={closeWindow} />
      )}
      {openWindow?.kind === 'confirmRelease' && (
        <ConfirmRelease folderName={KoreanText.folderNameOf(library)} title={LibraryLookup.findItem(library, openWindow.itemId)?.title ?? ''} onYes={() => releaseItem(openWindow.itemId)} onClose={closeWindow} />
      )}
      {openWindow?.kind === 'news' && <NewsWindow lib={library} report={sonia.news.latest(library)} map={libraryMap} h={newsHandlers} onClose={closeWindow} />}
      {openWindow?.kind === 'levelUp' && (
        <LevelUp
          shelfName={openWindow.shelfName}
          change={openWindow.change}
          addedProps={openWindow.addedProps}
          stampsToNextProp={openWindow.stampsToNextProp}
          onClose={() => setOpenWindow(openWindow.returnTo)}
        />
      )}
      {openWindow?.kind === 'folder' && <FolderWindow lib={library} h={folderHandlers} onClose={closeWindow} />}
      {openWindow?.kind === 'confirmImport' && (
        <ConfirmImport
          cur={library}
          next={openWindow.importedLibrary}
          onExportFirst={exportNow}
          onYes={() => replaceWithImported(openWindow.importedLibrary)}
          onClose={() => setOpenWindow({ kind: 'folder' })}
        />
      )}
      {openWindow?.kind === 'account' && <AccountWindow onExportFirst={exportNow} onClose={closeWindow} />}
      {openWindow?.kind === 'startOver' && <StartOverWindow lib={library} onExportFirst={exportNow} onClose={closeWindow} />}
      {openWindow?.kind === 'settings' && <SettingsWindow lib={library} h={settingsHandlers} onClose={closeWindow} />}
      {openWindow?.kind === 'askLibrarian' && (
        <AskLibrarianWindow librarianName={library.librarianName} candidates={candidatesToAskAbout()} onAnswer={showLibrariansPick} onClose={closeWindow} />
      )}
      {toast && (
        <div class="toast" role="status">
          {toast}
        </div>
      )}
    </>
  );
}
