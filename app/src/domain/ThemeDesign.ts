import type { CustomTheme } from './model';

/** AI가 고를 수 있는 소품 이름 목록 */
export interface PropCatalog {
  wall: string[];
  floor: string[];
}

/**
 * AI가 만든 서가 테마를 검사하고 다듬습니다 (12/24, 순수 코드).
 *
 * AI는 그림이나 코드를 주지 않고 "색 네 개 · 바닥 무늬 · 이미 있는 소품 이름"만 고릅니다.
 * 그래서 어떤 답이 와도 픽셀 크기와 그림체가 다른 방과 같고, 여기서 이름과 색만 확인하면 안전합니다.
 * - 목록에 없는 소품은 버림. 남은 것이 너무 적으면 실패 (null)
 * - 색이 #rrggbb가 아니면 실패
 * - 벽과 바닥이 너무 비슷하면 바닥을 어둡게 하거나 밝게 해서 방의 모양이 보이게 함
 */
export class ThemeDesign {
  static readonly minContrast = 0.12;

  static check(answer: Record<string, unknown>, catalog: PropCatalog): CustomTheme | null {
    const color = (key: string) => (typeof answer[key] === 'string' && /^#[0-9a-f]{6}$/i.test(answer[key] as string) ? (answer[key] as string).toLowerCase() : null);
    const names = (key: string, allowed: string[], max: number) =>
      Array.isArray(answer[key]) ? (answer[key] as unknown[]).filter((n): n is string => typeof n === 'string' && allowed.includes(n)).slice(0, max) : [];
    const wall = color('wall');
    const wallTrim = color('wallTrim');
    let floorA = color('floorA');
    let floorB = color('floorB');
    const wallProps = names('wallProps', catalog.wall, 4);
    const floorProps = names('floorProps', catalog.floor, 8);
    const label = typeof answer.label === 'string' ? answer.label.trim().slice(0, 14) : '';
    if (!label || !wall || !wallTrim || !floorA || !floorB || wallProps.length < 1 || new Set(floorProps).size < 3) return null;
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
