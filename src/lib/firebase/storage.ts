import { ref, uploadBytes, getDownloadURL } from 'firebase/storage';
import { storage, auth } from './config';

// 경로 = {종류}/{방ID}/{내uid}/{파일} — storage.rules가 본인 폴더만 허용
const upload = async (kind: 'chats' | 'openRooms', roomId: string, file: File) => {
  const snapshot = await uploadBytes(ref(storage, `${kind}/${roomId}/${auth.currentUser!.uid}/${Date.now()}_${file.name}`), file);
  return getDownloadURL(snapshot.ref);
};

export const uploadChatImage = (chatId: string, file: File) => upload('chats', chatId, file);
export const uploadOpenRoomImage = (roomId: string, file: File) => upload('openRooms', roomId, file);
