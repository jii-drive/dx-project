import { SCREEN_TEXT } from '../config';
import { Win } from './Win';

/** S06 LEVEL UP */
export function LevelUp({ shelfName, from, to, onClose }: { shelfName: string; from: number; to: number; onClose: () => void }) {
  return (
    <Win title="LEVEL UP" onClose={onClose}>
      <div class="levelup">
        <div class="big">LEVEL UP</div>
        <p>{shelfName}에 책이 쌓였어요</p>
        <p class="stage">
          {SCREEN_TEXT.shelfStageNames[from]} → <b>{SCREEN_TEXT.shelfStageNames[to]}</b>
        </p>
        <p class="cap">LV.{from + 1} → LV.{to + 1}</p>
        <div class="actions" style={{ justifyContent: 'center' }}>
          <button class="btn pri" onClick={onClose}>계속하기</button>
        </div>
      </div>
    </Win>
  );
}
