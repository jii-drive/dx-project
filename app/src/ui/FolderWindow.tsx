import { useEffect, useMemo, useRef, useState } from 'preact/hooks';
import { FolderPcLook, SCREEN_INKS, type PcLook } from '../adapters/FolderPcLook';
import { CurvedGlass } from './CurvedGlass';
import { KoreanText } from './KoreanText';
import { MarkdownPainter } from './MarkdownPainter';
import { PowerButton } from './PowerButton';
import { SCREEN_TEXT } from '../config';
import { DateMath } from '../domain/DateMath';
import type { Library } from '../domain/model';
import { useSyncStatus } from './AccountWindow';
import { useSonia } from './SoniaContext';
import { Win } from './Win';
import './folderPc.css';

export interface FolderHandlers {
  openBook: (itemId: string) => void;
  saveWiki: (shelfId: string, text: string) => Promise<boolean>;
  exportNow: () => void;
  pickImport: (file: File) => void;
}

/**
 * S10 도서관 폴더: 사서 방의 PC를 켜서 내 마크다운 파일 보기 · 서가 위키 고치기 · 내보내기 · 불러오기.
 * 12/24 기획자 결정: 종이 창 대신 8bit PC. 화면 안에는 지금 파일에 필요한 버튼만 두고 나머지는 PC 부품이 맡음
 * (드라이브 = 내보내기 · 불러오기, 손잡이 = 글자 색 · 크기, 전원 = 닫기).
 * 서가 위키(_위키.md)는 처음부터 고칠 수 있는 칸으로 엽니다 (12/23 기획자 요청: 폴더는 내 파일을 다루는 곳이라).
 * 고친 뒤 저장하지 않고 닫거나 다른 파일로 옮기면, 고친 내용을 잃지 않게 저장할지 먼저 묻습니다.
 */
export function FolderWindow({ lib, h, onClose }: { lib: Library; h: FolderHandlers; onClose: () => void }) {
  const { exporter } = useSonia();
  const syncStatus = useSyncStatus();
  const files = useMemo(() => exporter.allFolderFiles(lib).filter((f) => !f.path.startsWith('.sonia/')), [lib]);
  const [sel, setSel] = useState<string | null>(null);
  /** 고치는 중인 위키 글 (위키 파일을 골랐을 때만) */
  const [edit, setEdit] = useState<string | null>(null);
  /** 마지막으로 불러오거나 저장한 위키 글: 이것과 다르면 "고쳤는데 저장 안 함" */
  const [savedText, setSavedText] = useState('');
  /** 저장할지 묻는 중이면, 답한 뒤 할 일 (닫기 · 다른 파일 열기 · 불러오기) */
  const [askBeforeLeaving, setAskBeforeLeaving] = useState<null | (() => void)>(null);
  /** 목록을 통째로 접고 내용만 보기 */
  const [listHidden, setListHidden] = useState(false);
  /** 접어 둔 폴더(서가) 이름들 */
  const [foldedDirs, setFoldedDirs] = useState<ReadonlySet<string>>(new Set());
  const [look, setLook] = useState<PcLook>(() => FolderPcLook.read());
  /** 저장한 횟수: 바뀔 때마다 전원 불빛이 깜빡임 */
  const [saves, setSaves] = useState(0);
  /** 아래 줄에 잠깐 보여 줄 말. 글을 고치거나 다른 파일을 열면 사라짐 */
  const [note, setNote] = useState<string | null>(null);
  const [driveMoving, setDriveMoving] = useState(false);
  const importInput = useRef<HTMLInputElement>(null);

  const f = files.find((x) => x.path === sel);
  const hasUnsavedEdit = edit !== null && edit !== savedText;
  const calm = Boolean(lib.calmerEffects) || (typeof matchMedia === 'function' && matchMedia('(prefers-reduced-motion: reduce)').matches);

  const openFile = (path: string) => {
    const file = files.find((x) => x.path === path);
    setSel(path);
    setEdit(file?.shelfId ? file.text : null);
    setSavedText(file?.shelfId ? file.text : '');
    setNote(null);
  };
  /** 저장하지 않은 고침이 있으면 먼저 묻고, 없으면 바로 함 */
  const leaveThen = (next: () => void) => (hasUnsavedEdit ? setAskBeforeLeaving(() => next) : next());
  const saveWikiEdit = async () => {
    if (!f?.shelfId || edit === null) return false;
    const saved = await h.saveWiki(f.shelfId, edit);
    if (saved) {
      setSavedText(edit);
      setSaves((n) => n + 1);
      setNote('저장했어요');
    }
    return saved;
  };
  const changeLook = (change: Partial<PcLook>) => {
    const next = { ...look, ...change };
    setLook(next);
    FolderPcLook.save(next);
  };
  const toggleDir = (dir: string) =>
    setFoldedDirs((folded) => {
      const next = new Set(folded);
      if (!next.delete(dir)) next.add(dir);
      return next;
    });
  const exportToDisk = () => {
    setDriveMoving(true);
    setTimeout(() => setDriveMoving(false), 1800);
    // 내보내기는 저장된 것만 담음. 고치던 글이 빠진 줄 모르고 백업했다고 믿지 않게 알림
    if (hasUnsavedEdit) setNote('저장하지 않은 글은 디스크에 담기지 않았어요');
    h.exportNow();
  };

  // Esc: 저장할지 묻는 중이면 그 물음만 닫고, 아니면 PC를 끔. 한글을 쓰는 중의 Esc는 글자 입력 취소라 건드리지 않음
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key !== 'Escape' || e.isComposing) return;
      if (askBeforeLeaving) setAskBeforeLeaving(null);
      else leaveThen(onClose);
    };
    addEventListener('keydown', onKey);
    return () => removeEventListener('keydown', onKey);
  });

  const dirs = new Map<string, typeof files>();
  for (const x of files) {
    const top = x.path.split('/')[0];
    dirs.set(top, [...(dirs.get(top) ?? []), x]);
  }
  /** 새로운 도서가 맨 위, 창고가 맨 아래, 서가는 가나다순 */
  const placeOf = (dir: string) => (dir === SCREEN_TEXT.newBooks ? 0 : dir === '창고' ? 2 : 1);
  const order = [...dirs.keys()].sort((a, b) => placeOf(a) - placeOf(b) || a.localeCompare(b, 'ko'));

  const folderName = KoreanText.folderNameOf(lib);
  const signedIn = syncStatus.kind === 'upToDate' || syncStatus.kind === 'syncing';
  const nextInk = SCREEN_INKS[(SCREEN_INKS.indexOf(look.ink) + 1) % SCREEN_INKS.length];
  const status = note ?? (!f ? '왼쪽에서 파일을 골라 주세요' : edit === null ? '자료는 펼쳐서 고쳐요' : hasUnsavedEdit ? '고친 내용이 아직 저장되지 않았어요' : '바로 고칠 수 있어요');

  return (
    <div class="veil" onClick={(e) => e.target === e.currentTarget && leaveThen(onClose)}>
      <div class={`pc ${look.ink} ${look.bigText ? 'big' : ''} ${calm ? '' : 'waking'}`} role="dialog" aria-label={folderName}>
        <div class="shell px">
          <div class="case px">
            <div class="well">
              <div class="screen">
                <CurvedGlass>
                  <div class={`inside ${listHidden && f ? 'nolist' : ''}`}>
                    <div class="cols">
                      <nav class="files" aria-label={`${folderName} 파일`}>
                        {order.map((dir) => {
                          const folded = foldedDirs.has(dir);
                          const inside = dirs.get(dir)!;
                          return (
                            <div key={dir}>
                              <button class={`dir ${folded && inside.includes(f!) ? 'has' : ''}`} aria-expanded={!folded} onClick={() => toggleDir(dir)} title={dir}>
                                {folded ? `▸ ${dir}/ (${inside.length})` : `▾ ${dir}/`}
                              </button>
                              {!folded && inside.map((x) => {
                                const name = x.path.split('/').slice(1).join('/');
                                return (
                                  <button key={x.path} class={`one ${x.path === sel ? 'on' : ''}`} aria-current={x.path === sel} title={name}
                                    onClick={() => x.path !== sel && leaveThen(() => openFile(x.path))}>
                                    {name}{x.path === sel && hasUnsavedEdit ? ' *' : ''}
                                  </button>
                                );
                              })}
                            </div>
                          );
                        })}
                      </nav>
                      {/* 파일을 바꾸면 맨 위부터 보이게 key로 새로 그림 */}
                      <section class="page" key={sel ?? 'boot'}>
                        {!f ? (
                          <BootScreen calm={calm} lines={[
                            lib.libName,
                            '',
                            `파일      ${files.length}개`,
                            `저장      ${signedIn ? '이 브라우저와 내 계정' : '이 브라우저'}`,
                            `내보내기  ${lib.lastBackupAt ? DateMath.shortLabel(lib.lastBackupAt) : '아직 한 적 없어요'}`,
                            '',
                            signedIn ? '파일로도 가끔 내보내 두면 더 안전해요.' : '브라우저 데이터를 지우면 사라지니 가끔 내보내 두세요.',
                            '내보내면 Obsidian 같은 다른 앱에서도 그대로 열려요.',
                            '',
                            '어떤 파일을 볼까요? ',
                          ]} />
                        ) : (
                          <>
                            <p class="where">{f.path}</p>
                            <Paper path={f.path} text={edit ?? f.text} onEdit={edit === null ? undefined : (text) => { setEdit(text); setNote(null); }} />
                          </>
                        )}
                      </section>
                    </div>
                    <div class="keys">
                      {f && (
                        <button aria-expanded={!listHidden} onClick={() => setListHidden(!listHidden)}>{listHidden ? '▸ 목록 펼치기' : '◂ 목록 접기'}</button>
                      )}
                      <span class="say" role="status">{status}</span>
                      {edit !== null && <button class="main" disabled={!hasUnsavedEdit} onClick={() => void saveWikiEdit()}>저장하기</button>}
                      {f?.itemId && <button onClick={() => h.openBook(f.itemId!)}>자료 펼치기</button>}
                    </div>
                  </div>
                </CurvedGlass>
                <span class="shine" /><span class="shine two" />
                {askBeforeLeaving && (
                  <div class="leave" role="alertdialog" aria-label="고친 내용 저장">
                    <div>
                      <b>고친 내용을 저장할까요?</b>
                      <p>{f?.path} 파일을 고쳤지만 아직 저장하지 않았어요.</p>
                      <button onClick={() => setAskBeforeLeaving(null)}>계속 고치기</button>
                      <button onClick={() => { const next = askBeforeLeaving; setAskBeforeLeaving(null); next(); }}>저장하지 않기</button>
                      <button class="main" onClick={async () => { const next = askBeforeLeaving; if (await saveWikiEdit()) { setAskBeforeLeaving(null); next(); } }}>저장하기</button>
                    </div>
                  </div>
                )}
              </div>
            </div>
            <div class="column">
              <button class="turn" title="글자 색 바꾸기 (호박 · 초록 · 하양)" onClick={() => changeLook({ ink: nextInk })}>
                <span class="knob" style={{ '--turn': `${SCREEN_INKS.indexOf(look.ink) * 90}deg` }} />색
              </button>
              <button class="turn" title="글자 크기 바꾸기 (보통 · 크게)" aria-pressed={look.bigText} onClick={() => changeLook({ bigText: !look.bigText })}>
                <span class="knob" style={{ '--turn': look.bigText ? '90deg' : '0deg' }} />글자
              </button>
              <span key={saves} class={`led ${saves ? 'blink' : ''}`} />
              <PowerButton onPress={() => leaveThen(onClose)} />
            </div>
          </div>
        </div>
        <div class="neck" /><div class="dish" />
        <div class="body shell px">
          <div class="front px">
            <span class="vents" /><span class="label">{folderName}</span>
            <button class={`drive ${driveMoving ? 'out' : ''}`} title="모든 파일을 .zip으로 내보내기" onClick={exportToDisk}><i />내보내기<em>.zip</em></button>
            <button class="drive" title="내보낸 .zip 불러오기" onClick={() => leaveThen(() => importInput.current?.click())}><i />불러오기<em>.zip</em></button>
            <input ref={importInput} type="file" accept=".zip,.json" hidden onChange={(e) => {
              const input = e.target as HTMLInputElement;
              const file = input.files?.[0];
              input.value = '';
              if (file) h.pickImport(file);
            }} />
          </div>
        </div>
      </div>
    </div>
  );
}

/** PC를 켰을 때 첫 화면: 도서관의 저장 상태를 한 줄씩 알림 */
function BootScreen({ lines, calm }: { lines: string[]; calm: boolean }) {
  const [shown, setShown] = useState(calm ? lines.length : 0);
  useEffect(() => {
    if (shown >= lines.length) return;
    const timer = setTimeout(() => setShown(shown + 1), shown === 0 ? 420 : 70); // 처음엔 화면이 켜질 때까지 기다림
    return () => clearTimeout(timer);
  }, [shown]);
  return <div class="boot">{lines.slice(0, shown).map((line, i) => (i === 0 ? <b>{line}{'\n'}</b> : `${line}${i < lines.length - 1 ? '\n' : ''}`))}<span class="cursor" /></div>;
}

/** 글 한 장. 고칠 수 있으면 색 입힌 글 위에 투명한 입력 칸을 똑같이 겹침 (고치면서도 제목 · 이은 자료가 구분되게) */
function Paper({ path, text, onEdit }: { path: string; text: string; onEdit?: (text: string) => void }) {
  return (
    <div class="paper">
      <pre aria-hidden={onEdit ? 'true' : undefined}>
        {MarkdownPainter.paint(text).map((line) => (
          <span class="line" data-number={line.headingNumber}>
            {line.pieces.map((piece) => (piece.kind === 'plain' ? piece.text : <span class={`ink-${piece.kind}`}>{piece.text}</span>))}{'\n'}
          </span>
        ))}
      </pre>
      {onEdit && <textarea spellcheck={false} aria-label={`${path} 고치기`} value={text} onInput={(e) => onEdit((e.target as HTMLTextAreaElement).value)} />}
    </div>
  );
}

/** 불러오기 확인: 지금 도서관을 바꾸므로 되돌릴 수 없음을 알림 */
export function ConfirmImport({ cur, next, onExportFirst, onYes, onClose }: { cur: Library; next: Library; onExportFirst: () => void; onYes: () => void; onClose: () => void }) {
  return (
    <Win title="불러오기" onClose={onClose} tone="err">
      <p>
        「{next.libName}」 백업을 불러올까요? (서가 {next.shelves.length}개 · 자료 {next.items.length}권 · 도장 {next.stamps.length}개
        {next.lastBackupAt ? ` · ${DateMath.shortLabel(next.lastBackupAt)} 내보냄` : ''})
      </p>
      <p>
        <b>지금 도서관(자료 {cur.items.length}권 · 도장 {cur.stamps.length}개)은 이 백업으로 바뀌고 되돌릴 수 없어요.</b> 지금 것도 남기려면 먼저 내보내 두세요.
      </p>
      <div class="actions">
        <button class="btn" onClick={onClose}>그만두기</button>
        <button class="btn" onClick={onExportFirst}>먼저 내보내기</button>
        <button class="btn dng" onClick={onYes}>바꿔서 불러오기</button>
      </div>
    </Win>
  );
}
