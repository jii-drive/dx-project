import { ThemeDesign } from '../domain/ThemeDesign';
import type { SceneLand, SceneWeather } from '../domain/model';
import type { Rect } from './MapLayout';
import type { Fill, Prop } from './ShelfThemes';

/**
 * 풍경 테마의 재료 (12/24): 뒤에 펼쳐지는 풍경 · 날씨 · 자연 소품.
 * AI와 만드는 테마가 "눈 오는 산"처럼 바깥 풍경일 때 씁니다. 사무실 · 가게 소품만으로는 풍경을 나타낼 수 없어서 더했습니다.
 * 그리는 법은 ShelfThemes와 같습니다 (1칸 = 지도 1픽셀, 코드로 칠하는 그림).
 */
const O = '#231a12';
const prop = (name: string, w: number, h: number, draw: Prop['draw']): Prop => ({ name, w, h, draw });

/** 세모 잎이 세 겹인 나무. snow면 겹마다 눈이 쌓임 */
const conifer = (name: string, snow: boolean) =>
  prop(name, 17, 26, (F, x, y) => {
    F(x + 7, y + 21, 3, 5, '#5e3a1e');
    for (const [top, rows] of [[0, 4], [5, 6], [12, 8]])
      for (let i = 0; i < rows; i++) {
        const wide = 1 + i * 2 + (top === 0 ? 0 : 2);
        F(x + 8 - (wide - 1) / 2, y + top + i + 1, wide, 1, i > rows - 3 ? '#235238' : '#2f6b48');
        if (snow && i < 3) F(x + 8 - (wide - 1) / 2, y + top + i + 1, wide - i, 1, '#f4f8fc');
      }
  });
/** 둥근 잎 나무 (벚나무 · 단풍나무) */
const roundTree = (name: string, dark: string, light: string) =>
  prop(name, 20, 26, (F, x, y) => {
    F(x + 9, y + 14, 3, 12, '#5e3a1e');
    F(x + 6, y + 13, 3, 2, '#5e3a1e');
    F(x + 3, y + 1, 14, 14, dark);
    F(x, y + 4, 20, 8, dark);
    F(x + 4, y + 2, 7, 4, light);
    F(x + 2, y + 6, 4, 3, light);
    F(x + 12, y + 7, 5, 3, light);
  });

export const SCENERY_PROPS: Prop[] = [
  conifer('전나무', false),
  conifer('눈 덮인 나무', true),
  roundTree('벚나무', '#d987a6', '#f5c3d3'),
  roundTree('단풍나무', '#b5482b', '#e58a3a'),
  prop('눈사람', 14, 20, (F, x, y) => {
    F(x + 2, y + 9, 10, 11, '#f4f8fc');
    F(x + 1, y + 11, 12, 7, '#f4f8fc');
    F(x + 2, y + 18, 10, 2, '#c5d5e4');
    F(x + 4, y + 2, 7, 7, '#f4f8fc');
    F(x + 3, y + 1, 9, 1, O);
    F(x + 5, y - 2, 5, 3, O);
    F(x + 5, y + 4, 1, 1, O);
    F(x + 8, y + 4, 1, 1, O);
    F(x + 7, y + 6, 3, 1, '#e07b2f');
    F(x + 3, y + 9, 8, 2, '#c23b32');
    F(x + 9, y + 10, 2, 5, '#c23b32');
    F(x + 6, y + 13, 1, 1, O);
    F(x + 6, y + 16, 1, 1, O);
  }),
  prop('통나무집', 34, 28, (F, x, y) => {
    for (let i = 0; i < 12; i++) F(x + 17 - Math.round((i + 1) * 1.4), y + i, Math.round((i + 1) * 1.4) * 2, 1, i < 3 ? '#a8543c' : '#8a3f2c');
    F(x + 24, y, 4, 8, '#6a6f78');
    F(x + 3, y + 12, 28, 16, '#8a5a3b');
    for (let i = 0; i < 4; i++) F(x + 3, y + 15 + i * 4, 28, 1, '#6b4423');
    F(x + 14, y + 17, 7, 11, '#4a2c17');
    F(x + 19, y + 22, 1, 1, '#f4c542');
    F(x + 6, y + 16, 5, 5, '#f4c542');
    F(x + 24, y + 16, 5, 5, '#f4c542');
    F(x + 8, y + 16, 1, 5, O);
    F(x + 26, y + 16, 1, 5, O);
  }),
  prop('모닥불', 16, 15, (F, x, y) => {
    F(x + 5, y + 4, 6, 8, '#e07b2f');
    F(x + 7, y, 2, 5, '#e07b2f');
    F(x + 6, y + 7, 4, 5, '#f4c542');
    F(x + 1, y + 11, 14, 2, '#6b4423');
    F(x + 3, y + 13, 10, 2, '#4a2c17');
    F(x, y + 13, 2, 2, '#8a8f98');
    F(x + 14, y + 13, 2, 2, '#8a8f98');
  }),
  prop('텐트', 30, 20, (F, x, y) => {
    for (let i = 0; i < 20; i++) {
      const half = Math.round(i * 0.72) + 1;
      F(x + 15 - half, y + i, half * 2, 1, '#d98a3a');
      F(x + 15 - half, y + i, 2, 1, '#f0b060');
      if (i > 6) F(x + 15 - Math.round((i - 6) * 0.35), y + i, Math.round((i - 6) * 0.35) * 2, 1, '#4a2c17');
    }
  }),
  prop('썰매', 24, 12, (F, x, y) => {
    F(x + 2, y + 3, 18, 3, '#c23b32');
    F(x + 2, y + 3, 18, 1, '#e06a5a');
    F(x + 5, y + 6, 2, 4, '#6b4423');
    F(x + 15, y + 6, 2, 4, '#6b4423');
    F(x, y + 10, 22, 2, '#8a919c');
    F(x + 21, y + 6, 2, 5, '#8a919c');
  }),
  prop('바위', 18, 12, (F, x, y) => {
    F(x + 3, y, 9, 3, '#9aa0a8');
    F(x + 1, y + 3, 14, 5, '#848a93');
    F(x, y + 7, 18, 5, '#6d737c');
    F(x + 4, y + 2, 4, 1, '#bcc1c8');
  }),
  prop('파라솔', 26, 26, (F, x, y) => {
    F(x + 12, y + 8, 2, 18, '#f1e6d0');
    for (let i = 0; i < 9; i++) {
      const half = 4 + i;
      for (let s = 0; s < half * 2; s++) F(x + 13 - half + s, y + i, 1, 1, Math.floor((s * 5) / (half * 2)) % 2 ? '#f6f1e6' : '#d9483b');
    }
  }),
  prop('모래성', 24, 18, (F, x, y) => {
    F(x + 2, y + 9, 20, 9, '#d9b06a');
    for (const tx of [1, 9, 17]) {
      F(x + tx, y + 5, 6, 13, '#e6c484');
      F(x + tx, y + 3, 2, 2, '#e6c484');
      F(x + tx + 4, y + 3, 2, 2, '#e6c484');
    }
    F(x + 10, y + 13, 4, 5, '#8a6a34');
    F(x + 12, y - 2, 1, 6, O);
    F(x + 13, y - 2, 4, 3, '#d9483b');
  }),
  prop('돛단배', 26, 25, (F, x, y) => {
    F(x + 12, y, 1, 18, '#5e3a1e');
    for (let i = 0; i < 15; i++) F(x + 14, y + 1 + i, Math.ceil(i * 0.65) + 1, 1, '#f6f1e6');
    for (let i = 0; i < 11; i++) F(x + 11 - Math.ceil(i * 0.6), y + 5 + i, Math.ceil(i * 0.6) + 1, 1, '#d9483b');
    F(x, y + 18, 26, 3, '#a8703f');
    F(x + 3, y + 21, 20, 3, '#7a4924');
  }),
  prop('선인장', 15, 22, (F, x, y) => {
    F(x + 5, y, 5, 22, '#4c8a4a');
    F(x + 6, y + 1, 1, 20, '#74b06a');
    F(x, y + 6, 3, 7, '#4c8a4a');
    F(x + 2, y + 11, 4, 3, '#4c8a4a');
    F(x + 12, y + 4, 3, 8, '#4c8a4a');
    F(x + 9, y + 10, 4, 3, '#4c8a4a');
    F(x + 6, y - 1, 3, 2, '#e27a9a');
  }),
  prop('가로등', 10, 28, (F, x, y) => {
    F(x + 1, y + 2, 8, 7, '#f4d774');
    F(x + 3, y + 3, 3, 4, '#fff6cf');
    F(x, y, 10, 2, O);
    F(x + 4, y + 9, 2, 17, '#3a3f4a');
    F(x + 2, y + 26, 6, 2, '#3a3f4a');
  }),
  prop('물웅덩이', 24, 9, (F, x, y) => {
    F(x + 3, y, 18, 9, '#5d8fb0');
    F(x, y + 2, 24, 5, '#5d8fb0');
    F(x + 5, y + 2, 7, 1, '#b8dcee');
    F(x + 13, y + 5, 6, 1, '#b8dcee');
  }),
  prop('우산', 20, 20, (F, x, y) => {
    for (let i = 0; i < 8; i++) F(x + 10 - (3 + i), y + 1 + i, (3 + i) * 2, 1, i % 4 === 3 ? '#2f6f9a' : '#3f8fc0');
    F(x + 9, y + 9, 2, 9, O);
    F(x + 6, y + 17, 4, 2, O);
  }),
  prop('로켓', 16, 28, (F, x, y) => {
    F(x + 7, y, 2, 2, '#d9483b');
    F(x + 5, y + 2, 6, 4, '#d9483b');
    F(x + 4, y + 6, 8, 15, '#e8ecf2');
    F(x + 6, y + 9, 4, 4, '#4a90c0');
    F(x, y + 16, 4, 7, '#d9483b');
    F(x + 12, y + 16, 4, 7, '#d9483b');
    F(x + 5, y + 21, 6, 3, '#f4c542');
    F(x + 6, y + 24, 4, 4, '#e07b2f');
  }),
  prop('달 바위', 20, 11, (F, x, y) => {
    F(x + 3, y, 14, 11, '#b9bcc8');
    F(x, y + 4, 20, 7, '#a3a7b5');
    F(x + 5, y + 2, 4, 2, '#8a8e9e');
    F(x + 12, y + 6, 5, 2, '#8a8e9e');
  }),
  prop('망원경', 18, 22, (F, x, y) => {
    F(x + 1, y + 5, 7, 5, '#3f5a8a');
    F(x + 7, y + 3, 6, 5, '#5a7ab0');
    F(x + 12, y + 1, 6, 5, '#f4c542');
    F(x + 8, y + 9, 2, 5, O);
    F(x + 5, y + 13, 2, 9, '#6b4423');
    F(x + 12, y + 13, 2, 9, '#6b4423');
    F(x + 6, y + 13, 7, 2, '#6b4423');
  }),
  prop('버섯', 12, 12, (F, x, y) => {
    F(x + 2, y, 8, 3, '#c9402f');
    F(x, y + 3, 12, 4, '#c9402f');
    F(x + 3, y + 1, 2, 2, '#f6f1e6');
    F(x + 8, y + 3, 2, 2, '#f6f1e6');
    F(x + 4, y + 7, 4, 5, '#f1e6d0');
  }),
  prop('호박', 14, 12, (F, x, y) => {
    F(x + 6, y, 2, 3, '#4c7a3a');
    F(x + 1, y + 3, 12, 9, '#e07b2f');
    F(x, y + 5, 14, 5, '#e07b2f');
    F(x + 4, y + 3, 1, 9, '#b85c1e');
    F(x + 9, y + 3, 1, 9, '#b85c1e');
  }),
  prop('들꽃', 18, 10, (F, x, y) => {
    for (const [dx, color] of [[1, '#f4c542'], [7, '#e27a9a'], [13, '#f6f1e6']] as [number, string][]) {
      F(x + dx + 1, y + 3, 1, 7, '#3f8a42');
      F(x + dx, y + 1, 3, 3, color);
      F(x + dx + 1, y + 2, 1, 1, '#a8703f');
    }
  }),
  prop('고양이', 16, 14, (F, x, y) => {
    F(x + 1, y + 1, 2, 3, '#e0a050');
    F(x + 6, y + 1, 2, 3, '#e0a050');
    F(x + 1, y + 3, 7, 5, '#e0a050');
    F(x + 2, y + 5, 1, 1, O);
    F(x + 6, y + 5, 1, 1, O);
    F(x + 3, y + 8, 10, 6, '#e0a050');
    F(x + 7, y + 8, 1, 3, '#b87830');
    F(x + 10, y + 8, 1, 3, '#b87830');
    F(x + 13, y + 5, 2, 6, '#e0a050');
  }),
];

/** 방 뒤쪽에 펼쳐지는 풍경과 날씨 */
export class SceneryPainter {
  /** 풍경은 보통 벽(24)보다 높게 그려야 산 · 바다로 보임 */
  static readonly height = 42;

  constructor(private readonly F: Fill) {}

  /** 하늘 + 해 · 달 + 풍경. sky · landColor는 테마가 고른 색 */
  paintBackdrop(r: Rect, sky: string, land: SceneLand, landColor: string, weather: SceneWeather) {
    const F = this.F;
    const H = SceneryPainter.height;
    const dark = ThemeDesign.brightness(sky) < 0.35;
    F(r.x, r.y, r.w, H, sky);
    F(r.x, r.y + H - 18, r.w, 18, ThemeDesign.shade(sky, dark ? 0.08 : 0.2));
    const cloudy = weather === 'snow' || weather === 'rain';
    if (land === 'space') this.planet(r.x + r.w - 28, r.y + 8, landColor);
    else if (dark && !cloudy) this.disc(r.x + r.w - 18, r.y + 5, '#f3ecc8');
    else if (!cloudy) this.disc(r.x + r.w - 18, r.y + 5, '#f8d56a');
    const back = ThemeDesign.mix(landColor, sky, 0.45);
    const snowy = weather === 'snow';
    for (let dx = 0; dx < r.w; dx += 2) {
      const w = Math.min(2, r.w - dx);
      const column = (h: number, color: string) => h > 0 && F(r.x + dx, r.y + H - h, w, h, color);
      if (land === 'mountain') {
        const far = SceneryPainter.peak(dx + 20, 54, 32);
        const near = SceneryPainter.peak(dx, 70, 27);
        column(far, back);
        if (snowy && far > 21) F(r.x + dx, r.y + H - far, w, far - 20 + (dx % 4), '#eef4fa');
        column(near, landColor);
        if (snowy && near > 15) F(r.x + dx, r.y + H - near, w, near - 14 + (dx % 4), '#ffffff');
      } else if (land === 'forest') {
        column(12 + SceneryPainter.peak(dx + 6, 14, 16), back);
        const h = 5 + SceneryPainter.peak(dx, 18, 18);
        column(h, landColor);
        if (snowy && h > 13) F(r.x + dx, r.y + H - h, w, 3, '#f4f8fc');
      } else if (land === 'field' || land === 'desert') {
        const swell = land === 'desert' ? 6 : 4;
        column(Math.round(15 + swell * Math.sin(dx / 17)), back);
        const h = Math.round(8 + swell * Math.sin(dx / 23 + 2));
        column(h, landColor);
        if (snowy) F(r.x + dx, r.y + H - h, w, 3, '#f4f8fc');
      } else if (land === 'space') column(Math.round(5 + 2 * Math.sin(dx / 13)), back);
    }
    if (land === 'sea') {
      F(r.x, r.y + H - 17, r.w, 17, landColor);
      for (let i = 0; i < r.w / 9; i++) {
        const x = Math.floor(SceneryPainter.noise(i, 3) * (r.w - 8));
        F(r.x + x, r.y + H - 15 + Math.floor(SceneryPainter.noise(i, 4) * 13), 7, 1, ThemeDesign.shade(landColor, 0.4));
      }
    }
    if (land === 'city')
      for (let dx = 0, i = 0; dx < r.w; i++) {
        const w = Math.min(10 + Math.floor(SceneryPainter.noise(i, 1) * 8), r.w - dx);
        const h = 14 + Math.floor(SceneryPainter.noise(i, 2) * 20);
        F(r.x + dx, r.y + H - h, w, h, i % 2 ? landColor : back);
        for (let wy = 3; wy < h - 3; wy += 5)
          for (let wx = 2; wx < w - 3; wx += 4) if (SceneryPainter.noise(i * 31 + wx, wy) > 0.4) F(r.x + dx + wx, r.y + H - h + wy, 2, 2, dark ? '#f4d774' : '#dbe8f0');
        dx += w;
      }
    F(r.x, r.y + H - 1, r.w, 1, ThemeDesign.shade(landColor, -0.3));
  }

  /** 날씨: 하늘에는 촘촘히, 바닥에는 드문드문 (소품이 잘 보이게) */
  paintWeather(r: Rect, weather: SceneWeather) {
    if (weather === 'none') return;
    const H = SceneryPainter.height;
    const scatter = (top: number, height: number, areaPerDot: number, seed: number, draw: (x: number, y: number, i: number) => void) => {
      const count = Math.floor((r.w * height) / areaPerDot);
      for (let i = 0; i < count; i++) draw(r.x + 1 + Math.floor(SceneryPainter.noise(i, seed) * (r.w - 4)), r.y + top + Math.floor(SceneryPainter.noise(i, seed + 1) * (height - 5)), i);
    };
    const F = this.F;
    if (weather === 'stars') return scatter(0, H - 14, 70, 11, (x, y, i) => F(x, y, i % 5 ? 1 : 2, i % 5 ? 1 : 2, i % 3 ? '#fff6cf' : '#ffffff'));
    if (weather === 'rain') {
      scatter(0, H, 60, 21, (x, y) => F(x, y, 1, 4, '#cfe4f2'));
      return scatter(H, r.h - H, 420, 23, (x, y) => F(x, y, 1, 3, '#cfe4f288'));
    }
    const colors = { snow: ['#ffffff', '#f0f6fc'], petals: ['#f7b9cd', '#fbdce6'], leaves: ['#d9642f', '#e8a23a'] }[weather];
    scatter(0, H, 55, 31, (x, y, i) => F(x, y, i % 3 ? 1 : 2, i % 3 ? 1 : 2, colors[i % 2]));
    scatter(H, r.h - H, 260, 33, (x, y, i) => F(x, y, 2, i % 2 ? 1 : 2, colors[i % 2]));
  }

  private disc(x: number, y: number, color: string) {
    this.F(x + 2, y, 6, 10, color);
    this.F(x, y + 2, 10, 6, color);
    this.F(x + 1, y + 1, 8, 8, color);
  }

  private planet(x: number, y: number, color: string) {
    this.disc(x + 4, y, color);
    this.F(x + 6, y + 2, 4, 2, ThemeDesign.shade(color, 0.35));
    this.F(x, y + 5, 18, 1, '#f1dfb0');
  }

  /** 되풀이되는 세모 봉우리의 높이 */
  private static peak(dx: number, period: number, height: number): number {
    const fromCenter = Math.abs((dx % period) - period / 2);
    return Math.max(0, Math.round(height * (1 - fromCenter / (period / 2))));
  }

  /** 늘 같은 값이 나오는 흩뿌리기 (다시 그려도 눈송이 자리가 바뀌지 않게) */
  private static noise(i: number, seed: number): number {
    const v = Math.sin(i * 127.1 + seed * 311.7) * 43758.5453;
    return v - Math.floor(v);
  }
}
