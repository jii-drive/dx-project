import { ThemeDesign, type PropCatalog } from '../domain/ThemeDesign';
import type { CustomTheme, Shelf, ThemePalette } from '../domain/model';
import { SCENERY_PROPS } from './Scenery';
import { SHELF_THEMES, type Prop, type ShelfTheme } from './ShelfThemes';

/** 색 조합 이름 (설정 화면에 보이는 차례) */
export const PALETTE_NAMES: Record<ThemePalette, string> = { basic: '기본', bright: '밝게', night: '밤' };

/**
 * 서가가 고른 테마를 그릴 수 있는 모양으로 바꿉니다 (12/24 서가 개인화).
 * 고른 것이 없으면 서가 종류의 테마를 쓰므로, 예전에 만든 서가의 모습은 그대로입니다.
 */
export class ThemeOfShelf {
  /** 이름 → 소품. AI가 고를 수 있는 목록이고, 저장된 테마의 소품 이름을 그림으로 바꿀 때도 씀 */
  private static readonly wallProps = ThemeOfShelf.collect('wallProps');
  private static readonly floorProps = ThemeOfShelf.collect('floorProps');

  private static collect(where: 'wallProps' | 'floorProps'): Map<string, Prop> {
    const byName = new Map<string, Prop>();
    for (const theme of Object.values(SHELF_THEMES)) for (const prop of theme[where]) if (!byName.has(prop.name)) byName.set(prop.name, prop);
    if (where === 'floorProps') for (const prop of SCENERY_PROPS) if (!byName.has(prop.name)) byName.set(prop.name, prop);
    return byName;
  }

  static catalog(): PropCatalog {
    return { wall: [...ThemeOfShelf.wallProps.keys()], floor: [...ThemeOfShelf.floorProps.keys()] };
  }

  /** 이 서가의 방 모습. 테마가 없는 옛 종류(요리)는 undefined → LibraryMap의 옛 그림 */
  static resolve(shelf: Pick<Shelf, 'kind' | 'theme' | 'madeTheme'>): ShelfTheme | undefined {
    const made = shelf.theme?.id === 'made' && shelf.madeTheme ? ThemeOfShelf.fromMade(shelf.madeTheme) : undefined;
    const base = made ?? SHELF_THEMES[shelf.theme?.id ?? shelf.kind] ?? SHELF_THEMES[shelf.kind] ?? (shelf.kind === 'custom' ? SHELF_THEMES.study : undefined);
    return base && ThemeOfShelf.withPalette(base, shelf.theme?.palette);
  }

  /** 저장된 AI 테마 → 그릴 수 있는 테마. 소품 이름이 나중에 없어졌으면 그것만 빼고, 남은 게 없으면 undefined */
  static fromMade(made: CustomTheme): ShelfTheme | undefined {
    const find = (names: string[] | undefined, from: Map<string, Prop>) => (names ?? []).map((name) => from.get(name)).filter((p): p is Prop => !!p);
    const wallProps = find(made.wallProps, ThemeOfShelf.wallProps);
    const floorProps = find(made.floorProps, ThemeOfShelf.floorProps);
    if ((!wallProps.length && !made.scene) || !floorProps.length) return undefined;
    return { ...made, wallProps, floorProps };
  }

  /** 색 조합: 벽과 바닥만 바꾸고 소품은 그대로 (소품 색은 어느 조합에서도 알아볼 수 있게) */
  static withPalette(theme: ShelfTheme, palette: ThemePalette = 'basic'): ShelfTheme {
    if (palette === 'basic') return theme;
    const recolor = (color: string, strength = 1) =>
      palette === 'bright' ? ThemeDesign.mix(color, '#fff6e4', 0.4 * strength) : ThemeDesign.mix(color, '#1c2348', 0.58 * strength);
    return { ...theme, wall: recolor(theme.wall), wallTrim: recolor(theme.wallTrim, 0.5), floorA: recolor(theme.floorA), floorB: recolor(theme.floorB), ...(theme.scene && { scene: { ...theme.scene, landColor: recolor(theme.scene.landColor) } }) };
  }
}
