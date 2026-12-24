/** 브라우저에서만 할 수 있는 일들 (화면 쪽에만 둡니다. 도메인 코드는 이것을 모름) */
export class BrowserTools {
  /** PC의 크롬(또는 엣지)인가. 베타는 PC 크롬 테스터 대상이라 아니면 안내를 띄움 */
  static isDesktopChrome(userAgent = navigator.userAgent): boolean {
    const isChromium = /Chrome\/\d+/.test(userAgent) && !/Edg\/|OPR\/|SamsungBrowser/.test(userAgent);
    const isMobile = /Android|iPhone|iPad|Mobile/.test(userAgent);
    return (isChromium || /Edg\//.test(userAgent)) && !isMobile;
  }

  /** 파일 내려받기 (내보내기) */
  static downloadFile(fileName: string, data: Uint8Array, mimeType: string): void {
    const url = URL.createObjectURL(new Blob([data as BlobPart], { type: mimeType }));
    const link = Object.assign(document.createElement('a'), { href: url, download: fileName });
    document.body.append(link);
    link.click();
    link.remove();
    // 바로 지우면 일부 브라우저에서 내려받기가 끊겨서 잠시 뒤에 정리
    setTimeout(() => URL.revokeObjectURL(url), 1000);
  }

  /** 작은 창(/mini) 띄우기. 이름이 같아 이미 떠 있으면 새로 열지 않고 그 창을 앞으로 */
  static openMiniWindow(): void {
    window.open('/mini', 'sonia-mini', 'popup,width=380,height=430')?.focus();
  }

  /**
   * 작은 창에서 도서관(큰 창) 보기. 작은 창을 띄운 큰 창이 아직 열려 있으면 그 창으로, 아니면 새 탭으로.
   * itemId를 주면 그 책을 펼침: 주소 뒤 #book=… 으로 알리고, 큰 창이 읽은 뒤 지움 (takeBookToOpen)
   */
  static openLibraryWindow(itemId?: string): void {
    const hash = itemId ? `#book=${encodeURIComponent(itemId)}` : '';
    const opener = window.opener as Window | null;
    if (!opener || opener.closed) return void window.open(`/${hash}`, '_blank');
    if (hash) opener.location.hash = hash;
    opener.focus();
  }

  /** 작은 창이 펼쳐 달라고 한 책. 새로고침 때 또 펼치지 않도록 읽으면 주소에서 지움 */
  static takeBookToOpen(): string | null {
    const asked = /^#book=(.+)$/.exec(location.hash);
    if (!asked) return null;
    history.replaceState(null, '', location.pathname + location.search);
    try {
      return decodeURIComponent(asked[1]);
    } catch {
      return null;
    }
  }
}
