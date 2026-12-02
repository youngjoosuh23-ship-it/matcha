// 한 번만 실행: expiresAt 없는 예전 메시지(1:1·오픈채팅)에 createdAt+24h를 넣어 TTL이 지우게 한다.
// 실행: gcloud auth application-default login && node scripts/backfill-message-ttl.mjs
import { createRequire } from 'node:module';
const require = createRequire(new URL('../functions/package.json', import.meta.url));
const { initializeApp } = require('firebase-admin/app');
const { getFirestore, Timestamp } = require('firebase-admin/firestore');

initializeApp({ projectId: 'gen-lang-client-0751433140' });
const db = getFirestore('ai-studio-83469dda-d152-4d67-83ea-b50033ec8101');

const snap = await db.collectionGroup('messages').get();
const writer = db.bulkWriter();
let n = 0;
for (const d of snap.docs) {
  if (d.get('expiresAt')) continue;
  const created = d.get('createdAt')?.toMillis?.() ?? Date.now();
  writer.update(d.ref, { expiresAt: Timestamp.fromMillis(created + 24 * 3600e3) });
  n++;
}
await writer.close();
console.log(`${snap.size}개 중 ${n}개에 만료 시각 추가`);
