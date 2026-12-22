import { AIError, type AIProvider } from '../ports/ai';

/** AI 도움이 꺼져 있을 때. 부르는 쪽은 AIError('no-key')를 받고 규칙으로 이어 갑니다 */
export const noAI: AIProvider = {
  enabled: false,
  analyzeLink: () => Promise.reject(new AIError('no-key')),
  summarize: () => Promise.reject(new AIError('no-key')),
  pick: () => Promise.reject(new AIError('no-key')),
};
