import {
  doc, setDoc, updateDoc, deleteDoc, arrayUnion, arrayRemove,
  collection, addDoc, getDocs, onSnapshot, query, where, orderBy,
  Timestamp, deleteField, serverTimestamp,
} from 'firebase/firestore';
import { db } from './config';
import { clip } from '../identity';
import type { OpenRoom, OpenMessage } from '../../types';

export const makeRoomId = (placeId: string, userId: string) => `${placeId}_${userId}`;

export const createOpenRoom = async (
  placeId: string,
  placeName: string,
  userId: string,
  userName: string,
  userPhoto: string,
  description?: string,
): Promise<void> => {
  const id = makeRoomId(placeId, userId);
  await setDoc(doc(db, 'openRooms', id), {
    id,
    placeId,
    placeName: clip(placeName, 100),
    creatorId: userId,
    creatorName: userName,
    creatorPhoto: userPhoto,
    description: clip((description ?? ''), 200),
    members: [userId],
    memberNames: { [userId]: userName },
    memberPhotos: { [userId]: userPhoto },
    createdAt: Timestamp.now(),
  });
};

export const joinOpenRoom = async (
  roomId: string,
  userId: string,
  userName: string,
  userPhoto: string,
): Promise<void> => {
  await updateDoc(doc(db, 'openRooms', roomId), {
    members: arrayUnion(userId),
    [`memberNames.${userId}`]: userName,
    [`memberPhotos.${userId}`]: userPhoto,
  });
};

// 닉네임·사진을 바꾸면 내가 들어가 있는 방에도 반영 (규칙: 내 항목만 수정 가능)
export const syncMyRoomProfile = async (userId: string, userName: string, userPhoto: string) => {
  const rooms = await getDocs(query(collection(db, 'openRooms'), where('members', 'array-contains', userId)));
  await Promise.all(rooms.docs
    .filter(d => d.data().memberNames?.[userId] !== userName || d.data().memberPhotos?.[userId] !== userPhoto)
    .map(d => updateDoc(d.ref, { [`memberNames.${userId}`]: userName, [`memberPhotos.${userId}`]: userPhoto })));
};

export const leaveOpenRoom = async (roomId: string, userId: string, isLast: boolean): Promise<void> => {
  if (isLast) {
    try {
      await deleteDoc(doc(db, 'openRooms', roomId));
      return;
    } catch {
      // delete permission not yet granted — fall through to member removal
    }
  }
  await updateDoc(doc(db, 'openRooms', roomId), { members: arrayRemove(userId) });
};

export const subscribeToOpenRoomsForUser = (
  userId: string,
  callback: (rooms: OpenRoom[]) => void,
) => {
  const q = query(collection(db, 'openRooms'), where('members', 'array-contains', userId));
  return onSnapshot(
    q,
    (snap) => callback(snap.docs.map(d => d.data({ serverTimestamps: 'estimate' }) as OpenRoom)),
    (err) => console.error('openRooms/user subscription error:', err),
  );
};

const OPEN_MESSAGE_TTL_MS = 24 * 60 * 60 * 1000; // 규칙: ≤ 24시간 5분

export const sendOpenMessage = async (
  roomId: string,
  senderId: string,
  senderName: string,
  senderPhoto: string,
  text: string,
  imageUrl?: string,
): Promise<void> => {
  await addDoc(collection(db, 'openRooms', roomId, 'messages'), {
    senderId,
    senderName,
    senderPhoto,
    text,
    ...(imageUrl ? { imageUrl } : {}),
    createdAt: Timestamp.now(),
    expiresAt: Timestamp.fromMillis(Date.now() + OPEN_MESSAGE_TTL_MS), // TTL 삭제
  });
  // 방 문서는 로그인한 누구나 읽으므로 본문은 남기지 않는다. 예전 앱이 남긴 lastMessage도 여기서 지운다
  await updateDoc(doc(db, 'openRooms', roomId), {
    lastMessage: deleteField(),
    lastMessageAt: serverTimestamp(), // 규칙: 서버 시각만 (미래 시각으로 목록 맨 위 고정 차단)
  });
};

export const subscribeToOpenRoomsByPlace = (
  placeId: string,
  callback: (rooms: OpenRoom[]) => void,
) => {
  const q = query(collection(db, 'openRooms'), where('placeId', '==', placeId));
  return onSnapshot(
    q,
    (snap) => callback(snap.docs.map(d => d.data({ serverTimestamps: 'estimate' }) as OpenRoom)),
    (err) => console.error('openRooms/place subscription error:', err),
  );
};

export const subscribeToOpenMessages = (
  roomId: string,
  callback: (messages: OpenMessage[]) => void,
) => {
  const q = query(collection(db, 'openRooms', roomId, 'messages'), orderBy('createdAt', 'asc'));
  return onSnapshot(
    q,
    (snap) => callback(snap.docs.map(d => ({ id: d.id, ...d.data() } as OpenMessage))),
    (err) => console.error('openRooms/messages subscription error:', err),
  );
};
