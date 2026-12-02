// firestore.rules 검증 (meetups, placeStats, marks). 실행:
//   firebase emulators:exec --only firestore --project demo-matcha "node scripts/test-firestore-rules.mjs"
import { initializeApp } from 'firebase/app';
import {
  getFirestore, connectFirestoreEmulator, doc, collection, setDoc, getDoc, getDocs, query, where, updateDoc, deleteDoc, writeBatch,
  arrayUnion, arrayRemove, deleteField, increment, serverTimestamp, Timestamp,
} from 'firebase/firestore';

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
const checkIn = (db, uid, placeId, expMs = H, extra = {}, pinPlace = placeId) => {
  const exp = at(expMs), pinId = pinOf[uid] = `pin${++pinSeq}`;
  const b = writeBatch(db);
  b.set(doc(db, 'checkins', uid), {
    userId: uid, placeId, placeName: placeId, location: { lat: 37.5, lng: 127 },
    checkInAt: serverTimestamp(), expiresAt: exp, userName: uid, userPhoto: '', userStyle: 'light', userTags: [], pinId, ...extra,
  });
  b.set(doc(db, 'pins', pinId), { placeId: pinPlace, placeName: placeId, location: { lat: 37.5, lng: 127 }, expiresAt: exp });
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
await deny('다른 장소에서 번개 열기', setDoc(doc(alice, 'events', 'b0'), event('alice', { placeId: 'P9' })));
await deny('번개 종료 26시간 뒤', setDoc(doc(alice, 'events', 'b0'), event('alice', { endAt: at(26 * H) })));
await deny('장소 없는 번개', setDoc(doc(alice, 'events', 'b0'), (({ placeId, ...rest }) => rest)(event('alice'))));
await deny('번개에 남을 참가자로 넣기', setDoc(doc(alice, 'events', 'b0'), event('alice', { attendees: ['alice', 'bob'] })));
await deny('번개에 모르는 필드', setDoc(doc(alice, 'events', 'b0'), event('alice', { hack: 1 })));
await allow('체크인한 장소에서 번개 열기', setDoc(doc(alice, 'events', 'b1'), event('alice')));
await deny('체크인 안 한 bob 참가', boltJoin(bob, 'b1', 'bob'));
await deny('다른 곳 체크인한 carol 참가', boltJoin(carol, 'b1', 'carol'));
await allow('bob P1 체크인', checkIn(bob, 'bob', 'P1'));
await allow('같은 곳 체크인한 bob 참가', boltJoin(bob, 'b1', 'bob'));
await deny('bob이 carol 추가', boltJoin(bob, 'b1', 'carol'));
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
const req = (from, to, placeId = 'P1') => ({ fromUserId: from, toUserId: to, placeId, status: 'pending', expiresAt: at(30 * 60e3) });
await deny('다른 장소에서 원격 신청', setDoc(doc(carol, 'chat_requests', 'rx1'), req('carol', 'alice')));
await deny('다른 장소 사람에게 신청', setDoc(doc(bob, 'chat_requests', 'rx2'), req('bob', 'carol')));
await deny('나에게 신청', setDoc(doc(bob, 'chat_requests', 'rx3'), req('bob', 'bob')));
await deny('처음부터 수락 상태로 신청', setDoc(doc(bob, 'chat_requests', 'rx4'), { ...req('bob', 'alice'), status: 'accepted' }));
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
await deny('나만 보기로 바꾸면서 sharedWith 유지', updateDoc(doc(alice, 'marks', 's1'), { visibility: 'private' }));
await allow('나만 보기로 바꾸며 sharedWith 비우기', updateDoc(doc(alice, 'marks', 's1'), { visibility: 'private', sharedWith: [] }));
await deny('나만 보기로 바뀐 뒤 예전 공유 대상은 못 읽음', getDoc(doc(bob, 'marks', 's1')));
await deny('공유받은 사람이 마킹 수정', setDoc(doc(alice, 'marks', 's2'), mark({ visibility: 'shared', sharedWith: ['bob'] }))
  .then(() => updateDoc(doc(bob, 'marks', 's2'), { memo: 'x' })));
await deny('작성자 바꾸기', updateDoc(doc(alice, 'marks', 's2'), { creatorId: 'bob' }));
await deny('공유받은 사람이 삭제', deleteDoc(doc(bob, 'marks', 's2')));
await allow('작성자 삭제', deleteDoc(doc(alice, 'marks', 's2')));

// ── 명함(cards) ──
const CHAT_EXP = at(D);
await setDoc(doc(bob, 'chat_requests', 'rq1'), req('bob', 'alice'));
await deny('수락 전 채팅방 생성', setDoc(doc(alice, 'chats', 'cc1'), { participants: ['bob', 'alice'], requestId: 'rq1' }));
await updateDoc(doc(alice, 'chat_requests', 'rq1'), { status: 'accepted' });
await deny('요청 없이 가짜 채팅방', setDoc(doc(carol, 'chats', 'cf'), { participants: ['carol', 'bob'], requestId: 'nope' }));
await deny('보낸 쪽이 채팅방 생성', setDoc(doc(bob, 'chats', 'cb'), { participants: ['bob', 'alice'], requestId: 'rq1' }));
await deny('남의 요청으로 채팅방 생성', setDoc(doc(carol, 'chats', 'cx'), { participants: ['carol', 'bob'], requestId: 'rq1' }));
await allow('수락한 사람이 채팅방 생성', setDoc(doc(alice, 'chats', 'cc1'), { participants: ['bob', 'alice'], requestId: 'rq1', expiresAt: CHAT_EXP, participantNames: { alice: 'Alice', bob: 'b' } }));
await allow('내 실명 공개', updateDoc(doc(bob, 'chats', 'cc1'), { 'participantNames.bob': 'Bob Lee', 'participantLinks.bob': 'https://linkedin.com/in/bob' }));
await deny('상대 이름 바꾸기', updateDoc(doc(bob, 'chats', 'cc1'), { 'participantNames.alice': '사칭' }));
await deny('참가자 끼워 넣기', updateDoc(doc(bob, 'chats', 'cc1'), { participants: ['bob', 'alice', 'carol'] }));
await deny('요청 ID 바꾸기', updateDoc(doc(bob, 'chats', 'cc1'), { requestId: 'other' }));
const msg = (over = {}) => ({ senderId: 'bob', text: 'hi', createdAt: Timestamp.now(), expiresAt: CHAT_EXP, ...over });
await allow('참가자 메시지', setDoc(doc(bob, 'chats', 'cc1', 'messages', 'm1'), msg()));
await deny('남의 채팅방에 메시지', setDoc(doc(carol, 'chats', 'cc1', 'messages', 'm2'), msg({ senderId: 'carol' })));
await deny('메시지 2001자', setDoc(doc(bob, 'chats', 'cc1', 'messages', 'm3'), msg({ text: 'x'.repeat(2001) })));
await deny('만료 없는 메시지 (영구 보관)', setDoc(doc(bob, 'chats', 'cc1', 'messages', 'm4'), (({ expiresAt, ...m }) => m)(msg())));
await deny('채팅방보다 늦게 만료', setDoc(doc(bob, 'chats', 'cc1', 'messages', 'm5'), msg({ expiresAt: at(10 * D) })));

// ── 오픈채팅 메시지 ──
await setDoc(doc(alice, 'openRooms', 'P1_alice'), { creatorId: 'alice', placeId: 'P1', members: ['alice'] });
const omsg = (over = {}) => ({ senderId: 'alice', senderName: 'A', senderPhoto: '', text: 'hi', createdAt: Timestamp.now(), expiresAt: at(D), ...over });
await allow('오픈채팅 메시지 (24시간 만료)', setDoc(doc(alice, 'openRooms', 'P1_alice', 'messages', 'o1'), omsg()));
await deny('오픈채팅 만료 없음', setDoc(doc(alice, 'openRooms', 'P1_alice', 'messages', 'o2'), (({ expiresAt, ...m }) => m)(omsg())));
await deny('오픈채팅 만료 30일', setDoc(doc(alice, 'openRooms', 'P1_alice', 'messages', 'o3'), omsg({ expiresAt: at(30 * D) })));
await deny('오픈채팅 비회원 메시지', setDoc(doc(bob, 'openRooms', 'P1_alice', 'messages', 'o4'), omsg({ senderId: 'bob' })));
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

console.log(failed ? `\n${failed}개 실패` : '\n전부 통과');
process.exit(failed ? 1 : 0);
