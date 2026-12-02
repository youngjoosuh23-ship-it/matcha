// 체크인과 지도 핀.
// - checkins/{uid}: 닉네임·직군 등 상세. 같은 장소에 체크인한 사람만 읽음 (원격 위치 추적 차단)
// - pins/{랜덤ID}: 장소·만료 시각만 (누군지 없음). 지도·핫플의 "N명" 표시용, 로그인한 누구나 읽음
// 둘은 한 batch로 같이 쓰고 지운다. 규칙이 서로 일치하는지 검사 (firestore.rules)
import { collection, doc, getDoc, onSnapshot, query, where, writeBatch } from 'firebase/firestore';
import { db } from './config';
import type { CheckIn, PresencePin, UserProfile } from '../../types';
import { publicName, publicPhoto } from '../identity';

// 체크인에 공개하는 프로필 (닉네임만). 길이는 firestore.rules checkins 규칙과 같은 값
export const checkinProfile = (p: UserProfile) => ({
  userName: publicName(p),
  userPhoto: publicPhoto(p),
  userStyle: p.chatStyle,
  userTags: (p.professionalTags ?? []).slice(0, 10).map(tag => tag.slice(0, 30)),
  userField: (p.field ?? '').slice(0, 60),
  userBio: (p.bio ?? '').slice(0, 300),
  userLookingFor: (p.lookingFor ?? '').slice(0, 60),
});

const alive = (x: { expiresAt: any }) => (x.expiresAt?.toMillis?.() ?? 0) > Date.now();

export const checkIn = async (c: Omit<CheckIn, 'pinId'>) => {
  const prev = (await getDoc(doc(db, 'checkins', c.userId))).data() as CheckIn | undefined;
  const pinRef = doc(collection(db, 'pins'));
  const b = writeBatch(db);
  if (prev?.pinId) b.delete(doc(db, 'pins', prev.pinId));
  b.set(doc(db, 'checkins', c.userId), { ...c, pinId: pinRef.id });
  // 커스텀 위치는 그 사람의 GPS 좌표라 약 100m 단위로 흐려서 공개
  const loc = c.isCustomLocation
    ? { lat: Math.round(c.location.lat * 1e3) / 1e3, lng: Math.round(c.location.lng * 1e3) / 1e3 }
    : c.location;
  b.set(pinRef, { placeId: c.placeId, placeName: c.placeName, location: loc, expiresAt: c.expiresAt });
  await b.commit();
};

export const checkOut = async (uid: string) => {
  const prev = (await getDoc(doc(db, 'checkins', uid))).data() as CheckIn | undefined;
  if (!prev) return;
  const b = writeBatch(db);
  if (prev.pinId) b.delete(doc(db, 'pins', prev.pinId));
  b.delete(doc(db, 'checkins', uid));
  await b.commit();
};

export const subscribeToMyCheckin = (uid: string, cb: (c: CheckIn | null) => void) =>
  onSnapshot(doc(db, 'checkins', uid), (s) => {
    const c = s.data() as CheckIn | undefined;
    cb(c && alive(c) ? c : null);
  }, (e) => console.error('subscribeToMyCheckin:', e));

// 같은 장소에 체크인한 경우에만 호출 (아니면 규칙이 거부)
export const subscribeToPlaceCheckins = (placeId: string, cb: (c: CheckIn[]) => void) =>
  onSnapshot(query(collection(db, 'checkins'), where('placeId', '==', placeId)),
    (s) => cb(s.docs.map(d => d.data() as CheckIn).filter(alive)),
    (e) => console.error('subscribeToPlaceCheckins:', e));

export const subscribeToPresencePins = (cb: (p: PresencePin[]) => void, placeId?: string) =>
  onSnapshot(placeId ? query(collection(db, 'pins'), where('placeId', '==', placeId)) : collection(db, 'pins'),
    (s) => cb(s.docs.map(d => d.data() as PresencePin).filter(alive)),
    (e) => console.error('subscribeToPresencePins:', e));
