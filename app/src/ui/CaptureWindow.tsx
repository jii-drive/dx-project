import { useEffect, useRef, useState } from 'preact/hooks';
import { SCREEN_TEXT } from '../config';
import type { Branch, Library } from '../domain/model';
import { useSonia } from './SoniaContext';

export type CaptureSubmit =
  | { k: 'link'; link: string }
  | { k: 'bulk'; text: string }
  | { k: 'memo'; text: string; branch?: Branch; shelfId?: string | null };

/** S02 소냐에게 맡기기 */
export function CaptureWindow({
  lib,
  initial,
  onSubmit,
  onClose,
}: {
  lib: Library;
  initial?: { tab: 'link' | 'memo'; text: string; err?: string };
  onSubmit: (s: CaptureSubmit) => void;
  onClose: () => void;
}) {
  const { handOff, ai } = useSonia();
  const [tab, setTab] = useState<'link' | 'memo'>(initial?.tab ?? 'link');
  const [link, setLink] = useState(initial?.tab === 'link' ? initial.text : '');
  const [memo, setMemo] = useState(initial?.tab === 'memo' ? initial.text : '');
  const [branch, setBranch] = useState<'' | Branch>('');
  const [shelfId, setShelfId] = useState('');
  const [err, setErr] = useState<{ m: string; alt?: boolean } | null>(initial?.err ? { m: initial.err } : null);
  const first = useRef<HTMLTextAreaElement>(null);

  useEffect(() => {
    first.current?.focus();
    const k = (e: KeyboardEvent) => e.key === 'Escape' && onClose();
    addEventListener('keydown', k);
    return () => removeEventListener('keydown', k);
  }, [tab, onClose]);

  const asMemo = () => {
    setMemo(link);
    setErr(null);
    setTab('memo');
  };

  const submit = () => {
    if (tab === 'link') {
      const input = handOff.understandLinkBox(link);
      if (input.kind === 'empty') return setErr({ m: '링크를 넣어 주세요.' });
      if (input.kind === 'notALink') return setErr({ m: '링크 모양이 아니에요 (https:// 로 시작하는 주소). 메모로 맡길까요?', alt: true });
      return onSubmit(input.kind === 'manyLines' ? { k: 'bulk', text: link } : { k: 'link', link: input.link });
    }
    if (!memo.trim()) return setErr({ m: '메모를 적어 주세요.' });
    onSubmit({ k: 'memo', text: memo, branch: branch || undefined, shelfId: shelfId === '' ? undefined : shelfId === 'none' ? null : shelfId });
  };

  return (
    <div class="veil" onClick={(e) => e.target === e.currentTarget && onClose()}>
      <div class="win" role="dialog" aria-label="소냐에게 맡기기">
        <div class="tb">
          <span>소냐에게 맡기기</span>
          <button class="btn sm" onClick={onClose} aria-label="닫기">닫기 ✕</button>
        </div>
        <div class="bd">
          <div class="tabs" role="tablist">
            {(['link', 'memo'] as const).map((t) => (
              <button role="tab" aria-selected={tab === t} class="btn sm" onClick={() => (setTab(t), setErr(null))}>
                {t === 'link' ? '링크 넣기' : '메모 쓰기'}
              </button>
            ))}
          </div>
          {tab === 'link' ? (
            <div class={`field ${err ? 'bad' : ''}`}>
              <label for="cap-link">링크</label>
              <textarea id="cap-link" ref={first} rows={3} value={link} placeholder="https://… 여러 줄이면 한꺼번에 맡겨요" onInput={(e) => (setLink(e.currentTarget.value), setErr(null))} />
              <small>크롬 주소창의 링크를 지도 위 사서에게 끌어 놓아도 돼요. 카카오톡 '나에게 보내기'에 쌓인 링크를 통째로 붙여 넣어도 돼요.</small>
            </div>
          ) : (
            <>
              <div class={`field ${err ? 'bad' : ''}`}>
                <label for="cap-memo">메모</label>
                <textarea id="cap-memo" ref={first} rows={5} value={memo} placeholder={'- 이력서 고치기\n- 포트폴리오 첫 장 다시 쓰기'} onInput={(e) => (setMemo(e.currentTarget.value), setErr(null))} />
                <small>
                  {/* 메모 읽기 (12/23 기획자 결정): 사서가 정하기 + AI 도움일 때만 메모 본문이 AI로 감. 그 사실을 맡기기 전에 알림 */}
                  {ai.isEnabled && (!branch || !shelfId)
                    ? '"사서가 정하기"로 두면 사서가 메모(앞 2,000자)를 AI로 읽고 갈래 · 서가를 정해요. 큰 할 일은 단계로 나눠 보완하고, 원문은 내 메모에 남겨요.'
                    : '여러 줄 할 일은 줄마다 할 일 하나가 돼요.'}
                </small>
              </div>
              <div class="row2">
                <label class="field">
                  갈래
                  <select value={branch} onChange={(e) => setBranch(e.currentTarget.value as '' | Branch)}>
                    <option value="">사서가 정하기</option>
                    <option value="todo">{SCREEN_TEXT.branchNames.todo}</option>
                    <option value="know">{SCREEN_TEXT.branchNames.know}</option>
                  </select>
                </label>
                <label class="field">
                  꽂을 곳
                  <select value={shelfId} onChange={(e) => setShelfId(e.currentTarget.value)}>
                    <option value="">사서가 정하기</option>
                    {lib.shelves.map((s) => (
                      <option value={s.id}>{s.name}{s.stored ? ' (창고)' : ''}</option>
                    ))}
                    <option value="none">서가 미정</option>
                  </select>
                </label>
              </div>
            </>
          )}
          {err && (
            <p class="ferr">
              ! {err.m} {err.alt && <button class="btn sm" onClick={asMemo}>메모로 맡기기</button>}
            </p>
          )}
          <div class="actions">
            <button class="btn" onClick={onClose}>그만두기</button>
            <button class="btn pri" onClick={submit}>맡기기</button>
          </div>
        </div>
      </div>
    </div>
  );
}
