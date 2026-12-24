import { useState } from 'preact/hooks';
import { explainAiError } from '../adapters/OpenAiHelper';
import { AiHelpSection } from './AiHelpSection';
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
  /** 처음부터 다시 시작 창 열기 (12/24) */
  openStartOver: () => void;
  saveOptions: (changes: Partial<Pick<Library, 'newsWeekday' | 'calmerEffects'>>) => Promise<boolean>;
}

/**
 * 설정 창: 도서관 · 사서 이름, 소식 요일, 연출, AI 도움(AiHelpSection).
 */
export function SettingsWindow({ lib, h, onClose }: { lib: Library; h: SettingsHandlers; onClose: () => void }) {
  const [libName, setLibName] = useState(lib.libName);
  const [librarianName, setLibrarianName] = useState(lib.librarianName);
  const [nameProblem, setNameProblem] = useState<string | null>(null);

  const saveNames = async () => {
    if (!libName.trim() || !librarianName.trim()) return setNameProblem('이름을 비워 둘 수 없어요.');
    setNameProblem(null);
    await h.saveNames(libName.trim(), librarianName.trim());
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

      <AiHelpSection keptIn="이 브라우저" onChange={h.aiChanged} />

      <div class="sec">처음부터 다시 시작</div>
      <p class="cap">도서관을 비우고 이름과 서가를 고르는 첫 화면으로 돌아가요. 누르면 지워지는 것을 먼저 보여 드려요.</p>
      <div class="actions">
        <button class="btn" onClick={h.openStartOver}>처음부터 다시 시작…</button>
      </div>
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
