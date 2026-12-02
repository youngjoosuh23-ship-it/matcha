// 한 번만 실행: 예전 앱이 openRooms 문서에 남긴 lastMessage(메시지 본문)를 지운다.
// 방 문서는 로그인한 누구나 읽으므로 본문이 남아 있으면 방에 없는 사람도 볼 수 있다.
// 개수만 출력하고 본문은 출력하지 않는다.
// 실행 (functions/ 의 firebase-admin 사용):
//   gcloud auth application-default login && node scripts/cleanup-open-room-last-message.mjs           # dry-run
//   gcloud auth application-default login && node scripts/cleanup-open-room-last-message.mjs --apply   # 실제 삭제
// 에뮬레이터: firebase emulators:exec --only firestore --project demo-matcha "node scripts/cleanup-open-room-last-message.mjs"
import { createRequire } from 'node:module';
const require = createRequire(new URL('../functions/package.json', import.meta.url));
const { initializeApp } = require('firebase-admin/app');
const { getFirestore, FieldValue } = require('firebase-admin/firestore');

// 에뮬레이터에서는 FIRESTORE_EMULATOR_HOST와 함께 GCLOUD_PROJECT(demo-…)가 들어온다
const PROJECT_ID = process.env.FIRESTORE_EMULATOR_HOST ? process.env.GCLOUD_PROJECT : 'gen-lang-client-0751433140';
const DATABASE_ID = 'ai-studio-83469dda-d152-4d67-83ea-b50033ec8101';
const apply = process.argv.includes('--apply');

initializeApp({ projectId: PROJECT_ID });
const db = getFirestore(DATABASE_ID);

const snap = await db.collection('openRooms').get();
const dirty = snap.docs.filter(d => 'lastMessage' in d.data());
console.log(`프로젝트 ${PROJECT_ID} / DB ${DATABASE_ID}${process.env.FIRESTORE_EMULATOR_HOST ? ` (에뮬레이터 ${process.env.FIRESTORE_EMULATOR_HOST})` : ''}`);
console.log(`openRooms ${snap.size}개 중 lastMessage 있는 문서 ${dirty.length}개${apply ? '' : ' (dry-run, --apply로 실행)'}`);

if (apply && dirty.length > 0) {
  const writer = db.bulkWriter();
  for (const d of dirty) writer.update(d.ref, { lastMessage: FieldValue.delete() });
  await writer.close();
  console.log('완료');
}
