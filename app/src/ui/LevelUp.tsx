import { useEffect, useRef } from 'preact/hooks';
import { SCREEN_TEXT } from '../config';
import type { ShelfLevelUp } from '../domain/GrowthKeeper';
import type { Prop } from './ShelfThemes';
import { Win } from './Win';

/** LEVEL UP 창에 보여 줄 새 소품 하나 */
export interface AddedPropView {
  prop: Prop;
  /** 지도에 놓였는지 (방이 좁으면 넓어질 때 놓임) */
  placed: boolean;
}

/**
 * S06 LEVEL UP (V2): LV은 도장 3개마다 오르고, 평수 구간을 넘으면 방이 넓어집니다.
 * 넓어진 순간은 따로 크게 알려 줍니다. 지도에서 방이 커지고 옆 방이 밀려나는 것을 사용자가 알아차리게 하려고요.
 * 12/23: 지도 연출(방 비추기 · 소품 내려앉기)이 끝난 뒤 뜨고, 새로 생긴 소품을 크게 보여 줍니다.
 */
export function LevelUp({ shelfName, change, addedProps, stampsToNextProp, onClose }: {
  shelfName: string;
  change: ShelfLevelUp;
  addedProps: AddedPropView[];
  stampsToNextProp: number;
  onClose: () => void;
}) {
  const grew = change.toSize > change.fromSize;
  const sizeName = (size: number) => `${size + 1}평 ${SCREEN_TEXT.shelfSizeNames[Math.min(size, SCREEN_TEXT.shelfSizeNames.length - 1)]}`;
  return (
    <Win title="LEVEL UP" onClose={onClose}>
      <div class="levelup">
        <div class="big">{grew ? 'ROOM UP' : 'LEVEL UP'}</div>
        <p>{grew ? `${shelfName}가 넓어졌어요! 지도에서 커진 방을 확인해 보세요` : `${shelfName}에 책이 쌓였어요`}</p>
        <p class="lvchange">
          LV.{change.fromLevel} → <b>LV.{change.toLevel}</b>
        </p>
        {grew && (
          <p class="lvchange">
            {sizeName(change.fromSize)} → <b>{sizeName(change.toSize)}</b>
          </p>
        )}
        {addedProps.length > 0 && (
          <div class="newprops">
            {addedProps.map(({ prop, placed }) => (
              <figure>
                <PropPicture prop={prop} />
                <figcaption>
                  새 소품: <b>{prop.name}</b>
                  {!placed && <small>방이 넓어지면 놓여요</small>}
                </figcaption>
              </figure>
            ))}
          </div>
        )}
        <p class="cap">다음 소품까지 도장 {stampsToNextProp}개</p>
        <div class="actions" style={{ justifyContent: 'center' }}>
          <button class="btn pri" onClick={onClose}>계속하기</button>
        </div>
      </div>
    </Win>
  );
}

/** 소품 그림을 4배로 크게 (지도와 같은 픽셀 그림을 그대로 씀) */
function PropPicture({ prop }: { prop: Prop }) {
  const canvas = useRef<HTMLCanvasElement>(null);
  const zoom = 4;
  useEffect(() => {
    const ctx = canvas.current?.getContext('2d');
    if (!ctx) return;
    ctx.clearRect(0, 0, prop.w * zoom, prop.h * zoom);
    prop.draw((x, y, w, h, color) => {
      ctx.fillStyle = color;
      ctx.fillRect(Math.floor(x) * zoom, Math.floor(y) * zoom, w * zoom, h * zoom);
    }, 0, 0);
  }, [prop]);
  return <canvas ref={canvas} width={prop.w * zoom} height={prop.h * zoom} aria-label={prop.name} />;
}
