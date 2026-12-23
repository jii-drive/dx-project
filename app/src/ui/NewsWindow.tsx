import { useEffect, useRef, useState } from 'preact/hooks';
import { SCREEN_TEXT } from '../config';
import { DateMath } from '../domain/DateMath';
import type { LibraryNewsReport } from '../domain/LibraryNews';
import type { Library } from '../domain/model';
import { KoreanText } from './KoreanText';
import type { LibraryMap } from './LibraryMap';
import { Win } from './Win';

export interface NewsHandlers {
  storeShelf: (shelfId: string) => void;
  keepWatching: (itemId: string) => void;
  release: (itemId: string) => void;
  openShelf: (shelfId: string) => void;
}

/**
 * S11 도서관 소식 (12/23 V2): 읽기만 해도 되는 일주일 요약.
 * 위에서 아래로: 한 줄 요약 → 지난주 · 이번 주 지도 → 서가별 변화 → 불 꺼진 서가 → 오래 남은 새로운 도서.
 * 지도 비교가 효능감의 중심이라 가장 위쪽 가까이에 크게 둡니다. 소식을 보는 일에는 도장을 주지 않습니다.
 */
export function NewsWindow({ lib, report, map, h, onClose }: { lib: Library; report: LibraryNewsReport; map: LibraryMap; h: NewsHandlers; onClose: () => void }) {
  const [leftAsIs, setLeftAsIs] = useState<string[]>([]);
  const grown = report.shelves.filter((shelf) => shelf.levelAfter > shelf.levelBefore || shelf.isNew);
  const period = report.span === 'week' ? `${DateMath.shortLabel(report.from)} ~ ${DateMath.shortLabel(report.to)}` : `${DateMath.shortLabel(report.from)} ~ 오늘`;
  const darkShelves = report.darkShelves.filter((shelf) => !leftAsIs.includes(shelf.shelfId));
  const summary = report.quietWeek
    ? '조용한 한 주였어요. 서가는 그대로 기다리고 있어요.'
    : [report.tasksDone && `해낸 일 ${report.tasksDone}`, report.itemsFinished && `다 해낸 자료 ${report.itemsFinished}`, report.absorbed && `습득 ${report.absorbed}`]
        .filter(Boolean)
        .join(' · ') + ` · 도장 +${report.stamps}`;

  return (
    <Win title={`도서관 소식 — ${period}`} onClose={onClose} wide>
      <p class="newsline">
        <b>{report.span === 'week' ? '지난 한 주' : '이번 주 지금까지'}</b> {summary}
      </p>

      <div class="newsmaps">
        <figure>
          <MiniMap lib={report.libraryBefore} map={map} highlight={[]} />
          <figcaption>{report.span === 'week' ? '지난주' : '이번 주 시작'} ({DateMath.shortLabel(report.from)})</figcaption>
        </figure>
        <figure>
          <MiniMap lib={report.libraryAfter} map={map} highlight={grown.map((shelf) => shelf.shelfId)} />
          <figcaption>{report.span === 'week' ? '이번 주' : '지금'} ({DateMath.shortLabel(report.to)}){grown.length ? ' · 노란 테두리가 자란 서가' : ''}</figcaption>
        </figure>
      </div>

      {report.shelves.length > 0 && (
        <>
          <div class="sec">서가별 변화</div>
          <ul class="newsshelves">
            {report.shelves.map((shelf) => (
              <li>
                <button class="linkish" onClick={() => h.openShelf(shelf.shelfId)}>{shelf.name}</button>{' '}
                {shelf.isNew ? <span class="tag">새로 들임</span> : null}{' '}
                {shelf.levelAfter > shelf.levelBefore ? (
                  <span>
                    LV.{shelf.levelBefore} → <b>LV.{shelf.levelAfter}</b>
                  </span>
                ) : (
                  <span>LV.{shelf.levelAfter}</span>
                )}
                {shelf.sizeAfter > shelf.sizeBefore && <span> · <b>{shelf.sizeAfter + 1}평 {SCREEN_TEXT.shelfSizeNames[Math.min(shelf.sizeAfter, SCREEN_TEXT.shelfSizeNames.length - 1)]}</b>으로 넓어짐</span>}
                {shelf.stampsThisWeek > 0 && <span class="plus"> 도장 +{shelf.stampsThisWeek}</span>}
              </li>
            ))}
          </ul>
        </>
      )}

      {darkShelves.length > 0 && (
        <>
          <div class="sec">불 꺼진 서가</div>
          {darkShelves.map((shelf) => (
            <div class="newsrow">
              <p>
                "{withSubject(shelf.name)} {shelf.daysQuiet}일째 조용해서 불을 꺼 두었어요. 창고에 보관해 둘까요? 도장과 LV은 그대로예요."
              </p>
              <div class="actions">
                <button class="btn sm" onClick={() => setLeftAsIs([...leftAsIs, shelf.shelfId])}>그대로 둘게요</button>
                <button class="btn sm pri" onClick={() => h.storeShelf(shelf.shelfId)}>창고에 보관하기</button>
              </div>
            </div>
          ))}
        </>
      )}

      <div class="sec">오래 남은 {SCREEN_TEXT.newBooks}</div>
      {report.longWaiting.length ? (
        report.longWaiting.map((item) => (
          <div class="newsrow">
            <p>
              <span class="cap">
                {item.shelfName ? KoreanText.shelfTagFromName(item.shelfName) : SCREEN_TEXT.unassignedShelf} · {DateMath.shortLabel(item.addedAt)} 맡김{item.skips ? ` · ${item.skips}번 넘김` : ''}
              </span>
              <br />
              「{item.title}」 아직 볼 거예요?
            </p>
            <div class="actions">
              <button class="btn sm" onClick={() => h.release(item.itemId)}>방출하기</button>
              <button class="btn sm pri" onClick={() => h.keepWatching(item.itemId)}>볼게요</button>
            </div>
          </div>
        ))
      ) : (
        <div class="state">
          <b>✓ 오래 남은 책이 없어요</b>
          <p>{SCREEN_TEXT.newBooks}를 잘 챙기고 계세요.</p>
        </div>
      )}
      <p class="cap">소식은 매주 {weekdayName(lib)}에 와요. 요일은 설정에서 바꿀 수 있어요.</p>
    </Win>
  );
}

const WEEKDAY_NAMES = ['일요일', '월요일', '화요일', '수요일', '목요일', '금요일', '토요일'];
function weekdayName(lib: Library): string {
  return WEEKDAY_NAMES[lib.newsWeekday ?? DateMath.weekdayOf(lib.createdAt)];
}
export { WEEKDAY_NAMES };

function withSubject(name: string): string {
  return KoreanText.withParticle(name, '은', '는');
}

/** 작은 지도: 지도와 같은 그림을 1칸 = 1픽셀로 그리고, 자란 서가에 노란 테두리 */
function MiniMap({ lib, map, highlight }: { lib: Library; map: LibraryMap; highlight: string[] }) {
  const canvas = useRef<HTMLCanvasElement>(null);
  const width = map.width(lib);
  const height = map.height(lib);
  useEffect(() => {
    const ctx = canvas.current?.getContext('2d');
    if (!ctx) return;
    ctx.imageSmoothingEnabled = false;
    map.paint(ctx, lib);
    const rooms = map.layout(lib).rooms;
    ctx.strokeStyle = '#f4c542';
    ctx.lineWidth = 3;
    for (const shelfId of highlight) {
      const r = rooms.get(shelfId);
      if (r) ctx.strokeRect(r.x - 2, r.y - 2, r.w + 4, r.h + 4);
    }
  }, [lib, map, highlight.join(',')]);
  return <canvas ref={canvas} width={width} height={height} class="minimap" />;
}
