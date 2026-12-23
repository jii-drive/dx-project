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
}
