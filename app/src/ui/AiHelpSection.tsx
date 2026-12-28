import { useState } from 'preact/hooks';
import { explainAiError } from '../adapters/OpenAiHelper';
import { useSonia } from './SoniaContext';

/**
 * AI 도움 켜고 끄기 (내 OpenAI 키). 웹의 설정 창과 메뉴바 앱의 설정에서 같은 부품을 씁니다 (12/24).
 *
 * AI 도움 켜기는 CLAUDE.md "AI" 규칙을 따릅니다.
 * - 사용자가 자기 키를 넣고, 무엇을 보내는지 확인(체크)해야 켜집니다 (승인).
 * - 켜기 전에 짧은 질문 하나로 키가 맞는지 확인하고, 틀리면 키를 남기지 않습니다.
 * - 키는 넣은 곳(이 브라우저 또는 이 맥의 메뉴바 앱)에만 둡니다. 그래서 두 곳에 따로 넣습니다. 도서관 · 내보내기 · 서버 동기화에 들어가지 않습니다.
 * - 키가 없어도 모든 흐름은 규칙으로 됩니다.
 */
export function AiHelpSection({ keptIn, onChange }: { keptIn: string; onChange: () => void }) {
  const { ai, aiKeys } = useSonia();
  const [keyDraft, setKeyDraft] = useState('');
  const [approved, setApproved] = useState(false);
  const [aiProblem, setAiProblem] = useState<string | null>(null);
  const [aiNotice, setAiNotice] = useState<string | null>(null);
  const [working, setWorking] = useState(false);
  const aiIsOn = ai.isEnabled;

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
      onChange();
    } catch (error) {
      aiKeys.forget(); // 맞지 않는 키는 남기지 않음
      setAiProblem(explainAiError(error));
    } finally {
      setWorking(false);
    }
  };

  const turnAiOff = () => {
    aiKeys.forget();
    setAiNotice(`AI 도움을 끄고 ${keptIn}에서 키를 지웠어요. 사서는 규칙으로 계속 도와요.`);
    onChange();
  };

  return (
    <>
      <div class="sec">AI 도움 (내 OpenAI 키)</div>
      <p>
        지금: <b>{aiIsOn ? '켜짐' : '꺼짐'}</b>. {aiIsOn ? '사서가 링크를 AI로 읽고, 위키 요약 · 사서에게 묻기를 도와요.' : '꺼져 있어도 맡기기 · 오늘의 추천 · 도장은 모두 돼요.'}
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
            <small>키는 {keptIn}에만 저장돼요. 로그인해도 서버로 가지 않고, 내보내기 파일에도 들어가지 않아요. 함께 쓰는 컴퓨터라면 다 쓴 뒤 꺼 주세요.</small>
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
    </>
  );
}
