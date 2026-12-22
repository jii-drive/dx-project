/** 끌어 놓은 것에서 링크(또는 글)를 꺼냅니다. 크롬 주소창을 끌면 text/uri-list가 옵니다 */
export function textFromDrop(dt: Pick<DataTransfer, 'getData'>): string {
  const uri = (dt.getData('text/uri-list') || '').split(/\r?\n/).find((l) => l && !l.startsWith('#'));
  return (uri || dt.getData('text/plain') || '').trim();
}
