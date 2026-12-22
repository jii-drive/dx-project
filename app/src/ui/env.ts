import { toDay } from '../domain/dates';

/** 브라우저 환경 확인 (화면 쪽에만 둠) */
export function isDesktopChrome(ua = navigator.userAgent): boolean {
  const chromium = /Chrome\/\d+/.test(ua) && !/Edg\/|OPR\/|SamsungBrowser/.test(ua);
  const mobile = /Android|iPhone|iPad|Mobile/.test(ua);
  return (chromium || /Edg\//.test(ua)) && !mobile;
}

export const today = () => toDay(new Date());

export const newId = () => crypto.randomUUID();
