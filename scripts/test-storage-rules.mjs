// storage.rules 검증. 실행:
//   firebase emulators:exec --only storage --project demo-matcha "node scripts/test-storage-rules.mjs"
import { initializeApp } from 'firebase/app';
import { getStorage, connectStorageEmulator, ref, uploadBytes, getMetadata } from 'firebase/storage';

const as = (uid) => {
  const s = getStorage(initializeApp({ projectId: 'demo-matcha', storageBucket: 'demo-matcha.appspot.com' }, uid ?? 'anon'));
  connectStorageEmulator(s, '127.0.0.1', 9199, uid ? { mockUserToken: { sub: uid } } : {});
  return s;
};
const alice = as('alice'), bob = as('bob'), anon = as(null);
const img = new Uint8Array(1000);
const put = (s, path, contentType = 'image/jpeg', data = img) => uploadBytes(ref(s, path), data, { contentType });

let failed = 0;
const check = async (name, shouldPass, p) => {
  const ok = await p.then(() => true, () => false);
  if (ok !== shouldPass) failed++;
  console.log(`${ok === shouldPass ? '✓' : '✗'} ${name}`);
};
const allow = (n, p) => check(n, true, p), deny = (n, p) => check(n, false, p);

await allow('채팅 사진: 내 폴더에 업로드', put(alice, 'chats/c1/alice/1.jpg'));
await allow('오픈채팅 사진: 내 폴더에 업로드', put(alice, 'openRooms/P1_alice/alice/1.png', 'image/png'));
await allow('올린 사람은 읽기 (getDownloadURL)', getMetadata(ref(alice, 'chats/c1/alice/1.jpg')));
await deny('남의 폴더에 업로드', put(bob, 'chats/c1/alice/2.jpg'));
await deny('다른 사람 SDK 읽기', getMetadata(ref(bob, 'chats/c1/alice/1.jpg')));
await deny('비로그인 업로드', put(anon, 'chats/c1/anon/1.jpg'));
await deny('SVG 업로드', put(alice, 'chats/c1/alice/x.svg', 'image/svg+xml'));
await deny('HTML 업로드', put(alice, 'chats/c1/alice/x.html', 'text/html'));
await deny('10MB 초과', put(alice, 'chats/c1/alice/big.jpg', 'image/jpeg', new Uint8Array(10 * 1024 * 1024 + 1)));
await deny('덮어쓰기', put(alice, 'chats/c1/alice/1.jpg'));
await deny('다른 최상위 폴더', put(alice, 'evil/c1/alice/1.jpg'));

console.log(failed ? `\n${failed}개 실패` : '\n전부 통과');
process.exit(failed ? 1 : 0);
