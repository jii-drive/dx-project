export const SCREEN_INKS = ['amber', 'green', 'white'] as const;
export type ScreenInk = (typeof SCREEN_INKS)[number];
export interface PcLook { ink: ScreenInk; bigText: boolean }

/**
 * 폴더 PC의 손잡이 두 개(글자 색 · 글자 크기)를 이 브라우저에 기억합니다.
 * 도서관 설정에 넣지 않는 까닭: 도서관의 내용이 아니라 이 화면을 보는 눈에 맞춘 값이라, 기기마다 달라도 됩니다.
 */
export class FolderPcLook {
  private static readonly storageKey = 'sonia.folder-pc';

  static read(): PcLook {
    try {
      const saved = JSON.parse(localStorage.getItem(FolderPcLook.storageKey) ?? '{}') as Partial<PcLook>;
      return { ink: SCREEN_INKS.find((ink) => ink === saved.ink) ?? 'amber', bigText: saved.bigText === true };
    } catch {
      return { ink: 'amber', bigText: false };
    }
  }

  static save(look: PcLook): void {
    try {
      localStorage.setItem(FolderPcLook.storageKey, JSON.stringify(look));
    } catch {
      // 저장소를 막아 둔 브라우저면 이번에만 적용됨
    }
  }
}
