import { initializeApp } from 'firebase/app';
import { initializeAppCheck, ReCaptchaEnterpriseProvider } from 'firebase/app-check';
import { initializeAuth, indexedDBLocalPersistence, browserLocalPersistence, inMemoryPersistence, browserPopupRedirectResolver, connectAuthEmulator } from 'firebase/auth';
import { getFirestore, connectFirestoreEmulator } from 'firebase/firestore';
import { getStorage, connectStorageEmulator } from 'firebase/storage';
import { getAnalytics, isSupported } from 'firebase/analytics';
import firebaseConfig from '../../../firebase-applet-config.json';

// 검증 모드 (MATCHA_EMULATORS=1, .claude/skills/verify-matcha): 로컬 에뮬레이터에만 붙는다.
// 프로젝트 ID를 demo-로 바꿔 두어, 에뮬레이터 연결이 빠져도 요청이 운영 프로젝트로 갈 수 없다
const EMULATORS = process.env.MATCHA_EMULATORS === '1';
const app = initializeApp(EMULATORS ? { ...firebaseConfig, projectId: 'demo-matcha' } : firebaseConfig);

// App Check: 요청이 우리 사이트의 실제 브라우저에서 왔는지 reCAPTCHA로 증명한다 (스크립트·봇 직접 호출 차단).
// 다른 서비스보다 먼저 켜야 첫 요청부터 토큰이 붙는다. 키가 없으면 끈다 (에뮬레이터·키 발급 전).
// 개발 서버에서는 디버그 토큰을 브라우저 콘솔에 찍는다 → Firebase 콘솔 App Check > 디버그 토큰에 등록
const siteKey = process.env.RECAPTCHA_SITE_KEY;
if (siteKey && !EMULATORS && import.meta.env.DEV) (self as any).FIREBASE_APPCHECK_DEBUG_TOKEN = true;
export const appCheck = siteKey && !EMULATORS
  ? initializeAppCheck(app, { provider: new ReCaptchaEnterpriseProvider(siteKey), isTokenAutoRefreshEnabled: true })
  : null;

export const db = getFirestore(app, (firebaseConfig as any).firestoreDatabaseId);
// ponytail: third-party iframe embeds (e.g. the portfolio sandbox viewer) can have
// IndexedDB/localStorage blocked by storage partitioning, which otherwise hangs
// onAuthStateChanged forever. Falling through to in-memory persistence keeps auth working.
export const auth = initializeAuth(app, {
  persistence: [indexedDBLocalPersistence, browserLocalPersistence, inMemoryPersistence],
  // initializeAuth는 getAuth와 달리 이걸 기본으로 넣어주지 않음 — 없으면 signInWithPopup이 auth/argument-error로 실패
  popupRedirectResolver: browserPopupRedirectResolver,
});
export const storage = getStorage(app);

if (EMULATORS) {
  connectAuthEmulator(auth, 'http://127.0.0.1:9099', { disableWarnings: true });
  connectFirestoreEmulator(db, '127.0.0.1', 8080);
  connectStorageEmulator(storage, '127.0.0.1', 9199);
}

isSupported().then((supported) => {
  if (supported && !EMULATORS) getAnalytics(app);
});
