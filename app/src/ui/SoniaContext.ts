import { createContext } from 'preact';
import { useContext } from 'preact/hooks';
import type { SoniaServices } from '../services/SoniaServices';

/**
 * 화면 어디서나 소냐의 서비스(사서의 눈 · 도장 · 추천 · 동기화 …)를 꺼내 쓰게 하는 통로.
 * main.tsx에서 한 번 넣어 주고, 각 화면은 useSonia()로 꺼냅니다 → 화면이 구현을 직접 만들지 않음.
 */
export const SoniaContext = createContext<SoniaServices | null>(null);

export function useSonia(): SoniaServices {
  const services = useContext(SoniaContext);
  if (!services) throw new Error('SoniaContext가 비어 있어요 (main.tsx에서 넣어 주세요)');
  return services;
}
