// 진행 중인 채팅방을 구독하고, 내 요청이 수락되면 채팅창을 자동으로 연다.
// 커피챗이 수락된 채팅방에서는 내 실명·사진·링크드인을 공개한다 (요청·체크인에는 닉네임만 있음).
import { useEffect, useRef, useState } from 'react';
import { doc, updateDoc } from 'firebase/firestore';
import { db, subscribeToChats } from '../lib/firebase';
import { linkedinUrl, storablePhoto } from '../lib/identity';
import type { Chat, ChatRequest, UserProfile } from '../types';

export function useChats(profile: UserProfile | null, sentRequests: ChatRequest[]) {
  const profileUid = profile?.uid;
  const [activeChats, setActiveChats] = useState<Chat[]>([]);
  const [openChat, setOpenChat] = useState<Chat | null>(null);
  const pendingRequestIdsRef = useRef<Set<string>>(new Set());
  const seenChatIdsRef = useRef<Set<string>>(new Set());

  useEffect(() => {
    if (!profileUid) return;
    return subscribeToChats(profileUid, setActiveChats);
  }, [profileUid]);

  useEffect(() => {
    if (!profile) return;
    const link = linkedinUrl(profile.linkedin);
    const photo = storablePhoto(profile.photoURL);
    for (const chat of activeChats) {
      if (chat.participantNames?.[profile.uid] === profile.displayName
        && chat.participantPhotos?.[profile.uid] === photo
        && (chat.participantLinks?.[profile.uid] ?? '') === link) continue;
      updateDoc(doc(db, 'chats', chat.id), {
        [`participantNames.${profile.uid}`]: profile.displayName,
        [`participantPhotos.${profile.uid}`]: photo,
        [`participantLinks.${profile.uid}`]: link,
      }).catch((e) => console.error('reveal name:', e));
    }
  }, [activeChats, profile]);

  // 보낸 요청 중 pending인 것들의 ID 추적 (수락됐을 때 자동 오픈용)
  useEffect(() => {
    sentRequests.forEach(req => {
      if (req.status === 'pending') pendingRequestIdsRef.current.add(req.id);
    });
  }, [sentRequests]);

  // 내가 보낸 요청이 수락돼서 새 채팅방이 생기면 자동 오픈
  useEffect(() => {
    for (const chat of activeChats) {
      if (!seenChatIdsRef.current.has(chat.id)) {
        seenChatIdsRef.current.add(chat.id);
        if (chat.requestId && pendingRequestIdsRef.current.has(chat.requestId)) {
          pendingRequestIdsRef.current.delete(chat.requestId);
          setOpenChat(chat);
          break;
        }
      }
    }
  }, [activeChats]);

  return { activeChats, openChat, setOpenChat };
}
