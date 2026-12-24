import type { CustomTheme, FloorPattern, SceneLand, SceneWeather, ThemeScene } from './model';
import { SceneWords } from './SceneWords';

/** AI가 고를 수 있는 소품 이름 목록 */
export interface PropCatalog {
  wall: string[];
  floor: string[];
}

/**
 * AI가 만든 서가 테마를 검사하고 다듬습니다 (12/24, 순수 코드).
 *
 * AI는 그림이나 코드를 주지 않고 "색 · 바닥 · 풍경 · 날씨 · 이미 있는 소품 이름"만 고릅니다.
 * 그래서 어떤 답이 와도 픽셀 크기와 그림체가 다른 방과 같고, 여기서 이름과 색만 확인하면 안전합니다.
 * - 목록에 없는 소품은 버림. 남은 것이 너무 적으면 실패 (null)
 * - 색이 #rrggbb가 아니면 실패
 * - 풍경 · 날씨는 AI가 빠뜨렸어도 적은 말(wish)에 있으면 채움 (SceneWords)
 * - 눈 · 풀 · 모래 · 물 바닥의 색이 엉뚱하면 알맞은 색으로 (파란 눈밭이 되지 않게)
 * - 벽과 바닥이 너무 비슷하면 바닥을 어둡게 하거나 밝게 해서 방의 모양이 보이게 함
 */
export class ThemeDesign {
  static readonly minContrast = 0.12;

  private static readonly lands: SceneLand[] = ['mountain', 'sea', 'forest', 'city', 'field', 'desert', 'space'];
  private static readonly weathers: SceneWeather[] = ['none', 'snow', 'rain', 'stars', 'petals', 'leaves'];
  private static readonly landColors: Record<SceneLand, string> = {
    mountain: '#5f7488', sea: '#3a7ca5', forest: '#3d6b4c', city: '#4a5268', field: '#7fa05a', desert: '#d0a45f', space: '#8a78b8',
  };
  /** 바깥 땅: 색이 그 땅다운지 보는 법과, 아닐 때 쓸 색 */
  private static readonly grounds: Partial<Record<FloorPattern, { color: string; fits: (r: number, g: number, b: number) => boolean }>> = {
    snow: { color: '#e3ebf3', fits: (r, g, b) => Math.min(r, g, b) > 195 },
    grass: { color: '#7c9c58', fits: (r, g, b) => g > r && g > b },
    sand: { color: '#dcc08a', fits: (r, g, b) => r >= g && g > b && r > 150 },
    water: { color: '#5a94b8', fits: (r, _g, b) => b > r + 20 },
  };

  static check(answer: Record<string, unknown>, catalog: PropCatalog, wish = ''): CustomTheme | null {
    const color = (key: string) => (typeof answer[key] === 'string' && /^#[0-9a-f]{6}$/i.test(answer[key] as string) ? (answer[key] as string).toLowerCase() : null);
    const names = (key: string, allowed: string[], max: number) =>
      Array.isArray(answer[key]) ? (answer[key] as unknown[]).filter((n): n is string => typeof n === 'string' && allowed.includes(n)).slice(0, max) : [];
    let wall = color('wall');
    const wallTrim = color('wallTrim');
    let floorA = color('floorA');
    let floorB = color('floorB');
    const wallProps = names('wallProps', catalog.wall, 4);
    const floorProps = names('floorProps', catalog.floor, 8);
    const label = typeof answer.label === 'string' ? answer.label.trim().slice(0, 14) : '';
    if (!label || !wall || !wallTrim || !floorA || !floorB || new Set(floorProps).size < 3) return null;
    const scene = ThemeDesign.sceneOf(answer, wish, color('landColor'));
    if (scene) return ThemeDesign.outdoors({ label, wall, wallTrim, floorA, floorB, floorProps }, scene, answer.floorPattern, wish);
    if (wallProps.length < 1) return null;
    if (ThemeDesign.difference(wall, floorA) < ThemeDesign.minContrast) {
      const amount = ThemeDesign.brightness(wall) > 0.4 ? -0.35 : 0.35;
      floorA = ThemeDesign.shade(floorA, amount);
      floorB = ThemeDesign.shade(floorB, amount);
    }
    // 바닥 무늬는 은은해야 소품이 잘 보임: 두 색이 너무 다르거나 같으면 floorA에서 살짝만 어둡게
    const pattern = ThemeDesign.difference(floorA, floorB);
    if (pattern > 0.15 || pattern < 0.01) floorB = ThemeDesign.shade(floorA, ThemeDesign.brightness(floorA) > 0.15 ? -0.1 : 0.12);
    const floorPattern = (['planks', 'tiles', 'carpet'] as const).find((p) => p === answer.floorPattern) ?? 'planks';
    return { label, wall, wallTrim, floorA, floorB, floorPattern, wallProps, floorProps };
  }

  /** AI가 "이건 못 나타냈어요"라고 알려 준 것 (화면에 그대로 말해 줌) */
  static missing(answer: Record<string, unknown>): string[] {
    return Array.isArray(answer.missing) ? answer.missing.filter((m): m is string => typeof m === 'string' && !!m.trim()).map((m) => m.trim().slice(0, 16)).slice(0, 3) : [];
  }

  /** 풍경 정하기: AI가 고른 것 → 적은 말에 있는 것 차례. 날씨만 있으면 들판에 내리게 함 */
  private static sceneOf(answer: Record<string, unknown>, wish: string, landColor: string | null): ThemeScene | null {
    const chosenWeather = ThemeDesign.weathers.find((w) => w === answer.weather);
    const weather = (chosenWeather && chosenWeather !== 'none' ? chosenWeather : SceneWords.weather(wish)) ?? 'none';
    const chosenLand = ThemeDesign.lands.find((l) => l === answer.scene);
    const land = chosenLand ?? SceneWords.land(wish) ?? (weather === 'none' ? undefined : 'field');
    if (!land) return null;
    return { land, landColor: chosenLand && landColor ? landColor : ThemeDesign.landColors[land], weather };
  }

  /** 풍경 테마 다듬기: 하늘 · 땅 색이 말과 맞고, 산 · 바다가 하늘에 묻히지 않게. 하늘에는 벽 소품을 걸지 않음 */
  private static outdoors(base: Omit<CustomTheme, 'floorPattern' | 'wallProps' | 'scene'>, scene: ThemeScene, pattern: unknown, wish: string): CustomTheme {
    let sky = base.wall;
    if (scene.land === 'space' || scene.weather === 'stars' || SceneWords.isNight(wish)) {
      if (ThemeDesign.brightness(sky) > 0.3) sky = ThemeDesign.mix(sky, '#141a3c', 0.8);
    } else if (scene.weather === 'snow' && ThemeDesign.brightness(sky) > 0.75) sky = ThemeDesign.shade(sky, -0.22); // 흰 눈송이가 보이게
    let landColor = scene.landColor;
    if (ThemeDesign.difference(sky, landColor) < 0.15) landColor = ThemeDesign.shade(landColor, ThemeDesign.brightness(sky) > 0.4 ? -0.35 : 0.3);
    const usual: FloorPattern = scene.weather === 'snow' ? 'snow' : ({ sea: 'sand', desert: 'sand', city: 'tiles', space: 'carpet' } as Partial<Record<SceneLand, FloorPattern>>)[scene.land] ?? 'grass';
    const chosen = (['planks', 'tiles', 'carpet', 'snow', 'grass', 'sand', 'water'] as const).find((p) => p === pattern);
    // 눈이 오면 땅에도 쌓임. 산 · 숲에 마루를 고른 것 같은 답은 그 풍경의 땅으로 바꿈
    const floorPattern = scene.weather === 'snow' ? 'snow' : chosen && (ThemeDesign.grounds[chosen] || usual === 'tiles' || usual === 'carpet') ? chosen : usual;
    const ground = ThemeDesign.grounds[floorPattern];
    const [r, g, b] = ThemeDesign.channels(base.floorA);
    const floorA = ground && !ground.fits(r, g, b) ? ground.color : base.floorA;
    return { ...base, wall: sky, floorA, floorB: ThemeDesign.shade(floorA, ThemeDesign.brightness(floorA) > 0.15 ? -0.1 : 0.12), floorPattern, wallProps: [], scene: { ...scene, landColor } };
  }

  /** 밝기 0(검정) ~ 1(흰색) */
  static brightness(hex: string): number {
    const [r, g, b] = ThemeDesign.channels(hex);
    return (0.299 * r + 0.587 * g + 0.114 * b) / 255;
  }

  /** 색을 밝게(+) · 어둡게(-). amount는 -1 ~ 1 */
  static shade(hex: string, amount: number): string {
    return ThemeDesign.mix(hex, amount < 0 ? '#000000' : '#ffffff', Math.abs(amount));
  }

  /** a에 b를 ratio만큼 섞음 */
  static mix(a: string, b: string, ratio: number): string {
    const other = ThemeDesign.channels(b);
    return '#' + ThemeDesign.channels(a).map((v, i) => Math.round(v + (other[i] - v) * ratio).toString(16).padStart(2, '0')).join('');
  }

  private static difference(a: string, b: string): number {
    return Math.abs(ThemeDesign.brightness(a) - ThemeDesign.brightness(b));
  }

  private static channels(hex: string): number[] {
    return [1, 3, 5].map((i) => parseInt(hex.slice(i, i + 2), 16));
  }
}
