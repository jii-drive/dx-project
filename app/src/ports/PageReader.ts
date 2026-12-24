/**
 * 링크 페이지 읽기 경계 (12/23 더함, docs/beta-plan.md 부록 "링크 읽기").
 *
 * 사서가 링크 주소 글자만 보고 갈래를 정하면 단서가 없어 거의 모두 지식이 되었습니다.
 * 그래서 페이지의 제목 · 설명 · 본문 앞부분을 읽어 사서(AI)에게 함께 줍니다.
 * 브라우저는 다른 사이트의 페이지를 직접 읽을 수 없어(CORS) 소냐 사이트의 중계가 대신 읽습니다.
 *
 * 개인정보: 링크 주소가 소냐 중계로 가므로, AI 도움을 켠 사람만 씁니다
 * (로그인하지 않고 AI도 끈 사람은 서버로 아무것도 보내지 않는다는 원칙, CLAUDE.md "저장").
 */
export interface PageInfo {
  /** 페이지 제목 (og:title 또는 <title>) */
  title: string;
  /** 검색 결과에 보이는 짧은 설명 (og:description 또는 meta description). 유튜브는 영상 아래 "더보기" 설명 */
  description: string;
  /** 메뉴 · 광고를 뺀 본문 (태그를 걷어 낸 글, 최대 글자 수는 설정 pageTextMaxChars). 영상 · 로그인 페이지는 비어 있을 수 있음 */
  text: string;
}

export interface PageReader {
  /** 읽지 못하면 null (막힌 페이지 · 시간 초과 · 인터넷 끊김). 실패해도 맡기기는 이어 갑니다 */
  read(link: string): Promise<PageInfo | null>;
}

/** 페이지를 읽지 않음 (시험 · AI 도움이 꺼져 있을 때) */
export class NoPageReader implements PageReader {
  async read(): Promise<null> {
    return null;
  }
}
