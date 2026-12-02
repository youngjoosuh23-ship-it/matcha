// 명함 교환: 커피챗 상대의 명함함(users/{상대}/cards/{나})에 내 명함을 넣는다.
// 채팅방이 만료돼도 명함은 남는다. 받은 사람만 읽고 지울 수 있다 (firestore.rules).
import { collection, deleteDoc, doc, onSnapshot, orderBy, query, setDoc, Timestamp } from 'firebase/firestore';
import { db } from './config';
import { linkedinUrl } from '../identity';
import type { BusinessCard, Chat, UserProfile } from '../../types';

export const sendCard = (chat: Chat, me: UserProfile) => {
  const to = chat.participants.find(p => p !== me.uid);
  if (!to) return Promise.reject(new Error('no partner'));
  return setDoc(doc(db, 'users', to, 'cards', me.uid), {
    fromUid: me.uid,
    name: me.displayName.slice(0, 60),
    // 앱에서 올린 사진은 data:image/jpeg (약 30KB). 규칙과 같은 조건, 안 맞으면 사진 없이 보냄
    photo: /^(https:\/\/|data:image\/jpeg;base64,)/.test(me.photoURL ?? '') && me.photoURL.length <= 100000 ? me.photoURL : '',
    field: (me.field ?? '').slice(0, 60),
    lookingFor: (me.lookingFor ?? '').slice(0, 40),
    linkedin: linkedinUrl(me.linkedin),
    email: (me.contactEmail ?? '').trim().slice(0, 100),
    chatId: chat.id,
    placeName: (chat.placeName ?? '').slice(0, 100),
    createdAt: Timestamp.now(),
  });
};

export const subscribeToCards = (uid: string, cb: (cards: BusinessCard[]) => void) =>
  onSnapshot(
    query(collection(db, 'users', uid, 'cards'), orderBy('createdAt', 'desc')),
    (s) => cb(s.docs.map(d => d.data() as BusinessCard)),
    (e) => console.error('subscribeToCards:', e),
  );

export const deleteCard = (uid: string, fromUid: string) => deleteDoc(doc(db, 'users', uid, 'cards', fromUid));
