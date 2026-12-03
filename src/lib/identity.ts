import type { UserProfile } from '../types';

// 공개 화면(체크인·요청·모임·번개·오픈채팅)에는 닉네임과 이니셜 아바타만 쓴다.
// 실명(displayName)과 사진은 커피챗이 수락되면 chats 문서에만 들어간다 (useChats 참고).
type Who = Pick<UserProfile, 'uid' | 'nickname'>;

// 서버로 보내는 글 자르기: 길이는 UTF-16 단위(규칙 상한 이하)로 맞추되, 이모지를 반으로 자르지 않는다.
// 반쪽 이모지(짝 없는 서로게이트)를 보내면 쓰기가 거절되지 않고 멈춘 채 뒤의 쓰기까지 막는다
export const clip = (s: string, n: number) => {
  const t = s.slice(0, n);
  return /[\uD800-\uDBFF]$/.test(t) ? t.slice(0, -1) : t;
};

export const publicName = (p: Who) => clip(p.nickname?.trim() ?? '', 40) || `익명 ${p.uid.slice(0, 4)}`;

const esc = (c: string) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;' }[c] ?? c);

// 닉네임은 겹칠 수 있고 본인이 고른다. uid 앞 4자는 고를 수 없어 같은 닉네임이어도 구분된다.
// 아바타 색은 8가지라 겹칠 수 있다. 보조 표시일 뿐이니 닉네임이 보이는 곳에는 uidTag를 같이 붙인다
export const uidTag = (uid: string) => uid.slice(0, 4);
const AVATAR_BG = ['#8fb570', '#e3b778', '#9ec5d6', '#d9a3b5', '#b5a6d9', '#e8a27c', '#a3c9a8', '#c9c27a'];
const avatarBg = (uid: string) => AVATAR_BG[[...uid].reduce((h, c) => (h * 31 + c.charCodeAt(0)) >>> 0, 0) % AVATAR_BG.length];

export const publicPhoto = (p: Who) => {
  const initial = esc([...publicName(p)][0] ?? '?');
  const svg = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 40 40"><rect width="40" height="40" fill="${avatarBg(p.uid)}"/><text x="20" y="26" font-size="18" font-family="sans-serif" font-weight="700" text-anchor="middle" fill="#1a2418">${initial}</text></svg>`;
  return `data:image/svg+xml;charset=utf-8,${encodeURIComponent(svg)}`;
};

// 오픈채팅 아바타는 저장된 사진(남의 것을 그대로 복사해 넣을 수 있음) 대신 uid와 방 닉네임으로 다시 그린다
export const memberAvatar = (uid: string, name?: string) => publicPhoto({ uid, nickname: name });

// 외부 데이터(OSM·TourAPI)의 링크는 http(s)만. 아니면 undefined
export const httpUrl = (raw?: string) => {
  const s = raw?.trim() ?? '';
  return /^https?:\/\/[^\s]+$/i.test(s) ? s : undefined;
};

// 저장할 수 있는 사진: firestore.rules pic()와 같은 조건 (비움 | 앱이 만든 data 이미지 | 구글 프로필 사진 lh*).
// 안 맞으면 사진 없이 보낸다. 예전 계정의 다른 구글 주소 사진 때문에 수락·채팅·마킹·명함이 거절되지 않게
export const storablePhoto = (url?: string, max = 100000) => {
  const s = url ?? '';
  return s.length <= max && (/^data:image\/(jpeg|svg\+xml)[;,].*$/.test(s) || /^https:\/\/lh[0-9]+\.googleusercontent\.com\/.*$/.test(s)) ? s : '';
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
