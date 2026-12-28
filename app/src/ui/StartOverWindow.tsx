import { KoreanText } from './KoreanText';
import { useState } from 'preact/hooks';
import { SaveOfferMemory } from '../adapters/SaveOfferMemory';
import type { Library } from '../domain/model';
import { useSyncStatus } from './AccountWindow';
import { useSonia } from './SoniaContext';
import { Win } from './Win';

/**
 * 처음부터 다시 시작 (12/24): 도서관을 비우고 온보딩부터.
 * 되돌릴 수 없는 일이라 무엇이 사라지는지 숫자로 보여 주고, 내보내기를 권하고, 체크해야 단추가 켜집니다.
 */
export function StartOverWindow({ lib, onExportFirst, onClose }: { lib: Library; onExportFirst: () => void; onClose: () => void }) {
  const { sync } = useSonia();
  const status = useSyncStatus();
  const [understood, setUnderstood] = useState(false);
  const [working, setWorking] = useState(false);
  const [problem, setProblem] = useState('');
  const account = 'account' in status ? status.account : null;

  const startOver = async () => {
    setWorking(true);
    setProblem('');
    try {
      await sync.startOver();
      SaveOfferMemory.forget();
      // 화면을 처음부터 다시 엶: AI가 읽던 중이던 옛 책이 새 도서관에 들어오지 않게
      location.reload();
    } catch (error) {
      setProblem(`비우지 못했어요. ${error instanceof Error ? error.message : String(error)}`);
      setWorking(false);
    }
  };

  return (
    <Win title="처음부터 다시 시작" onClose={onClose} tone="err">
      <p>
        <b>{lib.libName}</b>의 책 {lib.items.length}권 · 서가 {lib.shelves.length}개 · 도장 {lib.stamps.length}개와 위키를 모두 지우고, 이름과 서가를 고르는 첫 화면으로 돌아가요. <b>되돌릴 수 없어요.</b>
      </p>
      <ul>
        {account ? (
          <li>이 브라우저와 계정(<b>{account.email ?? 'Google 계정'}</b>)의 도서관이 함께 비워져요. 같은 계정을 쓰는 다른 브라우저와 메뉴바 앱도 새 도서관을 따라가요.</li>
        ) : (
          <li>이 브라우저의 도서관만 비워져요. 계정에 저장한 도서관도 비우려면 먼저 로그인해 주세요.</li>
        )}
        <li>남는 것: {account ? '로그인, ' : ''}이 브라우저에 넣은 AI 키, 전에 내보낸 파일.</li>
      </ul>
      <p class="cap">나중에 다시 볼지도 모른다면 먼저 내보내 주세요. {KoreanText.folderNameOf(lib)}의 "불러오기"로 되살릴 수 있어요.</p>
      <label class="consent">
        <span>
          <input type="checkbox" checked={understood} onChange={(e) => setUnderstood(e.currentTarget.checked)} /> 되돌릴 수 없다는 것을 알았어요
        </span>
      </label>
      {problem && <p class="ferr">! {problem}</p>}
      <div class="actions">
        <button class="btn" disabled={working} onClick={onClose}>그만두기</button>
        <button class="btn" disabled={working} onClick={onExportFirst}>먼저 내보내기</button>
        <button class="btn dng" disabled={!understood || working} onClick={startOver}>{working ? '비우는 중…' : '비우고 다시 시작'}</button>
      </div>
    </Win>
  );
}
