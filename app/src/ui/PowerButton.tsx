/** 전원 아이콘 (7칸 픽셀) */
const POWER_SIGN = ['...#...', '.#.#.#.', '#..#..#', '#..#..#', '#.....#', '.#...#.', '..###..'];
const GRID = 19;

interface Dot { x: number; y: number; color: string }

/** 동그랗게 파인 자리(ring)와 튀어나온 단추(cap)를 한 칸씩 칠함. 빛은 왼쪽 위에서 옴 */
const { ring, cap } = (() => {
  const ring: Dot[] = [];
  const cap: Dot[] = [];
  const middle = (GRID - 1) / 2;
  for (let y = 0; y < GRID; y++) {
    for (let x = 0; x < GRID; x++) {
      const far = Math.hypot(x - middle, y - middle);
      const slope = x - middle + (y - middle); // 음수면 왼쪽 위, 양수면 오른쪽 아래
      const lit = (upperLeft: string, between: string, lowerRight: string) => (slope < -3 ? upperLeft : slope > 3 ? lowerRight : between);
      if (far > 9.4) continue;
      if (far > 7.5) ring.push({ x, y, color: lit('#8d7a5e', '#b5a283', '#efe3cf') });
      else if (far > 6.5) ring.push({ x, y, color: '#392e26' });
      else cap.push({ x, y, color: far > 5.4 ? lit('#fff8ea', '#dfd0b7', '#b09c7c') : '#dfd0b7' });
    }
  }
  return { ring, cap };
})();

const Dots = ({ dots }: { dots: Dot[] }) => <>{dots.map((d) => <rect x={d.x} y={d.y} width="1" height="1" fill={d.color} />)}</>;

/** PC 전원 단추 = 창 닫기. 그림만으로는 "닫기"인지 모를 수 있어 올리면 바로 말풍선을 보여 줌 (12/24 기획자 결정) */
export function PowerButton({ onPress }: { onPress: () => void }) {
  return (
    <button class="power" aria-label="닫기" onClick={onPress}>
      <svg viewBox={`0 0 ${GRID} ${GRID}`} width="57" height="57" shape-rendering="crispEdges" aria-hidden="true">
        <Dots dots={ring} />
        <g class="cap">
          <Dots dots={cap} />
          <g class="sign">
            {POWER_SIGN.flatMap((row, y) => [...row].map((dot, x) => dot === '#' && <rect x={x + 6} y={y + 6} width="1" height="1" />))}
          </g>
        </g>
      </svg>
      <span class="tip" aria-hidden="true">닫기 ✕</span>
    </button>
  );
}
