import { useMemo, useState } from 'preact/hooks';
import { KoreanText } from './KoreanText';
import { SCREEN_TEXT } from '../config';
import { DateMath } from '../domain/DateMath';
import type { Library } from '../domain/model';
import { useSyncStatus } from './AccountWindow';
import { useSonia } from './SoniaContext';
import { Win } from './Win';

export interface FolderHandlers {
  openBook: (itemId: string) => void;
  saveWiki: (shelfId: string, text: string) => Promise<boolean>;
  exportNow: () => void;
  pickImport: (file: File) => void;
}

/**
 * S10 소냐 폴더: 내 마크다운 파일 보기 · 서가 위키 고치기 · 내보내기 · 불러오기.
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
  /** 저장할지 묻는 중이면, 답한 뒤 할 일 (닫기 또는 다른 파일 열기) */
  const [askBeforeLeaving, setAskBeforeLeaving] = useState<null | (() => void)>(null);
  const f = files.find((x) => x.path === sel);
  const hasUnsavedEdit = edit !== null && edit !== savedText;

  const openFile = (path: string) => {
    const file = files.find((x) => x.path === path);
    setSel(path);
    setEdit(file?.shelfId ? file.text : null);
    setSavedText(file?.shelfId ? file.text : '');
  };
  /** 저장하지 않은 고침이 있으면 먼저 묻고, 없으면 바로 함 */
  const leaveThen = (next: () => void) => (hasUnsavedEdit ? setAskBeforeLeaving(() => next) : next());
  const saveWikiEdit = async () => {
    if (!f?.shelfId || edit === null) return false;
    const saved = await h.saveWiki(f.shelfId, edit);
    if (saved) setSavedText(edit);
    return saved;
  };
  const groups = new Map<string, typeof files>();
  for (const x of files) {
    const top = x.path.startsWith('창고/') ? '창고' : x.path.split('/')[0];
    groups.set(top, [...(groups.get(top) ?? []), x]);
  }
  const order = [...groups.keys()].sort((a, b) => (a === SCREEN_TEXT.newBooks ? -1 : b === SCREEN_TEXT.newBooks ? 1 : a === '창고' ? 1 : b === '창고' ? -1 : a.localeCompare(b, 'ko')));

  return (
    <Win title={`${KoreanText.folderNameOf(lib)} — 파일 ${files.length}개`} onClose={() => leaveThen(onClose)} wide="folder">
      <div class="meta">
        <span>{lib.lastBackupAt ? `마지막 내보내기 ${DateMath.shortLabel(lib.lastBackupAt)}` : '아직 내보낸 적 없어요'}</span>
        <span>
          {syncStatus.kind === 'upToDate' || syncStatus.kind === 'syncing'
            ? '이 브라우저와 내 계정(서버)에 함께 저장돼요. 파일로도 가끔 내보내 두면 더 안전해요.'
            : '이 브라우저 안에 저장돼요. 브라우저 데이터를 지우면 사라지니 가끔 내보내 두세요.'}
        </span>
      </div>
      <div class="actions" style={{ justifyContent: 'flex-start' }}>
        <button class="btn pri" onClick={h.exportNow}>내보내기 (.zip)</button>
        <label class="btn">
          불러오기
          <input type="file" accept=".zip,.json" hidden onChange={(e) => {
            const input = e.target as HTMLInputElement;
            const file = input.files?.[0];
            input.value = '';
            if (file) h.pickImport(file);
          }} />
        </label>
      </div>
      <div class="folder">
        <nav class="tree" aria-label="소냐 폴더 파일">
          {order.map((g) => (
            <div>
              <div class="sec">▸ {g}/</div>
              {groups.get(g)!.map((x) => (
                <button class={`file ${x.path === sel ? 'on' : ''}`} aria-current={x.path === sel} onClick={() => x.path !== sel && leaveThen(() => openFile(x.path))}>
                  {x.path.split('/').slice(1).join('/')}
                </button>
              ))}
            </div>
          ))}
        </nav>
        <section class="doc">
          {!f ? (
            <div class="state">
              <b>파일을 골라 보세요</b>
              <p>서가는 폴더, 자료는 마크다운 파일이에요. 내보내면 Obsidian 같은 다른 앱에서도 그대로 열 수 있어요.</p>
            </div>
          ) : edit !== null ? (
            <>
              <div class="cap">{f.path}{hasUnsavedEdit ? ' · 고친 내용 저장 안 됨' : ''}</div>
              <textarea class="wiki-ed" aria-label={`${f.path} 고치기`} value={edit} onInput={(e) => setEdit((e.target as HTMLTextAreaElement).value)} />
              <div class="actions">
                <button class="btn pri" disabled={!hasUnsavedEdit} onClick={() => void saveWikiEdit()}>저장하기</button>
              </div>
            </>
          ) : (
            <>
              <div class="cap">{f.path}</div>
              <pre class="wiki">{f.text}</pre>
              <div class="actions">
                {f.itemId && <button class="btn" onClick={() => h.openBook(f.itemId!)}>자료 펼치기</button>}
              </div>
              {f.itemId && <p class="cap">자료 파일은 자료 펼치기에서 고쳐요. 폴더를 연결해 직접 고치는 건 다음 단계예요.</p>}
            </>
          )}
        </section>
      </div>
      {askBeforeLeaving && (
        <div class="askleave" role="alertdialog" aria-label="고친 내용 저장">
          <div class="state">
            <b>고친 내용을 저장할까요?</b>
            <p>{f?.path} 파일을 고쳤지만 아직 저장하지 않았어요.</p>
            <div class="actions">
              <button class="btn" onClick={() => setAskBeforeLeaving(null)}>계속 고치기</button>
              <button class="btn" onClick={() => { const next = askBeforeLeaving; setAskBeforeLeaving(null); next(); }}>저장하지 않기</button>
              <button class="btn pri" onClick={async () => { const next = askBeforeLeaving; if (await saveWikiEdit()) { setAskBeforeLeaving(null); next(); } }}>저장하기</button>
            </div>
          </div>
        </div>
      )}
    </Win>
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
