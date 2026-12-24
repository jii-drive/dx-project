import { AiHelperError, type AiHelper } from '../ports/AiHelper';

/** AI 도움이 꺼져 있을 때. 부르는 쪽은 AiHelperError('no-key')를 받고 규칙으로 이어 갑니다 */
export class NoAiHelper implements AiHelper {
  readonly isEnabled = false;
  checkConnection(): Promise<never> {
    return Promise.reject(new AiHelperError('no-key'));
  }
  analyzeLink(): Promise<never> {
    return Promise.reject(new AiHelperError('no-key'));
  }
  analyzeMemo(): Promise<never> {
    return Promise.reject(new AiHelperError('no-key'));
  }
  summarize(): Promise<never> {
    return Promise.reject(new AiHelperError('no-key'));
  }
  groupTopics(): Promise<never> {
    return Promise.reject(new AiHelperError('no-key'));
  }
  designTheme(): Promise<never> {
    return Promise.reject(new AiHelperError('no-key'));
  }
  pickOne(): Promise<never> {
    return Promise.reject(new AiHelperError('no-key'));
  }
}
