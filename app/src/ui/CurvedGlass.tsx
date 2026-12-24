import type { ComponentChildren } from 'preact';
import { useEffect, useRef } from 'preact/hooks';

/**
 * 옛 모니터처럼 볼록한 화면: 테두리를 그리는 대신 안의 글자 줄이 화면을 따라 휘게 합니다 (12/24 기획자 결정).
 * 점마다 얼마나 옮길지를 그림(지도)으로 만들어 SVG 필터에 줍니다. 실제 자리는 그대로라 글 고치기 · 화면 읽기 프로그램은 영향이 없습니다.
 * 옮기는 거리를 가운데 기준 ±로 나누어, 가장 휜 곳도 누른 자리와 반 글자 · 반 줄 안쪽으로만 어긋납니다.
 */
const BEND = { rows: 13, columns: 9 }; // 가장자리에서 줄 · 칸이 휘는 전체 폭(px). 더 키우면 커서가 어긋나 보임

/** 크롬 계열에서만 확인했음. 다른 브라우저는 필터가 화면을 비울 수 있어 반듯하게 둠 (베타는 PC 크롬 대상) */
const canBend = () => /Chrom(e|ium)\//.test(navigator.userAgent);

export function CurvedGlass({ children }: { children: ComponentChildren }) {
  const glass = useRef<HTMLDivElement>(null);
  const filter = useRef<SVGFilterElement>(null);

  useEffect(() => {
    const box = glass.current;
    const bend = filter.current;
    if (!box || !bend || !canBend() || typeof ResizeObserver !== 'function') return;
    const redraw = () => {
      const width = box.offsetWidth;
      const height = box.offsetHeight;
      const map = width && height ? CurveMap.draw(width, height) : null;
      if (!map) return;
      const picture = bend.querySelector('feImage')!;
      for (const element of [bend, picture]) {
        for (const [name, value] of Object.entries({ x: 0, y: 0, width, height })) element.setAttribute(name, String(value));
      }
      picture.setAttribute('href', map);
      box.style.filter = 'url(#sonia-glass)';
    };
    const watcher = new ResizeObserver(redraw);
    watcher.observe(box);
    return () => watcher.disconnect();
  }, []);

  return (
    <>
      <svg width="0" height="0" style={{ position: 'absolute' }} aria-hidden="true">
        <filter id="sonia-glass" ref={filter} filterUnits="userSpaceOnUse" primitiveUnits="userSpaceOnUse" color-interpolation-filters="sRGB">
          <feImage preserveAspectRatio="none" result="map" />
          <feDisplacementMap in="SourceGraphic" in2="map" scale={CurveMap.reach} xChannelSelector="R" yChannelSelector="G" />
        </filter>
      </svg>
      <div class="glass" ref={glass}>{children}</div>
    </>
  );
}

class CurveMap {
  static readonly reach = Math.max(BEND.rows, BEND.columns);

  /** 빨강 = 가로로, 초록 = 세로로 옮길 거리. 가운데 회색(127.5)이 "그대로" */
  static draw(width: number, height: number): string | null {
    const canvas = document.createElement('canvas');
    canvas.width = width;
    canvas.height = height;
    const pen = canvas.getContext('2d');
    if (!pen) return null;
    const map = pen.createImageData(width, height);
    for (let y = 0, at = 0; y < height; y++) {
      const down = (2 * y) / height - 1;
      for (let x = 0; x < width; x++, at += 4) {
        const across = (2 * x) / width - 1;
        map.data[at] = 127.5 + (255 * across * BEND.columns * (down * down - 0.5)) / CurveMap.reach;
        map.data[at + 1] = 127.5 + (255 * down * BEND.rows * (across * across - 0.5)) / CurveMap.reach;
        map.data[at + 3] = 255;
      }
    }
    pen.putImageData(map, 0, 0);
    return canvas.toDataURL();
  }
}
