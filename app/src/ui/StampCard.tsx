import { SCREEN_TEXT } from '../config';
import { useState } from 'preact/hooks';
import type { Library, StampKind } from '../domain/model';
import { useSonia } from './SoniaContext';

/** 도장 종류별 모양 · 뜻 (프로토타입 v2와 같은 그림) */
const STAMP_LOOK: Record<StampKind, { css: string; label: string; icon: string }> = {
  big: { css: 'B', label: '큰 도장 (링크 · 자료의 할 일)', icon: '<path d="M1 1h6v6H1z" fill="none" stroke="currentColor"/><path d="M2 3h4M2 5h3" stroke="currentColor"/>' },
  small: { css: 'S', label: '작은 도장 (메모로 쓴 할 일)', icon: '<path d="M2 6l4-4 1 1-4 4H2z" fill="currentColor"/>' },
  done: { css: 'D', label: '다 해냄 도장 (책 한 권 완료)', icon: '<path d="M4 0l1 3h3L5.5 5l1 3L4 6.2 1.5 8l1-3L0 3h3z" fill="currentColor"/>' },
  absorb: { css: 'K', label: '습득 도장 (지식 습득)', icon: '<path d="M0 1h3l1 1 1-1h3v6H5l-1 1-1-1H0z" fill="currentColor"/>' },
};

function StampMark({ kind, small }: { kind: StampKind; small?: boolean }) {
  const look = STAMP_LOOK[kind];
  return (
    <span class={`st ${look.css}`} title={look.label} style={small ? { width: '18px', height: '18px', flex: 'none' } : undefined}>
      <svg viewBox="0 0 8 8" dangerouslySetInnerHTML={{ __html: look.icon }} />
    </span>
  );
}

/**
 * 대출 카드 · 도장판 (프로토타입 v2의 오른쪽 아래 패널).
 * 서가를 골라 그 서가에 찍힌 도장을 칸에 채워 보여 주고, 다음 단계까지 몇 개 남았는지 알려 줍니다.
 * 칸은 최소 10칸, 도장이 늘면 5칸씩 늘어납니다 (줄어드는 표현은 두지 않음).
 */
export function StampCard({ lib }: { lib: Library }) {
  const { growth } = useSonia();
  const firstPlaced = lib.shelves.find((shelf) => !shelf.stored) ?? lib.shelves[0];
  const [chosenShelfId, setChosenShelfId] = useState<string | null>(null);
  const shelf = lib.shelves.find((s) => s.id === chosenShelfId) ?? firstPlaced;
  if (!shelf) return null;
  const stamps = growth.stampsOnShelf(lib, shelf.id);
  const stage = growth.shelfStageFor(stamps.length);
  const nextAt = growth.stampsNeededForNextShelfStage(stamps.length);
  const slotCount = Math.max(10, Math.ceil(stamps.length / 5) * 5);

  return (
    <section class="panel paper">
      <h3>
        대출 카드 · 도장판 <span class="sk">STAMPS: {stamps.length}</span>
      </h3>
      <div class="sel" role="group" aria-label="서가 고르기">
        {lib.shelves.map((s) => (
          <button key={s.id} aria-pressed={s.id === shelf.id} onClick={() => setChosenShelfId(s.id)}>
            {s.name}
            {s.stored ? ' (창고)' : ''}
          </button>
        ))}
      </div>
      <div class="board">
        {Array.from({ length: slotCount }, (_, index) =>
          index < stamps.length ? <StampMark key={stamps[index].id} kind={stamps[index].kind} /> : <span key={index} class="st">{index + 1}</span>,
        )}
      </div>
      <div class="legend">
        {(Object.keys(STAMP_LOOK) as StampKind[]).map((kind) => (
          <span key={kind}>
            <StampMark kind={kind} small />
            {STAMP_LOOK[kind].label}
          </span>
        ))}
      </div>
      <div class="next">
        <span>
          {!stamps.length
            ? '아직 도장이 없어요. 할 일 하나를 해내거나 지식 하나를 습득하면 첫 도장이 찍혀요'
            : nextAt !== undefined
              ? `도장 ${nextAt - stamps.length}개 더 모으면 LV.${stage + 2} ${SCREEN_TEXT.shelfStageNames[stage + 1]}`
              : '가장 큰 단계예요. 더 커지면 서가 나누기를 제안해요'}
        </span>
        <span class="sk">LV.{stage + 1}</span>
      </div>
    </section>
  );
}
