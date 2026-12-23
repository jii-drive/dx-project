/**
 * 지도 위에 끌어 놓은 것에서 링크(또는 글)를 꺼냅니다.
 * 크롬 주소창의 링크를 끌면 text/uri-list(주석 줄 #… 포함)가 오고, 글을 끌면 text/plain이 옵니다.
 */
export class DroppedTextReader {
  static readText(transfer: Pick<DataTransfer, 'getData'>): string {
    const firstLink = (transfer.getData('text/uri-list') || '').split(/\r?\n/).find((line) => line && !line.startsWith('#'));
    return (firstLink || transfer.getData('text/plain') || '').trim();
  }
}
