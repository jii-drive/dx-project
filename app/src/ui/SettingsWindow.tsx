import { useState } from 'preact/hooks';
import { explainAiError } from '../adapters/OpenAiHelper';
import { DateMath } from '../domain/DateMath';
import type { Library } from '../domain/model';
import { WEEKDAY_NAMES } from './NewsWindow';
import { useSonia } from './SoniaContext';
import { Win } from './Win';

export interface SettingsHandlers {
  /** 도서관 · 사서 이름 저장. 실패하면 false */
  saveNames: (libName: string, librarianName: string) => Promise<boolean>;
  /** AI 도움이 켜지거나 꺼졌을 때 화면을 다시 그리게 함 */
  aiChanged: () => void;
  /** 도서관 소식 요일 · 연출 줄이기 저장 (12/23). 실패하면 false */
  saveOptions: (changes: Partial<Pick<Library, 'newsWeekday' | 'calmerEffects'>>) => Promise<boolean>;
}

/**
 * 설정 창: 도서관 · 사서 이름, AI 도움(내 OpenAI 키).
 *
 * AI 도움 켜기는 CLAUDE.md "AI" 규칙을 따릅니다.
 * - 사용자가 자기 키를 넣고, 무엇을 보내는지 확인(체크)해야 켜집니다 (승인).
 * - 켜기 전에 짧은 질문 하나로 키가 맞는지 확인하고, 틀리면 키를 남기지 않습니다.
 * - 키는 이 브라우저에만 둡니다. 도서관 · 내보내기 · 서버 동기화에 들어가지 않습니다.
 * - 키가 없어도 모든 흐름은 규칙으로 됩니다.
 */
export function SettingsWindow({ lib, h, onClose }: { lib: Library; h: SettingsHandlers; onClose: () => void }) {
  const { ai, aiKeys } = useSonia();
  const [libName, setLibName] = useState(lib.libName);
  const [librarianName, setLibrarianName] = useState(lib.librarianName);
  const [nameProblem, setNameProblem] = useState<string | null>(null);
  const [keyDraft, setKeyDraft] = useState('');
  const [approved, setApproved] = useState(false);
  const [aiProblem, setAiProblem] = useState<string | null>(null);
  const [aiNotice, setAiNotice] = useState<string | null>(null);
  const [working, setWorking] = useState(false);
  const aiIsOn = ai.isEnabled;

  const saveNames = async () => {
    if (!libName.trim() || !librarianName.trim()) return setNameProblem('이름을 비워 둘 수 없어요.');
    setNameProblem(null);
    if (await h.saveNames(libName.trim(), librarianName.trim())) setAiNotice(null);
  };

  const turnAiOn = async () => {
    const key = keyDraft.trim();
    if (!/^sk-/.test(key)) return setAiProblem('OpenAI 키는 sk- 로 시작해요.');
    setWorking(true);
    setAiProblem(null);
    aiKeys.save(key);
    try {
      await ai.checkConnection();
      setKeyDraft('');
      setAiNotice('AI 도움을 켰어요. 이제 링크를 맡기면 사서가 AI로 읽어요.');
      h.aiChanged();
    } catch (error) {
      aiKeys.forget(); // 맞지 않는 키는 남기지 않음
      setAiProblem(explainAiError(error));
    } finally {
      setWorking(false);
    }
  };

  const turnAiOff = () => {
    aiKeys.forget();
    setAiNotice('AI 도움을 끄고 이 브라우저에서 키를 지웠어요. 사서는 규칙으로 계속 도와요.');
    h.aiChanged();
  };

  return (
    <Win title="설정" onClose={onClose}>
      <div class="sec">이름</div>
      <div class={`field ${nameProblem ? 'bad' : ''}`}>
        <label for="set-lib">도서관 이름</label>
        <input id="set-lib" value={libName} maxLength={20} onInput={(e) => setLibName(e.currentTarget.value)} />
      </div>
      <div class={`field ${nameProblem ? 'bad' : ''}`}>
        <label for="set-librarian">사서 이름</label>
        <input id="set-librarian" value={librarianName} maxLength={12} onInput={(e) => setLibrarianName(e.currentTarget.value)} />
        <small>서가 이름은 서가를 누른 뒤 서가 설정에서 바꿔요.</small>
      </div>
      {nameProblem && <p class="ferr">! {nameProblem}</p>}
      <div class="actions">
        <button class="btn pri" disabled={libName === lib.libName && librarianName === lib.librarianName} onClick={saveNames}>
          이름 저장
        </button>
      </div>

      <div class="sec">도서관 소식</div>
      <div class="field">
        <label for="set-news-day">소식이 오는 요일</label>
        <select
          id="set-news-day"
          value={String(lib.newsWeekday ?? DateMath.weekdayOf(lib.createdAt))}
          onChange={(e) => void h.saveOptions({ newsWeekday: Number(e.currentTarget.value) })}
        >
          {WEEKDAY_NAMES.map((name, day) => (
            <option value={String(day)}>
              {name}
              {lib.newsWeekday === undefined && day === DateMath.weekdayOf(lib.createdAt) ? ' (도서관을 처음 연 요일)' : ''}
            </option>
          ))}
        </select>
        <small>
          일주일에 한 번, 이 요일에 사서가 지난 7일의 도서관 소식(해낸 일 · 자란 서가 · 지난주와 이번 주 지도 · 오래 남은 책)을 알려 드려요.
          처음에는 도서관을 처음 연 날의 요일로 정해져 있고, 바꾸면 다음 소식부터 새 요일로 와요. 소식은 오른쪽 "도서관 소식 보기"에서 언제든 열 수 있어요.
        </small>
      </div>

      <div class="sec">연출</div>
      <label class="consent">
        <span>
          <input type="checkbox" checked={Boolean(lib.calmerEffects)} onChange={(e) => void h.saveOptions({ calmerEffects: e.currentTarget.checked })} /> 연출 줄이기
        </span>
      </label>
      <p class="cap">켜면 LV이 오를 때 지도에서 방을 비추고 새 소품이 내려앉는 연출 없이, LEVEL UP 창만 바로 떠요. 기기에서 "동작 줄이기"를 켜 두었으면 이 설정과 상관없이 연출을 줄여요.</p>

      <div class="sec">AI 도움 (내 OpenAI 키)</div>
      <p>
        지금: <b>{aiIsOn ? '켜짐' : '꺼짐'}</b>. {aiIsOn ? '사서가 링크를 AI로 읽고, 위키 요약 · 사서에게 묻기를 도와요.' : '꺼져 있어도 맡기기 · 오늘 추천 · 도장은 모두 돼요.'}
      </p>
      <p class="cap">
        켜면 맡긴 링크의 페이지를 소냐 중계가 열어 제목 · 설명 · 본문 앞부분을 읽어요(저장하지 않음).
        OpenAI로 보내는 것: 그 페이지 내용과 링크 주소 · 서가 이름, 위키에 기록할 자료의 제목과 할 일, 사서에게 묻기의 질문과 후보 제목.
        메모는 갈래나 꽂을 곳을 "사서가 정하기"로 두었을 때만 본문(앞 2,000자)을 보내요. 위키 전체 · 이메일은 보내지 않아요. 요금은 키 주인의 OpenAI 계정에 붙어요.
      </p>
      {aiIsOn ? (
        <div class="actions">
          <button class="btn" onClick={turnAiOff}>AI 도움 끄기 (키 지우기)</button>
        </div>
      ) : (
        <>
          <div class={`field ${aiProblem ? 'bad' : ''}`}>
            <label for="set-key">OpenAI API 키</label>
            <input id="set-key" type="password" autoComplete="off" spellcheck={false} value={keyDraft} placeholder="sk-…" onInput={(e) => (setKeyDraft(e.currentTarget.value), setAiProblem(null))} />
            <small>키는 이 브라우저에만 저장돼요. 로그인해도 서버로 가지 않고, 내보내기 파일에도 들어가지 않아요. 함께 쓰는 컴퓨터라면 다 쓴 뒤 꺼 주세요.</small>
          </div>
          <label class="consent">
            <span>
              <input type="checkbox" checked={approved} onChange={(e) => setApproved(e.currentTarget.checked)} /> 위에 적힌 것을 OpenAI로 보내는 데 동의해요.
            </span>
          </label>
          {aiProblem && <p class="ferr">! {aiProblem}</p>}
          <div class="actions">
            <button class="btn pri" disabled={!approved || !keyDraft.trim() || working} onClick={turnAiOn}>
              {working ? '확인하는 중…' : '연결 확인하고 켜기'}
            </button>
          </div>
        </>
      )}
      {aiNotice && <p role="status">{aiNotice}</p>}
    </Win>
  );
}

/**
 * 사서에게 묻기 (AI 도움이 켜져 있을 때만).
 * 사용자의 질문과 새로운 도서 후보의 제목만 보내고, 사서가 하나를 골라 이유와 함께 알려 줍니다.
 */
export function AskLibrarianWindow({
  librarianName,
  candidates,
  onAnswer,
  onClose,
}: {
  librarianName: string;
  candidates: { key: string; label: string }[];
  onAnswer: (key: string, why: string) => void;
  onClose: () => void;
}) {
  const { ai } = useSonia();
  const [question, setQuestion] = useState('');
  const [problem, setProblem] = useState<string | null>(null);
  const [working, setWorking] = useState(false);

  const ask = async () => {
    const q = question.trim() || '지금 뭐부터 하면 좋을까요?';
    setWorking(true);
    setProblem(null);
    try {
      const answer = await ai.pickOne(q, candidates);
      onAnswer(answer.key, answer.why);
    } catch (error) {
      setProblem(explainAiError(error));
    } finally {
      setWorking(false);
    }
  };

  return (
    <Win title={`${librarianName}에게 묻기`} onClose={onClose}>
      {candidates.length ? (
        <>
          <div class={`field ${problem ? 'bad' : ''}`}>
            <label for="ask-q">무엇이 궁금하세요?</label>
            <input id="ask-q" value={question} maxLength={100} placeholder="예: 30분 있어요. 뭐부터 할까요?" onInput={(e) => setQuestion(e.currentTarget.value)} onKeyDown={(e) => e.key === 'Enter' && !working && ask()} />
            <small>질문과 새로운 도서 {candidates.length}권의 제목만 OpenAI로 보내요.</small>
          </div>
          {problem && <p class="ferr">! {problem}</p>}
          <div class="actions">
            <button class="btn pri" disabled={working} onClick={ask}>
              {working ? '사서가 고르는 중…' : '골라 줘요'}
            </button>
          </div>
        </>
      ) : (
        <div class="state">
          <b>고를 책이 없어요</b>
          <p>새로운 도서가 비어 있어요. 링크를 맡기면 그 가운데서 골라 드릴게요.</p>
        </div>
      )}
    </Win>
  );
}
