import type { UserProfile } from '../types';

// 공개 화면(체크인·요청·모임·번개·오픈채팅)에는 닉네임과 이니셜 아바타만 쓴다.
// 실명(displayName)과 사진은 커피챗이 수락되면 chats 문서에만 들어간다 (useChats 참고).
type Who = Pick<UserProfile, 'uid' | 'nickname'>;

export const publicName = (p: Who) => p.nickname?.trim().slice(0, 40) || `익명 ${p.uid.slice(0, 4)}`;

const esc = (c: string) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;' }[c] ?? c);

export const publicPhoto = (p: Who) => {
  const initial = esc([...publicName(p)][0] ?? '?');
  const svg = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 40 40"><rect width="40" height="40" fill="#8fb570"/><text x="20" y="26" font-size="18" font-family="sans-serif" font-weight="700" text-anchor="middle" fill="#1a2418">${initial}</text></svg>`;
  return `data:image/svg+xml;charset=utf-8,${encodeURIComponent(svg)}`;
};

// 외부 데이터(OSM·TourAPI)의 링크는 http(s)만. 아니면 undefined
export const httpUrl = (raw?: string) => {
  const s = raw?.trim() ?? '';
  return /^https?:\/\/[^\s]+$/i.test(s) ? s : undefined;
};

// 링크드인 주소만 허용 (href에 javascript: 등이 들어가지 않게). 아니면 ''.
export const linkedinUrl = (raw?: string) => {
  const s = raw?.trim() ?? '';
  if (!s) return '';
  try {
    const u = new URL(/^https?:\/\//i.test(s) ? s : `https://${s}`);
    return /(^|\.)linkedin\.com$/i.test(u.hostname) ? `https://${u.hostname}${u.pathname}` : '';
  } catch { return ''; }
};
