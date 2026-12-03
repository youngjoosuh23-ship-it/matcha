import {
  collection, doc, addDoc, deleteDoc,
  onSnapshot, query, where, Timestamp,
} from 'firebase/firestore';
import { db } from './config';
import { storablePhoto } from '../identity';
import type { Mark } from '../../types';

export const createMark = async (
  creatorId: string,
  creatorName: string,
  creatorPhoto: string,
  placeName: string,
  location: { lat: number; lng: number },
  memo: string,
  scheduledAt: Date | null,
  sharedWith: string[],
): Promise<string> => {
  const ref = await addDoc(collection(db, 'marks'), {
    creatorId,
    creatorName: creatorName.slice(0, 100),
    creatorPhoto: storablePhoto(creatorPhoto),
    placeName: placeName.slice(0, 100),
    location,
    memo: memo.slice(0, 500),
    ...(scheduledAt ? { scheduledAt: Timestamp.fromDate(scheduledAt) } : {}),
    visibility: sharedWith.length > 0 ? 'shared' : 'private',
    sharedWith,
    createdAt: Timestamp.now(),
  });
  return ref.id;
};

// 루트 순서 = 만든 순서. 저장 직후(서버 시각 전)는 맨 뒤
export const markTime = (m: Mark) => m.createdAt?.toMillis?.() ?? Infinity;

export const deleteMark = async (markId: string): Promise<void> => {
  await deleteDoc(doc(db, 'marks', markId));
};

// My own marks
export const subscribeToMyMarks = (userId: string, callback: (marks: Mark[]) => void) => {
  const q = query(
    collection(db, 'marks'),
    where('creatorId', '==', userId),
  );
  return onSnapshot(q, (snap) => {
    const marks = snap.docs
      .map(d => ({ id: d.id, ...d.data() } as Mark))
      .sort((a, b) => (b.createdAt?.toDate?.()?.getTime() ?? 0) - (a.createdAt?.toDate?.()?.getTime() ?? 0));
    callback(marks);
  });
};

// Marks shared with me by others
export const subscribeToSharedMarks = (userId: string, callback: (marks: Mark[]) => void) => {
  const q = query(
    collection(db, 'marks'),
    where('sharedWith', 'array-contains', userId),
  );
  return onSnapshot(q, (snap) => {
    callback(snap.docs.map(d => ({ id: d.id, ...d.data() } as Mark)));
  });
};
