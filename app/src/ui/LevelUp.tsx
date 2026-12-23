import { SCREEN_TEXT } from '../config';
import type { ShelfLevelUp } from '../domain/GrowthKeeper';
import { Win } from './Win';

/**
 * S06 LEVEL UP (V2): LV은 도장 3개마다 오르고, 평수 구간을 넘으면 방이 넓어집니다.
 * 넓어진 순간은 따로 크게 알려 줍니다. 지도에서 방이 커지고 옆 방이 밀려나는 것을 사용자가 알아차리게 하려고요.
 */
export function LevelUp({ shelfName, change, onClose }: { shelfName: string; change: ShelfLevelUp; onClose: () => void }) {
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
        <div class="actions" style={{ justifyContent: 'center' }}>
          <button class="btn pri" onClick={onClose}>계속하기</button>
        </div>
      </div>
    </Win>
  );
}
