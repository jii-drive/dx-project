import { useEffect, useState } from 'preact/hooks';
import type { SyncStatus } from '../services/LibrarySync';
import { useSonia } from './SoniaContext';
import { Win } from './Win';

/** 동기화 상태를 화면에 이어 주는 hook (상태가 바뀌면 다시 그림) */
export function useSyncStatus(): SyncStatus {
  const { sync } = useSonia();
  const [status, setStatus] = useState(sync.status);
  useEffect(() => sync.onStatusChange(setStatus), [sync]);
  return status;
}

/**
 * 로그인 전 동의 (12/23 기획자 결정, docs/grip T3).
 * 서버에 도서관 전체가 저장된다는 데 체크해야 Google 로그인 단추가 켜집니다. 안내 문서는 /privacy.html.
 * 처음 쓸 때 화면(Onboard)과 계정 창 두 곳에서 같은 부품을 씁니다.
 */
export function SignInWithConsent({ buttonLabel, onSignIn, disabled }: { buttonLabel: string; onSignIn: () => void; disabled?: boolean }) {
  const [agreed, setAgreed] = useState(false);
  return (
    <div class="consent">
      <label>
        <input type="checkbox" checked={agreed} onChange={(e) => setAgreed(e.currentTarget.checked)} /> 내 도서관(자료 제목 · 링크 · 메모 · 위키 · 도장)과 Google 계정 정보(이메일 · 이름 · 프로필 사진)를 서버에 저장하는 데 동의해요.{' '}
        <a href="/privacy.html" target="_blank" rel="noopener">개인정보 처리 안내</a>
      </label>
      <button class="btn pri" disabled={!agreed || disabled} onClick={onSignIn}>
        {buttonLabel}
      </button>
    </div>
  );
}

/** 시각을 "오후 3:12"처럼 짧게 */
function shortTime(timestamp: number): string {
  return new Date(timestamp).toLocaleTimeString('ko-KR', { hour: 'numeric', minute: '2-digit' });
}

/** 머리띠(HUD)의 계정 단추: 지금 상태를 한 낱말로 보여 주고, 누르면 계정 창 */
export function AccountButton({ onOpen }: { onOpen: () => void }) {
  const status = useSyncStatus();
  if (status.kind === 'unavailable') return null; // 서버 설정이 없으면 로그인 자체를 숨김
  const label: Record<Exclude<SyncStatus['kind'], 'unavailable'>, string> = {
    signedOut: '로그인',
    syncing: '맞추는 중…',
    upToDate: '동기화됨',
    waitingToRetry: '연결 대기',
    appIsOutdated: '새로고침 필요',
    differentAccountLinked: '계정 확인 필요',
    firstSignInChoiceNeeded: '합칠지 확인',
  };
  return (
    <button class={`btn sm ${status.kind === 'waitingToRetry' || status.kind === 'appIsOutdated' || status.kind === 'differentAccountLinked' || status.kind === 'firstSignInChoiceNeeded' ? 'acc' : ''}`} onClick={onOpen} title="계정 · 동기화">
      {label[status.kind]}
    </button>
  );
}

/** 오래 켜 둔 창이 옛 코드일 때. 큰 창과 작은 창 맨 위에 띄움 (12/24) */
export function OutdatedNotice() {
  if (useSyncStatus().kind !== 'appIsOutdated') return null;
  return (
    <div class="backup" role="alert">
      <span>소냐가 새로워졌어요. 새로고침해야 계정의 도서관과 다시 맞출 수 있어요.</span>
      <button class="btn sm pri" onClick={() => location.reload()}>새로고침</button>
    </div>
  );
}

type AccountStep = 'main' | 'signOut' | 'signOutUnsent' | 'deleteAccount';

/**
 * 계정 창: 로그인 전에는 "무엇이 서버에 가는지" 알리고 Google 로그인,
 * 로그인 뒤에는 동기화 상태 · 지금 맞추기 · 로그아웃(이 브라우저의 사본을 지움) · 계정 지우기.
 */
export function AccountWindow({ onExportFirst, onClose }: { onExportFirst: () => void; onClose: () => void }) {
  const { sync } = useSonia();
  const status = useSyncStatus();
  const [step, setStep] = useState<AccountStep>('main');
  const [problem, setProblem] = useState('');
  const [working, setWorking] = useState(false);

  /** 버튼 하나의 일을 하는 동안 다른 버튼을 막고, 실패하면 이유를 보여 줌 */
  const doWork = async (work: () => Promise<void>, closeAfter = false) => {
    setWorking(true);
    setProblem('');
    try {
      await work();
      if (closeAfter) onClose();
    } catch (error) {
      setProblem(error instanceof Error ? error.message : String(error));
    } finally {
      setWorking(false);
    }
  };

  if (status.kind === 'unavailable') return null;

  if (status.kind === 'signedOut')
    return (
      <Win title="로그인 (선택)" onClose={onClose}>
        <p>로그인하지 않아도 지금처럼 이 브라우저에서 모두 쓸 수 있어요.</p>
        <p>Google로 로그인하면 도서관을 계정에 저장하고, 다른 브라우저 · 컴퓨터 · 메뉴바 앱에서도 같은 도서관을 열 수 있어요. 브라우저 데이터를 지워도 잃지 않아요.</p>
        <div class="sec">서버에 가는 것</div>
        <ul>
          <li>도서관 전체: 서가 · 자료(제목 · 링크 · 메모 · 할 일) · 위키 · 도장 · 오늘의 추천 상태</li>
          <li>Google 계정의 이메일 (내 도서관을 찾는 데만 씀) · 이름 · 프로필 사진 주소 (로그인할 때 함께 저장되고, 쓰지 않음)</li>
        </ul>
        <p class="cap">OpenAI API 키는 로그인해도 이 브라우저에만 있고 서버에 가지 않아요. 계정은 언제든 지울 수 있고, 지우면 서버의 도서관도 함께 지워져요.</p>
        {problem && <p class="ferr">! {problem}</p>}
        <SignInWithConsent buttonLabel="Google로 로그인" disabled={working} onSignIn={() => doWork(() => sync.signInWithGoogle())} />
        <div class="actions">
          <button class="btn" onClick={onClose}>나중에</button>
        </div>
      </Win>
    );

  if (status.kind === 'firstSignInChoiceNeeded')
    return (
      <Win title="어느 도서관을 쓸까요?" onClose={onClose}>
        <p>
          이 브라우저에 책 {status.itemsOnThisDevice}권, 계정(<b>{status.account.email ?? 'Google 계정'}</b>)에 책 {status.itemsInAccount}권이 있어요.
          아직 아무것도 바꾸지 않았어요.
        </p>
        <ul>
          <li><b>계정 것 쓰기</b>: 이 브라우저의 도서관은 버려요. 먼저 내보내 두면 나중에 불러올 수 있어요.</li>
          <li><b>이 브라우저 것 올리기</b>: 계정에 있던 도서관을 버리고 이 브라우저 것으로 바꿔요. 되돌릴 수 없어요.</li>
        </ul>
        {problem && <p class="ferr">! {problem}</p>}
        <div class="actions">
          <button class="btn" onClick={onExportFirst}>먼저 내보내기</button>
          <button class="btn" disabled={working} onClick={() => doWork(() => sync.continueFirstSignIn('uploadThisDevice'), true)}>이 브라우저 것 올리기</button>
          <button class="btn pri" disabled={working} onClick={() => doWork(() => sync.continueFirstSignIn('useAccountLibrary'), true)}>계정 것 쓰기</button>
        </div>
      </Win>
    );

  if (status.kind === 'differentAccountLinked')
    return (
      <Win title="다른 계정의 도서관이 있어요" onClose={onClose} tone="err">
        <p>
          이 브라우저의 도서관은 다른 Google 계정과 이어져 있어요. 지금 로그인한 계정은 <b>{status.account.email ?? '이 계정'}</b>이에요.
        </p>
        <p>두 도서관을 섞지 않으려고 아직 아무것도 바꾸지 않았어요. 어떻게 할까요?</p>
        <ul>
          <li><b>이 계정의 도서관 열기</b>: 이 브라우저의 도서관을 지금 계정의 도서관으로 바꿔요. 지금 도서관은 원래 계정의 서버에 남아 있어요.</li>
          <li><b>로그아웃</b>: 지금 도서관을 로그인 없이 계속 써요.</li>
        </ul>
        {problem && <p class="ferr">! {problem}</p>}
        <div class="actions">
          <button class="btn" onClick={onExportFirst}>먼저 내보내기</button>
          <button class="btn" disabled={working} onClick={() => doWork(() => sync.signOut({ keepLibraryOnThisDevice: true }), true)}>로그아웃</button>
          <button class="btn pri" disabled={working} onClick={() => doWork(() => sync.openAccountLibraryInsteadOfThisDevice(), true)}>이 계정의 도서관 열기</button>
        </div>
      </Win>
    );

  const account = status.account;

  /** 못 올린 고침이 있으면 지우기 전에 먼저 알림 */
  const signOut = async () => {
    if (!(await sync.uploadEverythingBeforeSignOut())) return setStep('signOutUnsent');
    await sync.signOut();
    location.reload();
  };

  if (step === 'signOut')
    return (
      <Win title="로그아웃" onClose={onClose}>
        <p>로그아웃하면 이 브라우저에 둔 도서관 사본을 지우고 첫 화면으로 돌아가요. 도서관은 계정에 그대로 있어서, 다시 로그인하면 이어서 쓸 수 있어요.</p>
        <p class="cap">이 브라우저에 넣은 AI 키는 남아요. 함께 쓰는 컴퓨터라면 설정의 AI 도움에서 먼저 꺼 주세요.</p>
        {problem && <p class="ferr">! {problem}</p>}
        <div class="actions">
          <button class="btn" onClick={() => setStep('main')}>그만두기</button>
          <button class="btn pri" disabled={working} onClick={() => doWork(signOut)}>{working ? '올리는 중…' : '로그아웃'}</button>
        </div>
      </Win>
    );

  if (step === 'signOutUnsent')
    return (
      <Win title="아직 올리지 못한 내용이 있어요" onClose={onClose} tone="err">
        <p>서버에 닿지 않아서, 이 브라우저에서 마지막으로 고친 내용이 계정에 없을 수 있어요. 지금 로그아웃하면 <b>그 내용은 사라져요.</b></p>
        {problem && <p class="ferr">! {problem}</p>}
        <div class="actions">
          <button class="btn dng" disabled={working} onClick={() => doWork(() => sync.signOut().then(() => location.reload()))}>그래도 로그아웃</button>
          <button class="btn" onClick={onExportFirst}>먼저 내보내기</button>
          <button class="btn pri" disabled={working} onClick={() => doWork(signOut)}>다시 올려 보기</button>
        </div>
      </Win>
    );

  if (step === 'deleteAccount')
    return (
      <Win title="계정 지우기" onClose={onClose} tone="err">
        <p>
          <b>{account.email ?? '이 계정'}</b>과 서버의 도서관을 지울까요? <b>되돌릴 수 없어요.</b>
        </p>
        <p>이 브라우저의 도서관은 남아서 로그인 없이 계속 쓸 수 있어요. 다른 기기에 남은 사본도 그대로예요.</p>
        {problem && <p class="ferr">! {problem}</p>}
        <div class="actions">
          <button class="btn" onClick={() => setStep('main')}>그만두기</button>
          <button class="btn" onClick={onExportFirst}>먼저 내보내기</button>
          <button class="btn dng" disabled={working} onClick={() => doWork(() => sync.deleteAccount(), true)}>계정 지우기</button>
        </div>
      </Win>
    );

  return (
    <Win title="계정 · 동기화" onClose={onClose}>
      <div class="meta">
        <span>{account.email ?? 'Google 계정'}</span>
        <span>
          {status.kind === 'syncing' && '서버와 맞추는 중이에요…'}
          {status.kind === 'upToDate' && `${shortTime(status.lastSyncedAt)}에 맞췄어요`}
          {status.kind === 'appIsOutdated' && '새로고침해 주세요'}
          {status.kind === 'waitingToRetry' && '서버에 닿지 않아요'}
        </span>
      </div>
      {status.kind === 'waitingToRetry' && (
        <p class="cap">
          인터넷이 끊겼거나 서버가 쉬는 중이에요. 고친 내용은 이 브라우저에 두었다가, 다시 이어지면 계정에 올릴게요. ({status.reason})
        </p>
      )}
      <p class="cap">도서관은 계정에 저장돼요. 고친 내용은 잠시 뒤 자동으로 올라가고, 같은 계정으로 로그인한 곳은 모두 같은 도서관을 보여 줘요.</p>
      {problem && <p class="ferr">! {problem}</p>}
      <div class="actions">
        <button class="btn" onClick={() => setStep('deleteAccount')}>계정 지우기</button>
        <button class="btn" onClick={() => setStep('signOut')}>로그아웃</button>
        <button class="btn pri" disabled={working || status.kind === 'syncing'} onClick={() => doWork(() => sync.syncNow())}>지금 맞추기</button>
      </div>
    </Win>
  );
}
