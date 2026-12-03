// firestore.rules 검증. 실행:
//   firebase emulators:exec --only firestore --project demo-matcha "node scripts/test-firestore-rules.mjs"
import { readFileSync } from 'node:fs';
import { initializeApp } from 'firebase/app';
import {
  getFirestore, connectFirestoreEmulator, doc, collection, setDoc, getDoc, getDocs, query, where, updateDoc, deleteDoc, writeBatch,
  arrayUnion, arrayRemove, deleteField, increment, serverTimestamp, Timestamp,
} from 'firebase/firestore';
import { publicName, publicPhoto, storablePhoto, clip } from '../src/lib/identity.ts'; // 앱이 실제로 저장하는 닉네임·아바타 값

const DB_ID = 'ai-studio-83469dda-d152-4d67-83ea-b50033ec8101';
const as = (uid) => {
  const db = getFirestore(initializeApp({ projectId: 'demo-matcha' }, uid ?? 'anon'), DB_ID);
  connectFirestoreEmulator(db, '127.0.0.1', 8080, uid ? { mockUserToken: { sub: uid } } : {});
  return db;
};
const alice = as('alice'), bob = as('bob'), carol = as('carol'), dave = as('dave'), erin = as('erin'), anon = as(null);

let failed = 0;
const check = async (name, shouldPass, p) => {
  const ok = await p.then(() => true, () => false);
  if (ok !== shouldPass) failed++;
  console.log(`${ok === shouldPass ? '✓' : '✗'} ${name}`);
};
const allow = (n, p) => check(n, true, p);
const deny = (n, p) => check(n, false, p);

const H = 3600e3, D = 24 * H;
const at = (ms) => Timestamp.fromDate(new Date(Date.now() + ms));
const meetup = (over = {}) => ({
  hostId: 'alice', hostName: 'A', hostPhoto: '', placeId: 'ChIJtest', placeName: '카페',
  location: { lat: 37.5, lng: 127 }, category: 'reading', title: '독서모임', description: '',
  startAt: at(D), endAt: at(D + 2 * H), capacity: 2,
  participantIds: ['alice'], participants: { alice: { name: 'A', photo: '' } },
  status: 'open', createdAt: serverTimestamp(), purgeAt: at(29 * D - 60e3), ...over,
});
const join = (db, id, uid) => updateDoc(doc(db, 'meetups', id), { participantIds: arrayUnion(uid), [`participants.${uid}`]: { name: uid, photo: '' } });
const leave = (db, id, uid) => updateDoc(doc(db, 'meetups', id), { participantIds: arrayRemove(uid), [`participants.${uid}`]: deleteField() });
const set = (db, id, fields) => updateDoc(doc(db, 'meetups', id), fields);

// ── meetups: 생성 ──
await allow('유효한 모임 생성', setDoc(doc(alice, 'meetups', 'm1'), meetup()));
await deny('모임 좌표에 다른 키', setDoc(doc(alice, 'meetups', 'mjunk'), meetup({ location: { lat: 37.5, lng: 127, junk: 'x'.repeat(1000) } })));
await deny('startAt 29일 후', setDoc(doc(alice, 'meetups', 'x1'), meetup({ startAt: at(29 * D), endAt: at(29 * D + H) })));
await deny('startAt 과거', setDoc(doc(alice, 'meetups', 'x2'), meetup({ startAt: at(-H), endAt: at(H) })));
await deny('진행 13시간', setDoc(doc(alice, 'meetups', 'x3'), meetup({ endAt: at(D + 13 * H) })));
await deny('purgeAt 30일', setDoc(doc(alice, 'meetups', 'x4'), meetup({ purgeAt: at(30 * D) })));
await deny('남을 호스트로 생성', setDoc(doc(bob, 'meetups', 'x5'), meetup()));
await deny('정원 51', setDoc(doc(alice, 'meetups', 'x6'), meetup({ capacity: 51 })));
await deny('알 수 없는 카테고리', setDoc(doc(alice, 'meetups', 'x7'), meetup({ category: 'party' })));

// ── meetups: 참가/대기열 ──
await allow('bob 참가 (확정)', join(bob, 'm1', 'bob'));
await allow('carol 참가 (대기)', join(carol, 'm1', 'carol'));
await deny('bob이 dave 추가', join(bob, 'm1', 'dave'));
await deny('참가 카드 1만 자 (문서 채워 참가 막기)', updateDoc(doc(dave, 'meetups', 'm1'), { participantIds: arrayUnion('dave'), 'participants.dave': { name: 'x'.repeat(10000), photo: '' } }));
await deny('참가 카드 모르는 필드', updateDoc(doc(dave, 'meetups', 'm1'), { participantIds: arrayUnion('dave'), 'participants.dave': { name: 'd', photo: '', blob: 'x' } }));
await deny('참가 카드 외부 사진', updateDoc(doc(dave, 'meetups', 'm1'), { participantIds: arrayUnion('dave'), 'participants.dave': { name: 'd', photo: 'https://evil.example/p.gif' } }));
await deny('bob이 carol 제거', leave(bob, 'm1', 'carol'));
await deny('carol이 순서 앞으로', set(carol, 'm1', { participantIds: ['alice', 'carol', 'bob'] }));
await deny('bob이 제목 수정', set(bob, 'm1', { title: '해킹' }));
await allow('bob 취소 → carol 자동 확정', leave(bob, 'm1', 'bob'));
await allow('bob 재참가 (맨 뒤)', join(bob, 'm1', 'bob'));

// ── meetups: 호스트 ──
await deny('호스트가 dave 추가', set(alice, 'm1', { participantIds: ['alice', 'carol', 'bob', 'dave'] }));
await deny('호스트가 순서 변경', set(alice, 'm1', { participantIds: ['alice', 'bob', 'carol'] }));
await deny('호스트가 정원을 확정 인원(2) 미만으로', set(alice, 'm1', { capacity: 1 }));
await allow('호스트가 정원 3으로 증가', set(alice, 'm1', { capacity: 3 }));
await deny('호스트가 정원을 확정 인원(3) 미만으로', set(alice, 'm1', { capacity: 2 }));
await allow('호스트가 bob 제외', leave(alice, 'm1', 'bob'));
await allow('정원 3 / 인원 2 → 정원 2 가능', set(alice, 'm1', { capacity: 2 }));
await deny('호스트가 일시 변경', set(alice, 'm1', { startAt: at(2 * D) }));
await deny('호스트가 종료시각 변경', set(alice, 'm1', { endAt: at(D + 3 * H) }));
await deny('호스트가 장소 변경', set(alice, 'm1', { placeId: 'other' }));
await deny('호스트가 좌표 변경', set(alice, 'm1', { location: { lat: 0, lng: 0 } }));
await deny('비로그인 읽기', getDoc(doc(anon, 'meetups', 'm1')));
await deny('비로그인 참가', updateDoc(doc(anon, 'meetups', 'm1'), { participantIds: arrayUnion('anon') }));
await deny('비로그인 생성', setDoc(doc(anon, 'meetups', 'x8'), meetup({ hostId: 'anon' })));
await allow('호스트가 모임 취소', set(alice, 'm1', { status: 'cancelled' }));
await deny('취소된 모임 참가', join(bob, 'm1', 'bob'));
await allow('취소된 모임에서 본인 빠지기', leave(carol, 'm1', 'carol'));
await deny('비호스트 삭제', deleteDoc(doc(bob, 'meetups', 'm1')));
await allow('호스트 삭제', deleteDoc(doc(alice, 'meetups', 'm1')));

// ── 번개(events) ──
// 체크인 + 익명 핀을 한 batch로 (앱의 presence.checkIn과 같은 방식)
const pinOf = {};
let pinSeq = 0;
const checkIn = (db, uid, placeId, expMs = H, extra = {}, pinPlace = placeId, pinExtra = {}) => {
  const exp = at(expMs), pinId = pinOf[uid] = `pin${++pinSeq}`;
  const b = writeBatch(db);
  b.set(doc(db, 'checkins', uid), {
    userId: uid, placeId, placeName: placeId, location: { lat: 37.5, lng: 127 },
    checkInAt: serverTimestamp(), expiresAt: exp, userName: uid, userPhoto: '', userStyle: 'light', userTags: [], userField: '', userLookingFor: '', pinId, ...extra,
  });
  b.set(doc(db, 'pins', pinId), { placeId: pinPlace, placeName: placeId, location: { lat: 37.5, lng: 127 }, expiresAt: exp, ...pinExtra });
  return b.commit();
};
const event = (uid, over = {}) => ({
  creatorId: uid, creatorName: uid, creatorPhoto: '', title: '번개', description: '', location: { lat: 37.5, lng: 127 },
  locationName: '카페', placeId: 'P1', radiusKm: 1, startAt: at(0), endAt: at(2 * H),
  attendees: [uid], attendeeNames: { [uid]: uid }, attendeePhotos: { [uid]: '' }, createdAt: at(0), ...over,
});
const boltJoin = (db, id, uid) => updateDoc(doc(db, 'events', id), { attendees: arrayUnion(uid), [`attendeeNames.${uid}`]: uid });
const boltLeave = (db, id, uid) => updateDoc(doc(db, 'events', id), { attendees: arrayRemove(uid) });

await deny('체크인 안 하고 번개 열기', setDoc(doc(alice, 'events', 'b0'), event('alice')));
await allow('alice P1 체크인', checkIn(alice, 'alice', 'P1'));
await allow('carol OTHER 체크인', checkIn(carol, 'carol', 'OTHER'));
await allow('dave LEGACY 체크인', checkIn(dave, 'dave', 'LEGACY'));
await allow('찾는 것 포함 체크인', checkIn(erin, 'erin', 'P2', H, { userName: '익명 erin', userLookingFor: '클라이언트' }));
await deny('핀 없이 체크인', setDoc(doc(dave, 'checkins', 'dave'), {
  userId: 'dave', placeId: 'P5', placeName: 'P5', location: { lat: 37.5, lng: 127 }, checkInAt: serverTimestamp(),
  expiresAt: at(H), userName: 'dave', userPhoto: '', userStyle: 'light', userTags: [],
}));
await deny('체크인과 다른 장소의 핀', checkIn(dave, 'dave', 'P5', H, {}, 'P6'));
await deny('체크인 2시간 (영구 체크인 차단)', checkIn(erin, 'erin', 'P2', 2 * H));
await deny('체크인 닉네임 101자', checkIn(erin, 'erin', 'P2', H, { userName: 'x'.repeat(101) }));
await deny('체크인 사진에 외부 주소 (IP 추적)', checkIn(erin, 'erin', 'P2', H, { userPhoto: 'https://evil.example/p.gif' }));
await deny('체크인 사진에 구글 이미지 프록시 (IP 추적)', checkIn(erin, 'erin', 'P2', H, { userPhoto: 'https://images1-focus-opensocial.googleusercontent.com/gadgets/proxy?url=https://evil.example/p.gif' }));
await allow('체크인 사진에 구글 프로필 사진', checkIn(erin, 'erin', 'P2', H, { userPhoto: 'https://lh3.googleusercontent.com/a/ACg8ocK=s96-c' }));
await deny('체크인 소개 301자', checkIn(erin, 'erin', 'P2', H, { userBio: 'x'.repeat(301) }));
await deny('체크인 태그 11개', checkIn(erin, 'erin', 'P2', H, { userTags: Array(11).fill('t') }));
await deny('체크인 태그 하나가 30만 자', checkIn(erin, 'erin', 'P2', H, { userTags: ['UX', 'x'.repeat(300000)] }));
await deny('체크인 10번째 태그 31자', checkIn(erin, 'erin', 'P2', H, { userTags: [...Array(9).fill('t'), 'x'.repeat(31)] }));
await deny('체크인 태그에 숫자', checkIn(erin, 'erin', 'P2', H, { userTags: [1] }));
await allow('체크인 태그 10개 × 30자', checkIn(erin, 'erin', 'P2', H, { userTags: Array(10).fill('x'.repeat(30)) }));
await deny('체크인 좌표에 다른 키', checkIn(erin, 'erin', 'P2', H, { location: { lat: 37.5, lng: 127, blob: 'x'.repeat(1000) } }));
await deny('체크인 좌표가 숫자 아님', checkIn(erin, 'erin', 'P2', H, { location: { lat: '37.5', lng: 127 } }));
await deny('핀 좌표에 다른 키 (모든 사람 지도에 내려감)', checkIn(erin, 'erin', 'P2', H, {}, 'P2', { location: { lat: 37.5, lng: 127, blob: 'x'.repeat(1000) } }));
await deny('체크인 모르는 대화 스타일', checkIn(erin, 'erin', 'P2', H, { userStyle: 'x'.repeat(5000) }));
await allow('체크인 구글 사진·닉네임 사진', checkIn(erin, 'erin', 'P2', H, { userPhoto: 'data:image/svg+xml;charset=utf-8,%3Csvg%3E' }));
await deny('다른 장소에서 번개 열기', setDoc(doc(alice, 'events', 'b0'), event('alice', { placeId: 'P9' })));
await deny('번개 종료 26시간 뒤', setDoc(doc(alice, 'events', 'b0'), event('alice', { endAt: at(26 * H) })));
await deny('장소 없는 번개', setDoc(doc(alice, 'events', 'b0'), (({ placeId, ...rest }) => rest)(event('alice'))));
await deny('번개에 남을 참가자로 넣기', setDoc(doc(alice, 'events', 'b0'), event('alice', { attendees: ['alice', 'bob'] })));
await deny('번개에 모르는 필드', setDoc(doc(alice, 'events', 'b0'), event('alice', { hack: 1 })));
await allow('체크인한 장소에서 번개 열기', setDoc(doc(alice, 'events', 'b1'), event('alice')));
await deny('번개 좌표에 다른 키', setDoc(doc(alice, 'events', 'bjunk'), event('alice', { location: { lat: 37.5, lng: 127, junk: 'x'.repeat(1000) } })));
await deny('체크인 안 한 bob 참가', boltJoin(bob, 'b1', 'bob'));
await deny('다른 곳 체크인한 carol 참가', boltJoin(carol, 'b1', 'carol'));
await allow('bob P1 체크인', checkIn(bob, 'bob', 'P1'));
// 같은 uid를 여러 번 넣으면 인원 수가 부풀고, 수만 번이면 문서가 1MB에 차서 아무도 참가·나가기를 못 한다
await deny('번개에 내 uid 500번 넣기 (인원 부풀리기)', updateDoc(doc(bob, 'events', 'b1'), { attendees: ['alice', ...Array(500).fill('bob')], 'attendeeNames.bob': 'bob' }));
await allow('같은 곳 체크인한 bob 참가', boltJoin(bob, 'b1', 'bob'));
await deny('참가 중에 내 uid 한 번 더', updateDoc(doc(bob, 'events', 'b1'), { attendees: ['alice', 'bob', 'bob'] }));
await deny('나가며 남도 빼기', updateDoc(doc(bob, 'events', 'b1'), { attendees: [] }));
await allow('이미 참가 중에 다시 참가 (목록 그대로)', boltJoin(bob, 'b1', 'bob'));
await deny('bob이 carol 추가', boltJoin(bob, 'b1', 'carol'));
await deny('bob이 연 사람 이름 바꾸기', updateDoc(doc(bob, 'events', 'b1'), { 'attendeeNames.alice': '사칭' }));
await deny('bob이 연 사람 사진 바꾸기', updateDoc(doc(bob, 'events', 'b1'), { 'attendeePhotos.alice': 'https://evil.example/p.gif' }));
await deny('참가자 수 조작', updateDoc(doc(bob, 'events', 'b1'), { attendeeCount: 999 }));
await deny('내 이름 1만 자', updateDoc(doc(bob, 'events', 'b1'), { 'attendeeNames.bob': 'x'.repeat(10000) }));
await deny('번개 만든 사람 사진 외부 주소', setDoc(doc(bob, 'events', 'bx'), event('bob', { creatorPhoto: 'https://evil.example/p.gif' })));
await allow('bob 번개 나가기', boltLeave(bob, 'b1', 'bob'));
await allow('erin 만료된 체크인', checkIn(erin, 'erin', 'P1', -60e3));
await deny('체크인 만료된 erin 참가', boltJoin(erin, 'b1', 'erin'));

// ── 체크인 공개 범위 · 익명 핀 ── (지금: alice·bob P1, carol OTHER, erin P1 만료)
const listAt = (db, placeId) => getDocs(query(collection(db, 'checkins'), where('placeId', '==', placeId)));
await allow('같은 장소 체크인 목록', listAt(bob, 'P1'));
await deny('다른 장소에서 P1 목록 보기', listAt(carol, 'P1'));
await deny('만료된 체크인으로 목록 보기', listAt(erin, 'P1'));
await deny('전체 체크인 목록', getDocs(collection(bob, 'checkins')));
await allow('같은 장소 사람 체크인 읽기', getDoc(doc(bob, 'checkins', 'alice')));
await deny('다른 장소 사람 체크인 읽기', getDoc(doc(carol, 'checkins', 'alice')));
await allow('익명 핀은 누구나 읽기', getDocs(collection(carol, 'pins')));
await deny('핀 수정', updateDoc(doc(carol, 'pins', pinOf.alice), { placeId: 'X' }));
await deny('남의 핀 삭제', deleteDoc(doc(carol, 'pins', pinOf.alice)));
await deny('남의 이름으로 핀 생성', setDoc(doc(carol, 'pins', 'fake'), { placeId: 'P1', placeName: 'P1', location: { lat: 0, lng: 0 }, expiresAt: at(H) }));

// ── 커피챗 신청: 같은 장소 체크인끼리만 ──
const req = (from, to, placeId = 'P1') => ({ fromUserId: from, fromUserName: from, fromUserPhoto: '', toUserId: to, placeId, placeName: '카페', status: 'pending', expiresAt: at(30 * 60e3) });
await deny('다른 장소에서 원격 신청', setDoc(doc(carol, 'chat_requests', 'rx1'), req('carol', 'alice')));
await deny('다른 장소 사람에게 신청', setDoc(doc(bob, 'chat_requests', 'rx2'), req('bob', 'carol')));
await deny('나에게 신청', setDoc(doc(bob, 'chat_requests', 'rx3'), req('bob', 'bob')));
await deny('처음부터 수락 상태로 신청', setDoc(doc(bob, 'chat_requests', 'rx4'), { ...req('bob', 'alice'), status: 'accepted' }));
await deny('신청 만료 2시간 (TTL 우회)', setDoc(doc(bob, 'chat_requests', 'rx8'), { ...req('bob', 'alice'), expiresAt: at(2 * H) }));
await deny('신청 만료 없음', setDoc(doc(bob, 'chat_requests', 'rx9'), (({ expiresAt, ...r }) => r)(req('bob', 'alice'))));
await deny('신청 모르는 필드', setDoc(doc(bob, 'chat_requests', 'rx10'), { ...req('bob', 'alice'), isVip: true }));
await deny('신청 메시지 201자', setDoc(doc(bob, 'chat_requests', 'rx11'), { ...req('bob', 'alice'), message: 'x'.repeat(201) }));
await deny('신청 사진 외부 주소', setDoc(doc(bob, 'chat_requests', 'rx12'), { ...req('bob', 'alice'), fromUserPhoto: 'https://evil.example/p.gif' }));
await allow('같은 장소 사람에게 신청', setDoc(doc(bob, 'chat_requests', 'rx5'), req('bob', 'alice')));
await deny('보낸 사람이 수락', updateDoc(doc(bob, 'chat_requests', 'rx5'), { status: 'accepted' }));
await deny('받는 사람 바꾸기', updateDoc(doc(alice, 'chat_requests', 'rx5'), { toUserId: 'carol' }));
await allow('받은 사람이 거절', updateDoc(doc(alice, 'chat_requests', 'rx5'), { status: 'declined' }));
await deny('거절 후 다시 수락', updateDoc(doc(alice, 'chat_requests', 'rx5'), { status: 'accepted' }));
await allow('연 사람이 제목 수정', updateDoc(doc(alice, 'events', 'b1'), { title: '번개 2' }));
await deny('연 사람이 종료 시각 연장', updateDoc(doc(alice, 'events', 'b1'), { endAt: at(48 * H) }));
await deny('연 사람이 장소 변경', updateDoc(doc(alice, 'events', 'b1'), { placeId: 'P9' }));
await deny('남이 번개 삭제', deleteDoc(doc(bob, 'events', 'b1')));
await allow('연 사람이 번개 삭제', deleteDoc(doc(alice, 'events', 'b1')));
await deny('비로그인 번개 읽기', getDoc(doc(anon, 'events', 'b1')));

// ── placeStats ── (번개를 만들 때만 +1. 위에서 alice·bob은 P1, carol은 OTHER, dave는 LEGACY에 체크인)
const stat = (eventId) => ({ placeId: 'P1', totalEvents: increment(1), lastEventAt: serverTimestamp(), lastEventId: eventId });
const withEvent = (db, uid, statOverride, eventOver = {}, statDoc = 'P1') => {
  const ref = doc(collection(db, 'events'));
  const b = writeBatch(db);
  b.set(ref, event(uid, eventOver));
  b.set(doc(db, 'placeStats', statDoc), (statOverride ?? stat)(ref.id), { merge: true });
  return b.commit().then(() => ref.id);
};
await deny('이벤트 없이 placeStats 생성', setDoc(doc(alice, 'placeStats', 'P1'), { placeId: 'P1', totalEvents: 1, lastEventAt: serverTimestamp(), lastEventId: 'nope' }));
let e1;
await allow('이벤트 + placeStats batch 생성', withEvent(alice, 'alice').then(id => { e1 = id; }));
await allow('두 번째 이벤트로 +1', withEvent(bob, 'bob'));
await deny('기존 이벤트 재사용 +1', setDoc(doc(alice, 'placeStats', 'P1'), stat(e1), { merge: true }));
await deny('새 이벤트와 함께 +2 증가', withEvent(alice, 'alice', (id) => ({ ...stat(id), totalEvents: increment(2) })));
await deny('다른 장소 번개로 이 장소 +1', withEvent(carol, 'carol', undefined, { placeId: 'OTHER' }));
// 정리 스크립트 이후의 운영 데이터 모양 (lastEventId 없음) — 관리자 REST로 규칙 우회해 시드
const seedLegacy = () => fetch(
  `http://127.0.0.1:8080/v1/projects/demo-matcha/databases/${DB_ID}/documents/placeStats/LEGACY`,
  {
    method: 'PATCH',
    headers: { Authorization: 'Bearer owner', 'Content-Type': 'application/json' },
    body: JSON.stringify({ fields: {
      placeId: { stringValue: 'LEGACY' }, totalEvents: { integerValue: '2' }, lastEventAt: { timestampValue: new Date().toISOString() },
    } }),
  },
).then(r => { if (!r.ok) throw new Error(`seed ${r.status}`); });
await allow('lastEventId 없는 기존 문서에 +1', seedLegacy().then(() =>
  withEvent(dave, 'dave', (id) => ({ ...stat(id), placeId: 'LEGACY' }), { placeId: 'LEGACY' }, 'LEGACY')));
await deny('lastEventId 없는 기존 문서에 이벤트 없이 +1', setDoc(doc(alice, 'placeStats', 'LEGACY'), { totalEvents: increment(1), lastEventAt: serverTimestamp() }, { merge: true }));

await deny('비로그인 placeStats 읽기', getDoc(doc(anon, 'placeStats', 'P1')));
await deny('비로그인 placeStats 쓰기', setDoc(doc(anon, 'placeStats', 'P2'), { placeId: 'P2', totalEvents: 1 }));
await deny('placeName 저장', updateDoc(doc(alice, 'placeStats', 'P1'), { placeName: 'x' }));

// ── marks: 공개 범위 ──
const mark = (over = {}) => ({
  creatorId: 'alice', creatorName: 'A', creatorPhoto: '', placeName: '카페',
  location: { lat: 37.5, lng: 127 }, memo: '', visibility: 'private', sharedWith: [], createdAt: serverTimestamp(), ...over,
});
await allow('나만 보기 마킹 생성', setDoc(doc(alice, 'marks', 'k1'), mark()));
await deny('마킹 좌표에 다른 키', setDoc(doc(alice, 'marks', 'kjunk'), mark({ location: { lat: 37.5, lng: 127, junk: 'x'.repeat(1000) } })));
await allow('작성자는 나만 보기 마킹 읽기', getDoc(doc(alice, 'marks', 'k1')));
await deny('다른 사람은 나만 보기 마킹 못 읽음', getDoc(doc(bob, 'marks', 'k1')));
await deny('비로그인은 마킹 못 읽음', getDoc(doc(anon, 'marks', 'k1')));
await deny('나만 보기인데 sharedWith에 사람 넣기', setDoc(doc(alice, 'marks', 'k2'), mark({ sharedWith: ['bob'] })));
await deny('공유인데 sharedWith 비우기', setDoc(doc(alice, 'marks', 'k3'), mark({ visibility: 'shared' })));
await deny('visibility 없이 생성', setDoc(doc(alice, 'marks', 'k4'), (({ visibility, ...m }) => m)(mark())));
await deny('이상한 visibility 값', setDoc(doc(alice, 'marks', 'k5'), mark({ visibility: 'public' })));
await deny('자기 자신을 sharedWith에', setDoc(doc(alice, 'marks', 'k6'), mark({ visibility: 'shared', sharedWith: ['alice'] })));
await deny('남의 이름으로 마킹 생성', setDoc(doc(bob, 'marks', 'k7'), mark()));
await allow('공유 마킹 생성', setDoc(doc(alice, 'marks', 's1'), mark({ visibility: 'shared', sharedWith: ['bob'] })));
await allow('공유받은 사람은 읽기', getDoc(doc(bob, 'marks', 's1')));
await deny('공유받지 않은 사람은 못 읽음', getDoc(doc(carol, 'marks', 's1')));
await deny('작성자도 수정 불가 (앱은 만들기·삭제만)', updateDoc(doc(alice, 'marks', 's1'), { memo: '피싱 링크' }));
await deny('모르는 필드', setDoc(doc(alice, 'marks', 'k8'), mark({ isAdmin: true })));
await deny('메모 501자', setDoc(doc(alice, 'marks', 'k9'), mark({ memo: 'x'.repeat(501) })));
await deny('작성자 이름 101자', setDoc(doc(alice, 'marks', 'k10'), mark({ creatorName: 'x'.repeat(101) })));
await deny('사진에 javascript 주소', setDoc(doc(alice, 'marks', 'k11'), mark({ creatorPhoto: 'javascript:alert(1)' })));
await allow('일정 있는 마킹', setDoc(doc(alice, 'marks', 'k12'), mark({ scheduledAt: at(D) })));
await deny('공유받은 사람이 마킹 수정', setDoc(doc(alice, 'marks', 's2'), mark({ visibility: 'shared', sharedWith: ['bob'] }))
  .then(() => updateDoc(doc(bob, 'marks', 's2'), { memo: 'x' })));
await deny('작성자 바꾸기', updateDoc(doc(alice, 'marks', 's2'), { creatorId: 'bob' }));
await deny('공유받은 사람이 삭제', deleteDoc(doc(bob, 'marks', 's2')));
await allow('작성자 삭제', deleteDoc(doc(alice, 'marks', 's2')));

// ── 명함(cards) ──
const CHAT_EXP = at(D);
await setDoc(doc(bob, 'chat_requests', 'cc1'), req('bob', 'alice'));
const chat = (over = {}) => ({
  participants: ['bob', 'alice'], placeId: 'P1', placeName: '카페', requestId: 'cc1', createdAt: Timestamp.now(), expiresAt: CHAT_EXP,
  participantNames: { bob: 'bob', alice: 'Alice' }, participantPhotos: { bob: '', alice: '' }, ...over,
});
await deny('수락 전 채팅방 생성', setDoc(doc(alice, 'chats', 'cc1'), chat()));
await updateDoc(doc(alice, 'chat_requests', 'cc1'), { status: 'accepted' });
await deny('요청 없이 가짜 채팅방', setDoc(doc(carol, 'chats', 'nope'), chat({ participants: ['carol', 'bob'], requestId: 'nope' })));
await deny('보낸 쪽이 채팅방 생성', setDoc(doc(bob, 'chats', 'cc1'), chat()));
await deny('남의 요청으로 채팅방 생성', setDoc(doc(carol, 'chats', 'cc1'), chat({ participants: ['carol', 'bob'] })));
await deny('채팅방 ID ≠ 요청 ID (요청 하나로 여러 방)', setDoc(doc(alice, 'chats', 'cc2'), chat()));
await deny('만료 2100년 (TTL 우회)', setDoc(doc(alice, 'chats', 'cc1'), chat({ expiresAt: at(75 * 365 * D) })));
await deny('만료 없음', setDoc(doc(alice, 'chats', 'cc1'), (({ expiresAt, ...c }) => c)(chat())));
await deny('상대 이름 사칭', setDoc(doc(alice, 'chats', 'cc1'), chat({ participantNames: { bob: '사칭', alice: 'Alice' } })));
await deny('상대 사진 바꾸기', setDoc(doc(alice, 'chats', 'cc1'), chat({ participantPhotos: { bob: 'https://evil', alice: '' } })));
await deny('모르는 필드', setDoc(doc(alice, 'chats', 'cc1'), chat({ isAdmin: true })));
await deny('장소 바꾸기', setDoc(doc(alice, 'chats', 'cc1'), chat({ placeName: '다른 곳' })));
await allow('수락한 사람이 채팅방 생성', setDoc(doc(alice, 'chats', 'cc1'), chat()));
await deny('같은 요청으로 다시 생성 (덮어쓰기)', setDoc(doc(alice, 'chats', 'cc1'), chat({ expiresAt: at(2 * D) })));
await allow('내 실명 공개', updateDoc(doc(bob, 'chats', 'cc1'), { 'participantNames.bob': 'Bob Lee', 'participantLinks.bob': 'https://linkedin.com/in/bob' }));
await deny('상대 이름 바꾸기', updateDoc(doc(bob, 'chats', 'cc1'), { 'participantNames.alice': '사칭' }));
await deny('채팅 마지막 메시지 시각에 문자열 (문서 채우기)', updateDoc(doc(bob, 'chats', 'cc1'), { lastMessageAt: 'x'.repeat(1000) }));
await deny('채팅 종료 시각에 문자열 (문서 채우기)', updateDoc(doc(bob, 'chats', 'cc1'), { endedAt: 'x'.repeat(1000) }));
await allow('채팅 마지막 메시지 (앱 sendMessage)', updateDoc(doc(bob, 'chats', 'cc1'), { lastMessage: '사진', lastMessageAt: serverTimestamp() }));
await deny('참가자 끼워 넣기', updateDoc(doc(bob, 'chats', 'cc1'), { participants: ['bob', 'alice', 'carol'] }));
await deny('요청 ID 바꾸기', updateDoc(doc(bob, 'chats', 'cc1'), { requestId: 'other' }));
const msg = (over = {}) => ({ senderId: 'bob', text: 'hi', createdAt: Timestamp.now(), expiresAt: CHAT_EXP, ...over });
await allow('참가자 메시지', setDoc(doc(bob, 'chats', 'cc1', 'messages', 'm1'), msg()));
await deny('남의 채팅방에 메시지', setDoc(doc(carol, 'chats', 'cc1', 'messages', 'm2'), msg({ senderId: 'carol' })));
await deny('메시지 2001자', setDoc(doc(bob, 'chats', 'cc1', 'messages', 'm3'), msg({ text: 'x'.repeat(2001) })));
await deny('만료 없는 메시지 (영구 보관)', setDoc(doc(bob, 'chats', 'cc1', 'messages', 'm4'), (({ expiresAt, ...m }) => m)(msg())));
await deny('채팅방보다 늦게 만료', setDoc(doc(bob, 'chats', 'cc1', 'messages', 'm5'), msg({ expiresAt: at(10 * D) })));
// 규칙에 적힌 버킷 = 앱 설정의 버킷이어야 '내 폴더에 올린 사진'이 통과한다
const { storageBucket } = JSON.parse(readFileSync(new URL('../firebase-applet-config.json', import.meta.url)));
const BUCKET = `https://firebasestorage.googleapis.com/v0/b/${storageBucket}/o/`;
const upl = (kind, room, uid) => `${BUCKET}${kind}%2F${room}%2F${uid}%2F1700000000000_IMG%20001.jpg?alt=media&token=0b7c-11ef-9a3d`;
await allow('내 폴더에 올린 사진', setDoc(doc(bob, 'chats', 'cc1', 'messages', 'm6'), msg({ imageUrl: upl('chats', 'cc1', 'bob') })));
await deny('외부 사진 주소 (IP 추적)', setDoc(doc(bob, 'chats', 'cc1', 'messages', 'm7'), msg({ imageUrl: 'https://evil.example/p.gif' })));
await deny('남의 폴더 사진', setDoc(doc(bob, 'chats', 'cc1', 'messages', 'm8'), msg({ imageUrl: upl('chats', 'cc1', 'alice') })));
await deny('다른 버킷 사진', setDoc(doc(bob, 'chats', 'cc1', 'messages', 'm9'), msg({ imageUrl: upl('chats', 'cc1', 'bob').replace(storageBucket, 'attacker.appspot.com') })));
await deny('상대 사진을 외부 주소로', updateDoc(doc(bob, 'chats', 'cc1'), { 'participantPhotos.bob': 'https://evil.example/p.gif' }));

// ── 오픈채팅 메시지 ──
const room = (uid, over = {}) => ({
  id: `P1_${uid}`, placeId: 'P1', placeName: '카페', creatorId: uid, creatorName: uid, creatorPhoto: '', description: '',
  members: [uid], memberNames: { [uid]: uid }, memberPhotos: { [uid]: '' }, createdAt: Timestamp.now(), ...over,
});
const roomJoin = (db, uid, name = uid) => updateDoc(doc(db, 'openRooms', 'P1_alice'), { members: arrayUnion(uid), [`memberNames.${uid}`]: name, [`memberPhotos.${uid}`]: '' });
await deny('오픈채팅방에 남을 멤버로 넣어 생성', setDoc(doc(alice, 'openRooms', 'P1_alice'), room('alice', { members: ['alice', 'bob', 'carol'] })));
await deny('오픈채팅방 남 이름 넣어 생성', setDoc(doc(alice, 'openRooms', 'P1_alice'), room('alice', { memberNames: { alice: 'alice', bob: '욕설' } })));
await deny('오픈채팅방 모르는 필드', setDoc(doc(alice, 'openRooms', 'P1_alice'), room('alice', { pinned: true })));
await deny('오픈채팅방 설명 201자', setDoc(doc(alice, 'openRooms', 'P1_alice'), room('alice', { description: 'x'.repeat(201) })));
await deny('남의 방 ID로 생성', setDoc(doc(bob, 'openRooms', 'P1_alice'), room('bob', { id: 'P1_alice' })));
await deny('체크인 안 한 곳에 오픈채팅방 생성', setDoc(doc(carol, 'openRooms', 'P1_carol'), room('carol')));
await allow('오픈채팅방 생성', setDoc(doc(alice, 'openRooms', 'P1_alice'), room('alice')));
await deny('다른 곳에 체크인한 carol 참가', roomJoin(carol, 'carol'));
await deny('오픈채팅방에 내 uid 500번 넣기 (인원 부풀리기)', updateDoc(doc(bob, 'openRooms', 'P1_alice'), { members: ['alice', ...Array(500).fill('bob')], 'memberNames.bob': 'bob', 'memberPhotos.bob': '' }));
await allow('같은 곳에 체크인한 bob 참가', roomJoin(bob, 'bob'));
await deny('멤버가 내 uid 한 번 더', updateDoc(doc(bob, 'openRooms', 'P1_alice'), { members: ['alice', 'bob', 'bob'] }));
await deny('나가며 방장도 빼기', updateDoc(doc(bob, 'openRooms', 'P1_alice'), { members: [] }));
await allow('이미 멤버인데 다시 참가 (목록 그대로)', roomJoin(bob, 'bob'));
await deny('참가하며 남도 끼워 넣기', updateDoc(doc(carol, 'openRooms', 'P1_alice'), { members: arrayUnion('carol', 'dave') }));
await deny('남의 닉네임 바꾸기', updateDoc(doc(bob, 'openRooms', 'P1_alice'), { 'memberNames.alice': '사칭' }));
await deny('남의 사진 바꾸기', updateDoc(doc(bob, 'openRooms', 'P1_alice'), { 'memberPhotos.alice': 'https://evil' }));
await deny('비회원이 이름만 넣기', updateDoc(doc(carol, 'openRooms', 'P1_alice'), { 'memberNames.carol': 'c' }));
await deny('마지막 메시지 2001자', updateDoc(doc(bob, 'openRooms', 'P1_alice'), { lastMessage: 'x'.repeat(2001) }));
await deny('오픈채팅 마지막 메시지 시각에 문자열 (문서 채우기)', updateDoc(doc(bob, 'openRooms', 'P1_alice'), { lastMessageAt: 'x'.repeat(1000) }));
await allow('오픈채팅 마지막 메시지 시각', updateDoc(doc(bob, 'openRooms', 'P1_alice'), { lastMessageAt: serverTimestamp() }));
// 방 문서는 로그인한 누구나 읽는다 (장소 시트의 방 목록) → 메시지 본문(lastMessage)은 두지 않는다. 예전 값은 지우기만
await deny('멤버가 방 문서에 메시지 본문 쓰기', updateDoc(doc(bob, 'openRooms', 'P1_alice'), { lastMessage: '제 번호 010-1234-5678', lastMessageAt: serverTimestamp() }));
await deny('멤버가 방 문서에 빈 본문 쓰기', updateDoc(doc(bob, 'openRooms', 'P1_alice'), { lastMessage: '' }));
// 예전 앱이 남긴 본문 — 관리자 REST로 규칙 우회해 시드
const seedRoomText = () => fetch(
  `http://127.0.0.1:8080/v1/projects/demo-matcha/databases/${DB_ID}/documents/openRooms/P1_alice?updateMask.fieldPaths=lastMessage`,
  {
    method: 'PATCH',
    headers: { Authorization: 'Bearer owner', 'Content-Type': 'application/json' },
    body: JSON.stringify({ fields: { lastMessage: { stringValue: '예전 메시지 본문' } } }),
  },
).then(r => { if (!r.ok) throw new Error(`seed ${r.status}`); });
await allow('예전 본문이 남은 방에서 내 닉네임 바꾸기', seedRoomText().then(() => updateDoc(doc(bob, 'openRooms', 'P1_alice'), { 'memberNames.bob': 'bob' })));
// 앱 sendOpenMessage: 메시지를 쓰고 방에는 시각만, 예전 본문은 지운다
const sendOpen = (db, uid, text) => setDoc(doc(collection(db, 'openRooms', 'P1_alice', 'messages')), {
  senderId: uid, senderName: uid, senderPhoto: '', text, createdAt: Timestamp.now(), expiresAt: at(D),
}).then(() => updateDoc(doc(db, 'openRooms', 'P1_alice'), { lastMessage: deleteField(), lastMessageAt: serverTimestamp() }));
await allow('앱 메시지 보내기 (방에는 시각만)', sendOpen(bob, 'bob', '제 번호 010-1234-5678'));
await allow('보낸 뒤 비회원이 방 문서를 읽어도 메시지 본문 없음', getDoc(doc(carol, 'openRooms', 'P1_alice')).then(s => {
  if (!s.exists() || 'lastMessage' in s.data()) throw new Error('본문 노출');
}));
await allow('멤버가 예전 본문 지우기', seedRoomText().then(() => updateDoc(doc(bob, 'openRooms', 'P1_alice'), { lastMessage: deleteField() })));
await allow('본문 없는 방에 앱 메시지 보내기', sendOpen(bob, 'bob', '두 번째'));
await allow('내 닉네임 바꾸기', updateDoc(doc(bob, 'openRooms', 'P1_alice'), { 'memberNames.bob': 'Bobby' }));
await allow('오픈채팅방 나가기', updateDoc(doc(bob, 'openRooms', 'P1_alice'), { members: arrayRemove('bob') }));
const omsg = (over = {}) => ({ senderId: 'alice', senderName: 'alice', senderPhoto: '', text: 'hi', createdAt: Timestamp.now(), expiresAt: at(D), ...over });
await allow('오픈채팅 메시지 (24시간 만료)', setDoc(doc(alice, 'openRooms', 'P1_alice', 'messages', 'o1'), omsg()));
await deny('오픈채팅 만료 없음', setDoc(doc(alice, 'openRooms', 'P1_alice', 'messages', 'o2'), (({ expiresAt, ...m }) => m)(omsg())));
await deny('오픈채팅 만료 30일', setDoc(doc(alice, 'openRooms', 'P1_alice', 'messages', 'o3'), omsg({ expiresAt: at(30 * D) })));
await deny('오픈채팅 비회원 메시지', setDoc(doc(bob, 'openRooms', 'P1_alice', 'messages', 'o4'), omsg({ senderId: 'bob' })));
await deny('오픈채팅 남 이름으로 메시지 (사칭)', setDoc(doc(alice, 'openRooms', 'P1_alice', 'messages', 'o5'), omsg({ senderName: '운영자' })));
await deny('오픈채팅 사진 바꿔 메시지', setDoc(doc(alice, 'openRooms', 'P1_alice', 'messages', 'o6'), omsg({ senderPhoto: 'https://evil.example/p.gif' })));
await deny('오픈채팅 외부 사진', setDoc(doc(alice, 'openRooms', 'P1_alice', 'messages', 'o7'), omsg({ imageUrl: 'https://evil.example/p.gif' })));
await allow('오픈채팅 내 폴더 사진', setDoc(doc(alice, 'openRooms', 'P1_alice', 'messages', 'o8'), omsg({ imageUrl: upl('openRooms', 'P1_alice', 'alice') })));
await allow('참여 중인 방에서 닉네임·사진 바꾸기 (체크인 없어도)', updateDoc(doc(alice, 'openRooms', 'P1_alice'), { 'memberNames.alice': '새 닉네임', 'memberPhotos.alice': 'data:image/svg+xml;charset=utf-8,%3Csvg%3E' }));
await allow('바뀐 닉네임으로 메시지', setDoc(doc(alice, 'openRooms', 'P1_alice', 'messages', 'o9'), omsg({ senderName: '새 닉네임', senderPhoto: 'data:image/svg+xml;charset=utf-8,%3Csvg%3E' })));
const ALICE = { uid: 'alice', nickname: '앨리스 & <co>' };
await allow('앱 아바타(uid 색)로 방 프로필 바꾸기', updateDoc(doc(alice, 'openRooms', 'P1_alice'), { 'memberNames.alice': publicName(ALICE), 'memberPhotos.alice': publicPhoto(ALICE) }));
await allow('앱 아바타로 메시지', setDoc(doc(alice, 'openRooms', 'P1_alice', 'messages', 'o10'), omsg({ senderName: publicName(ALICE), senderPhoto: publicPhoto(ALICE) })));
const card = (over = {}) => ({
  fromUid: 'alice', name: 'Alice Kim', photo: '', field: '디자인', lookingFor: '클라이언트',
  linkedin: 'https://www.linkedin.com/in/alice', email: '', chatId: 'cc1', placeName: '카페',
  createdAt: Timestamp.now(), ...over,
});
await allow('채팅 상대에게 명함 보내기', setDoc(doc(alice, 'users', 'bob', 'cards', 'alice'), card()));
await allow('명함 다시 보내기 (덮어쓰기)', setDoc(doc(alice, 'users', 'bob', 'cards', 'alice'), card({ email: 'a@x.com' })));
await allow('받은 사람은 읽기', getDoc(doc(bob, 'users', 'bob', 'cards', 'alice')));
await deny('보낸 사람은 못 읽음', getDoc(doc(alice, 'users', 'bob', 'cards', 'alice')));
await deny('채팅 안 한 사람에게 보내기', setDoc(doc(alice, 'users', 'carol', 'cards', 'alice'), card()));
await deny('남인 척 보내기', setDoc(doc(carol, 'users', 'bob', 'cards', 'alice'), card()));
await deny('남의 채팅방을 빌려 보내기', setDoc(doc(carol, 'users', 'bob', 'cards', 'carol'), card({ fromUid: 'carol' })));
await deny('링크드인 아닌 링크', setDoc(doc(alice, 'users', 'bob', 'cards', 'alice'), card({ linkedin: 'javascript:alert(1)' })));
await allow('앱에서 올린 사진(data URL)', setDoc(doc(alice, 'users', 'bob', 'cards', 'alice'), card({ photo: 'data:image/jpeg;base64,' + 'A'.repeat(40000) })));
await deny('사진에 이상한 주소', setDoc(doc(alice, 'users', 'bob', 'cards', 'alice'), card({ photo: 'javascript:alert(1)' })));
await deny('모르는 필드', setDoc(doc(alice, 'users', 'bob', 'cards', 'alice'), card({ phone: '010' })));
await deny('보낸 사람이 삭제', deleteDoc(doc(alice, 'users', 'bob', 'cards', 'alice')));
await allow('받은 사람이 삭제', deleteDoc(doc(bob, 'users', 'bob', 'cards', 'alice')));

// ── 신고·추천(feedback) ── (cc1: alice·bob 채팅)
const fb = (over = {}) => ({ fromUserId: 'alice', toUserId: 'bob', chatId: 'cc1', kind: 'report', note: '', isReview: false, createdAt: Timestamp.now(), ...over });
await deny('대화 안 한 사람 신고', setDoc(doc(carol, 'feedback', 'cc1_carol'), fb({ fromUserId: 'carol' })));
await deny('채팅 밖 사람을 신고', setDoc(doc(alice, 'feedback', 'cc1_alice'), fb({ toUserId: 'carol' })));
await deny('공개 리뷰로 저장', setDoc(doc(alice, 'feedback', 'cc1_alice'), fb({ isReview: true })));
await deny('신고 메모 501자', setDoc(doc(alice, 'feedback', 'cc1_alice'), fb({ note: 'x'.repeat(501) })));
await deny('모르는 종류', setDoc(doc(alice, 'feedback', 'cc1_alice'), fb({ kind: 'ban' })));
await deny('ID 규칙 우회 (여러 번 신고)', setDoc(doc(alice, 'feedback', 'random'), fb()));
await allow('채팅 상대 신고', setDoc(doc(alice, 'feedback', 'cc1_alice'), fb()));
await deny('같은 채팅방 재신고 (덮어쓰기)', setDoc(doc(alice, 'feedback', 'cc1_alice'), fb({ note: '또' })));
await allow('받은 사람 읽기', getDoc(doc(bob, 'feedback', 'cc1_alice')));
await deny('제3자 읽기', getDoc(doc(carol, 'feedback', 'cc1_alice')));
await allow('채팅 종료 (앱 endChat)', updateDoc(doc(alice, 'chats', 'cc1'), { endedAt: Timestamp.now() }));

// ── 예전 규칙으로 저장된 사진(lh가 아닌 구글 주소)이 있는 사용자 ──
// 규칙을 우회해 예전 데이터를 심는다 (에뮬레이터 관리자 토큰)
const OLD_PHOTO = 'https://yt3.googleusercontent.com/ytc/old=s88-c-k';
const seed = (path, fields) => fetch(
  `http://127.0.0.1:8080/v1/projects/demo-matcha/databases/${DB_ID}/documents/${path}?${Object.keys(fields).map(k => 'updateMask.fieldPaths=' + k).join('&')}`,
  { method: 'PATCH', headers: { Authorization: 'Bearer owner', 'Content-Type': 'application/json' }, body: JSON.stringify({ fields }) },
).then(async r => { if (!r.ok) throw new Error(`seed ${r.status} ${await r.text()}`); });
await seed('chats/legacy1', {
  participants: { arrayValue: { values: [{ stringValue: 'bob' }, { stringValue: 'alice' }] } },
  participantNames: { mapValue: { fields: { bob: { stringValue: 'bob' }, alice: { stringValue: 'old' } } } },
  participantPhotos: { mapValue: { fields: { bob: { stringValue: '' }, alice: { stringValue: OLD_PHOTO } } } },
  expiresAt: { timestampValue: new Date(Date.now() + 20 * H).toISOString() },
});
await allow('예전 사진 있는 채팅: 메시지 보내기 (사진 안 바꿈)', updateDoc(doc(alice, 'chats', 'legacy1'), { lastMessage: 'hi', lastMessageAt: serverTimestamp() }));
await allow('예전 사진 있는 채팅: 이름 공개, 사진은 앱이 비움', updateDoc(doc(alice, 'chats', 'legacy1'), {
  'participantNames.alice': 'Alice', 'participantPhotos.alice': storablePhoto(OLD_PHOTO), 'participantLinks.alice': '' }));
await deny('예전 사진 있는 채팅: 사진을 다시 lh 아닌 주소로', updateDoc(doc(alice, 'chats', 'legacy1'), { 'participantPhotos.alice': OLD_PHOTO }));
await allow('예전 사진 있는 채팅: 종료', updateDoc(doc(alice, 'chats', 'legacy1'), { endedAt: Timestamp.now() }));
// 앱이 보내기 전에 거르는 사진 = 규칙 pic()가 받는 사진
const photoCase = (name, input, want) => check(name, true, storablePhoto(input) === want ? Promise.resolve() : Promise.reject());
await photoCase('앱 사진 거르기: lh 아닌 구글 주소는 비움', OLD_PHOTO, '');
await photoCase('앱 사진 거르기: lh3 프로필 사진 유지', 'https://lh3.googleusercontent.com/a/x=s96-c', 'https://lh3.googleusercontent.com/a/x=s96-c');
await photoCase('앱 사진 거르기: 앱이 만든 jpeg 유지', 'data:image/jpeg;base64,AAAA', 'data:image/jpeg;base64,AAAA');
await photoCase('앱 사진 거르기: 호스트 뒤에 다른 도메인은 비움', 'https://lh3.googleusercontent.com.evil.com/a', '');
await photoCase('앱 사진 거르기: 줄바꿈 들어간 주소는 비움', 'https://lh3.googleusercontent.com/a\nx', '');

// 예전 규칙으로 저장된 사진(lh 아닌 주소)이 있는 오픈채팅 멤버
await seed('openRooms/legacyRoom', {
  id: { stringValue: 'legacyRoom' }, placeId: { stringValue: 'P1' }, creatorId: { stringValue: 'bob' },
  members: { arrayValue: { values: [{ stringValue: 'bob' }, { stringValue: 'alice' }] } },
  memberNames: { mapValue: { fields: { bob: { stringValue: 'bob' }, alice: { stringValue: 'alice' } } } },
  memberPhotos: { mapValue: { fields: { bob: { stringValue: '' }, alice: { stringValue: OLD_PHOTO } } } },
  lastMessage: { stringValue: '예전 본문' },
});
await allow('예전 사진 멤버: 메시지 보낸 뒤 방 갱신 (사진 안 바꿈)', updateDoc(doc(alice, 'openRooms', 'legacyRoom'), { lastMessage: deleteField(), lastMessageAt: serverTimestamp() }));
await deny('예전 사진 멤버: 사진을 다른 lh 아닌 주소로', updateDoc(doc(alice, 'openRooms', 'legacyRoom'), { 'memberPhotos.alice': 'https://yt4.googleusercontent.com/x' }));
await allow('예전 사진 멤버: 나가기', updateDoc(doc(alice, 'openRooms', 'legacyRoom'), { members: arrayRemove('alice') }));

// 이모지를 반으로 자르지 않기 (반쪽 이모지를 보내면 쓰기가 멈추고 뒤의 쓰기까지 막힌다)
const EMOJI_AT_CUT = 'x'.repeat(29) + '\u{1F375}차';
await check('글 자르기: 경계의 이모지는 통째로 뺌', true, clip(EMOJI_AT_CUT, 30) === 'x'.repeat(29) ? Promise.resolve() : Promise.reject());
const within = (p, ms = 10000) => Promise.race([p, new Promise((_, rej) => setTimeout(() => rej(new Error('timeout')), ms))]);
await allow('경계에 이모지 있는 예전 태그로 체크인 (멈추지 않음)', within(checkIn(erin, 'erin', 'P2', H, { userTags: [clip(EMOJI_AT_CUT, 30)] })));

// 마지막 메시지 시각은 서버 시각만
const FAR = Timestamp.fromDate(new Date('2999-01-01'));
await deny('채팅 마지막 메시지 시각을 먼 미래로 (목록 맨 위 고정)', updateDoc(doc(bob, 'chats', 'cc1'), { lastMessageAt: FAR }));
await deny('채팅 마지막 메시지 시각을 1분 뒤로', updateDoc(doc(bob, 'chats', 'cc1'), { lastMessageAt: at(60e3) }));
await seed('openRooms/lmRoom', {
  id: { stringValue: 'lmRoom' }, placeId: { stringValue: 'P1' }, creatorId: { stringValue: 'bob' },
  members: { arrayValue: { values: [{ stringValue: 'bob' }, { stringValue: 'alice' }] } },
  memberNames: { mapValue: { fields: { bob: { stringValue: 'bob' }, alice: { stringValue: 'alice' } } } },
  memberPhotos: { mapValue: { fields: { bob: { stringValue: '' }, alice: { stringValue: '' } } } },
});
await deny('오픈채팅 마지막 메시지 시각을 먼 미래로 (목록 맨 위 고정)', updateDoc(doc(bob, 'openRooms', 'lmRoom'), { lastMessageAt: FAR }));
await deny('오픈채팅 마지막 메시지 시각을 1분 뒤로', updateDoc(doc(bob, 'openRooms', 'lmRoom'), { lastMessageAt: at(60e3) }));
await allow('오픈채팅 마지막 메시지 시각 = 서버 시각', updateDoc(doc(bob, 'openRooms', 'lmRoom'), { lastMessageAt: serverTimestamp() }));

// 번개 이름·사진 항목은 참가자만
await seed('events/bghost', {
  creatorId: { stringValue: 'alice' }, placeId: { stringValue: 'P1' }, endAt: { timestampValue: new Date(Date.now() + 2 * H).toISOString() },
  attendees: { arrayValue: { values: [{ stringValue: 'alice' }, { stringValue: 'bob' }] } },
  attendeeNames: { mapValue: { fields: { alice: { stringValue: 'alice' }, bob: { stringValue: 'bob' } } } },
  attendeePhotos: { mapValue: { fields: { alice: { stringValue: '' }, bob: { stringValue: '' } } } },
});
await deny('참가 안 한 사람이 번개에 자기 이름 쓰기', updateDoc(doc(carol, 'events', 'bghost'), { 'attendeeNames.carol': 'ghost' }));
await deny('참가 안 한 사람이 번개에 자기 사진 쓰기', updateDoc(doc(carol, 'events', 'bghost'), { 'attendeePhotos.carol': '' }));
await allow('참가자는 번개에서 자기 이름 바꾸기', updateDoc(doc(bob, 'events', 'bghost'), { 'attendeeNames.bob': 'Bob' }));
await allow('참가자는 번개에서 나가기 (이름 항목은 그대로)', updateDoc(doc(bob, 'events', 'bghost'), { attendees: arrayRemove('bob') }));
await deny('나간 사람이 번개에 이름 다시 쓰기', updateDoc(doc(bob, 'events', 'bghost'), { 'attendeeNames.bob': 'again' }));

console.log(failed ? `\n${failed}개 실패` : '\n전부 통과');
process.exit(failed ? 1 : 0);
