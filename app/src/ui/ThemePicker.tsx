import { useEffect, useRef, useState } from 'preact/hooks';
import { explainAiError } from '../adapters/OpenAiHelper';
import { ThemeDesign } from '../domain/ThemeDesign';
import type { CustomTheme, Shelf, ShelfThemeChoice, ThemePalette } from '../domain/model';
import { SHELF_THEMES, ThemedRoomPainter, type ShelfTheme } from './ShelfThemes';
import { useSonia } from './SoniaContext';
import { PALETTE_NAMES, ThemeOfShelf } from './ThemeOfShelf';

/**
 * 방 테마 미리보기. 지도와 같은 그림을 그대로 작은 방에 그립니다 (1칸 = 2 css px).
 * level을 높게 주면 소품이 많이 놓인 모습을 볼 수 있습니다.
 */
export function ThemePreview({ theme, level = 4, width = 126, height = 92 }: { theme: ShelfTheme; level?: number; width?: number; height?: number }) {
  const canvas = useRef<HTMLCanvasElement>(null);
  useEffect(() => {
    const ctx = canvas.current?.getContext('2d');
    if (!ctx) return;
    ctx.setTransform(2, 0, 0, 2, 0, 0);
    const painter = new ThemedRoomPainter((x, y, w, h, color) => {
      ctx.fillStyle = color;
      ctx.fillRect(Math.floor(x), Math.floor(y), Math.floor(w), Math.floor(h));
    });
    const room = { x: 3, y: 3, w: width - 6, h: height - 6 };
    painter.paintShell(room, theme);
    painter.paintWall(room, theme, level, room.x + 6);
    painter.paintFloor(room, theme, level, 4);
  }, [theme, level, width, height]);
  return <canvas ref={canvas} class="themepic" width={width * 2} height={height * 2} aria-hidden="true" />;
}

/** 테마 고르기: 기본 테마들 + (있으면) AI와 만든 테마, 그리고 색 조합 */
export function ThemePicker({ kind, value, madeTheme, first, onChange }: {
  kind: string;
  /** 맨 앞에 보여 줄 테마 (사서가 추천한 것) */
  first?: string;
  value: ShelfThemeChoice | undefined;
  madeTheme?: CustomTheme;
  onChange: (choice: ShelfThemeChoice) => void;
}) {
  const chosenId = value?.id ?? kind;
  const palette = value?.palette ?? 'basic';
  const ids = [...new Set([...(madeTheme ? ['made'] : []), ...(first && SHELF_THEMES[first] ? [first] : []), ...Object.keys(SHELF_THEMES)])];
  return (
    <>
      <div class="themes" role="group" aria-label="방 테마">
        {ids.map((id) => {
          const theme = ThemeOfShelf.resolve({ kind, theme: { id, palette }, madeTheme });
          if (!theme) return null;
          return (
            <button type="button" class="themecard" aria-pressed={chosenId === id} onClick={() => onChange({ id, palette })}>
              <ThemePreview theme={theme} />
              <span>{theme.label}{id === 'made' ? ' (내가 만듦)' : ''}</span>
            </button>
          );
        })}
      </div>
      <div class="filters" role="group" aria-label="색 조합">
        {(Object.keys(PALETTE_NAMES) as ThemePalette[]).map((key) => (
          <button type="button" class="btn sm" aria-pressed={palette === key} onClick={() => onChange({ id: chosenId, palette: key })}>{PALETTE_NAMES[key]}</button>
        ))}
      </div>
    </>
  );
}

/**
 * AI와 테마 만들기 (12/24). AI는 색 · 풍경 · 날씨 · 이미 있는 소품을 고르고, ThemeDesign이 검사합니다.
 * 만든 것은 미리보기로만 보여 주고, "테마 적용하기"를 눌러야 서가에 저장됩니다.
 */
export function ThemeMaker({ shelf, onMade }: { shelf: Shelf; onMade: (theme: CustomTheme) => void }) {
  const { ai } = useSonia();
  const [wish, setWish] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const [missing, setMissing] = useState<string[]>([]);
  if (!ai.isEnabled) return <p class="cap">설정에서 AI 도움을 켜면, 원하는 분위기를 적어 이 서가만의 테마를 만들 수 있어요.</p>;
  const make = async () => {
    if (!wish.trim() || busy) return;
    setBusy(true);
    setError('');
    setMissing([]);
    try {
      const catalog = ThemeOfShelf.catalog();
      const answer = await ai.designTheme(wish, shelf.name, catalog);
      const made = ThemeDesign.check(answer, catalog, wish);
      if (made) {
        onMade(made);
        setMissing(ThemeDesign.missing(answer));
      }
      else setError('이번에는 테마를 완성하지 못했어요. 다시 만들거나 설명을 조금 바꿔 주세요.');
    } catch (e) {
      setError(explainAiError(e));
    } finally {
      setBusy(false);
    }
  };
  return (
    <div class={`field ${error ? 'bad' : ''}`}>
      <label for="theme-wish">AI와 테마 만들기</label>
      <div class="inline">
        <input id="theme-wish" value={wish} maxLength={100} placeholder="예: 비 오는 날 캠핑장" onInput={(e) => setWish(e.currentTarget.value)} onKeyDown={(e) => e.key === 'Enter' && make()} />
        <button class="btn" disabled={!wish.trim() || busy} onClick={make}>{busy ? '꾸미는 중…' : '만들기'}</button>
      </div>
      <small>적은 설명과 서가 이름만 OpenAI로 보내요. 풍경 · 날씨 · 색 · 소품을 골라 미리 보여 드리고, 적용하기 전에는 바뀌지 않아요.</small>
      {missing.length > 0 && <p class="cap">아직 그릴 수 없어서 뺀 것: {missing.join(', ')}</p>}
      {error && <p class="ferr">! {error}</p>}
    </div>
  );
}
