import { useState } from 'preact/hooks';
import { SCREEN_TEXT, SONIA_SETTINGS, SHELF_KINDS, SHELF_KINDS_TO_OFFER } from '../config';
import type { NewLibraryChoices } from '../domain/LibraryFactory';
import { SignInWithConsent, useSyncStatus } from './AccountWindow';
import { useSonia } from './SoniaContext';

/**
 * S09 처음 쓸 때: 도서관 · 사서 이름과 서가 고르기.
 * 로그인을 쓸 수 있으면 "다른 기기에서 쓰던 도서관 불러오기"(Google 로그인)도 보여 줍니다.
 * AI 키 · 옮겨 오기는 다음 단계.
 */
export function Onboard({ onDone }: { onDone: (choices: NewLibraryChoices) => void }) {
  const { sync } = useSonia();
  const syncStatus = useSyncStatus();
  const [libName, setLib] = useState('');
  const [son, setSon] = useState('');
  const [kinds, setKinds] = useState<string[]>([]);
  const [err, setErr] = useState('');

  const toggle = (k: string) => {
    setErr('');
    setKinds((cur) => {
      if (cur.includes(k)) return cur.filter((x) => x !== k);
      if (cur.length >= SONIA_SETTINGS.maxShelvesAtStart) {
        setErr(`${SONIA_SETTINGS.maxShelvesAtStart}개까지 고를 수 있어요. 나머지는 나중에 빈 방에 들일 수 있어요.`);
        return cur;
      }
      return [...cur, k];
    });
  };
  const submit = () => {
    if (!kinds.length) return setErr('하나 이상 골라 주세요. 맡긴 자료를 꽂을 서가예요.');
    onDone({ libName: libName.trim() || undefined, librarianName: son.trim() || undefined, shelfKinds: kinds });
  };

  return (
    <div class="card">
      <h2>어서 오세요, 도서관을 열어 볼게요</h2>
      <div class="field">
        <label for="lib">도서관 이름</label>
        <input id="lib" value={libName} placeholder={SCREEN_TEXT.defaultLibraryName} onInput={(e) => setLib(e.currentTarget.value)} />
      </div>
      <div class="field">
        <label for="son">사서 이름</label>
        <input id="son" value={son} placeholder={SCREEN_TEXT.defaultLibrarianName} onInput={(e) => setSon(e.currentTarget.value)} />
        <small>비워 두면 기본 이름을 써요. 나중에 바꿀 수 있어요.</small>
      </div>
      <p style={{ margin: '4px 0 8px' }}>관리하고 싶은 카테고리를 골라주세요 (최대 {SONIA_SETTINGS.maxShelvesAtStart}항목)</p>
      <div class="picks">
        {SHELF_KINDS_TO_OFFER.map((k) => [k, SHELF_KINDS[k]] as const).map(([k, v]) => (
          <button class="btn" aria-pressed={kinds.includes(k)} onClick={() => toggle(k)}>
            {v.pickLabel}
          </button>
        ))}
      </div>
      {err && <p class="ferr">! {err}</p>}
      <button class="btn pri" onClick={submit}>
        도서관 열기
      </button>
      {'account' in syncStatus && <p class="cap" style={{ marginTop: '12px' }}>{syncStatus.account.email ?? 'Google 계정'}으로 로그인되어 있어요. 새 도서관은 이 계정에 저장돼요.</p>}
      {syncStatus.kind === 'signedOut' && (
        <div style={{ marginTop: '16px' }}>
          <p class="cap">다른 기기에서 쓰던 도서관이 있나요? Google로 로그인하면 불러올 수 있어요.</p>
          <SignInWithConsent buttonLabel="Google로 로그인해 불러오기" onSignIn={() => void sync.signInWithGoogle()} />
        </div>
      )}
    </div>
  );
}
