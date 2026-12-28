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
 * 창고에 보관한 서가는 보여 주지 않습니다 (12/28 기획자 요청: 치워 둔 것은 눈앞에서도 치움).
 * 도장은 그대로 있고, 서가를 다시 배치하면 카드도 다시 나옵니다.
 */
export function StampCard({ lib }: { lib: Library }) {
  const { growth, shelfRooms } = useSonia();
  const placedShelves = shelfRooms.shelvesOnMap(lib);
  const [chosenShelfId, setChosenShelfId] = useState<string | null>(null);
  const shelf = placedShelves.find((s) => s.id === chosenShelfId) ?? placedShelves[0];
  // 서가를 모두 창고에 넣었을 때: 패널이 사라지면 놀라므로 까닭을 알림
  if (!shelf)
    return (
      <section class="panel paper">
        <h3>대출 이력</h3>
        <div class="state">
          <b>지도에 나와 있는 서가가 없어요</b>
          <p>창고의 서가를 다시 배치하면 도장이 그대로 보여요.</p>
        </div>
      </section>
    );
  const stamps = growth.stampsOnShelf(lib, shelf.id);
  const level = growth.shelfLevelFor(stamps.length);
  const nextSize = growth.nextShelfSize(stamps.length);
  // 도장 종이 한 장 = 10칸 (12/23 기획자 결정). 10개를 모으면 새 종이로 넘어가므로 11개째는 새 종이의 첫 칸만 찹니다.
  // 패널 크기가 도장 수에 따라 늘지 않게 칸 수는 늘 10입니다.
  const slotsPerCard = 10;
  const onThisCard = stamps.length === 0 ? 0 : ((stamps.length - 1) % slotsPerCard) + 1;
  const stampsOnThisCard = stamps.slice(stamps.length - onThisCard);
  const cardNumber = Math.max(1, Math.ceil(stamps.length / slotsPerCard));

  return (
    <section class="panel paper">
      <h3>
        {/* 제목은 짧게: 도장 10개마다 새 카드 (12/23 기획자 요청, 첫 카드부터 번호를 보여 줌) */}
        대출 이력 · {cardNumber}번째 카드 <span class="sk">STAMPS: {stamps.length}</span>
      </h3>
      <div class="sel" role="group" aria-label="서가 고르기">
        {placedShelves.map((s) => (
          <button key={s.id} aria-pressed={s.id === shelf.id} onClick={() => setChosenShelfId(s.id)}>
            {s.name}
          </button>
        ))}
      </div>
      <div class="board">
        {Array.from({ length: slotsPerCard }, (_, index) =>
          index < onThisCard ? <StampMark key={stampsOnThisCard[index].id} kind={stampsOnThisCard[index].kind} /> : <span key={index} class="st">{index + 1}</span>,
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
            : `도장 ${growth.stampsToNextShelfLevel(stamps.length)}개 더 모으면 LV.${level + 1}` +
              (nextSize ? ` · ${nextSize.stampsLeft}개 더 모으면 ${nextSize.size + 1}평으로 넓어져요` : ' · 가장 넓은 방이에요')}
        </span>
        <span class="sk">LV.{level}</span>
      </div>
    </section>
  );
}
