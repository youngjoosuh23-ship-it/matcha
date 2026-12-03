import { collection, addDoc, doc, setDoc, updateDoc, getDoc, onSnapshot, query, where, orderBy, Timestamp, serverTimestamp, type QuerySnapshot, type DocumentData } from 'firebase/firestore';
import { db } from './config';
import { clip } from '../identity';
import type { Chat, Message } from '../../types';

export const fetchChatById = async (chatId: string): Promise<Chat | null> => {
  const snap = await getDoc(doc(db, 'chats', chatId));
  if (!snap.exists()) return null;
  return { id: snap.id, ...snap.data() } as Chat;
};

// 메시지는 채팅방과 같은 시각에 TTL로 삭제된다 (규칙이 expiresAt == 채팅방 expiresAt 강제)
export const sendMessage = async (chat: Chat, senderId: string, text: string, imageUrl?: string) => {
  await addDoc(collection(db, 'chats', chat.id, 'messages'), {
    senderId,
    text,
    ...(imageUrl ? { imageUrl } : {}),
    createdAt: Timestamp.now(),
    expiresAt: chat.expiresAt,
  });
  await updateDoc(doc(db, 'chats', chat.id), {
    lastMessage: imageUrl ? '사진' : text,
    lastMessageAt: serverTimestamp(), // 규칙: 서버 시각만 (미래 시각으로 목록 맨 위 고정 차단)
  });
};

export const endChat = async (chatId: string) => {
  await updateDoc(doc(db, 'chats', chatId), { endedAt: Timestamp.now() });
};

export const subscribeToChats = (
  userId: string,
  callback: (chats: Chat[]) => void
) => {
  const q = query(collection(db, 'chats'), where('participants', 'array-contains', userId));
  return onSnapshot(q, (snapshot: QuerySnapshot<DocumentData>) => {
    const chats = snapshot.docs
      .map(d => ({ id: d.id, ...d.data({ serverTimestamps: 'estimate' }) } as Chat))
      .filter(c => !(c as any).endedAt);
    callback(chats);
  }, (err) => console.error('subscribeToChats:', err));
};

export const subscribeToMessages = (
  chatId: string,
  callback: (messages: Message[]) => void
) => {
  const q = query(
    collection(db, 'chats', chatId, 'messages'),
    orderBy('createdAt', 'asc')
  );
  return onSnapshot(q, (snapshot: QuerySnapshot<DocumentData>) => {
    callback(snapshot.docs.map(d => ({ id: d.id, ...d.data() } as Message)));
  }, (err) => console.error('subscribeToMessages:', err));
};

// 커피챗이 끝난 뒤 한 번: 다시 만나고 싶어요 / 신고. 창업자가 콘솔에서 검토 (당사자만 읽음)
// ID = chatId_내uid → 채팅방당 한 번 (규칙이 강제)
export const sendChatFeedback = (chat: Chat, fromUserId: string, kind: 'recommend' | 'report', note = '') =>
  setDoc(doc(db, 'feedback', `${chat.id}_${fromUserId}`), {
    fromUserId,
    toUserId: chat.participants.find(p => p !== fromUserId) ?? '',
    chatId: chat.id,
    kind,
    note: clip(note, 500),
    isReview: false,
    createdAt: Timestamp.now(),
  });
