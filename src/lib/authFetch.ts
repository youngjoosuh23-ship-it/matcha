import { onAuthStateChanged } from 'firebase/auth';
import { getToken } from 'firebase/app-check';
import { auth, appCheck } from './firebase/config';

function waitForAuth(): Promise<string | null> {
  return new Promise(resolve => {
    if (auth.currentUser) {
      auth.currentUser.getIdToken().then(resolve).catch(() => resolve(null));
      return;
    }
    const unsub = onAuthStateChanged(auth, user => {
      unsub();
      if (user) user.getIdToken().then(resolve).catch(() => resolve(null));
      else resolve(null);
    });
  });
}

export async function authFetch(input: string, init?: RequestInit): Promise<Response> {
  const token = await waitForAuth();
  const headers = new Headers(init?.headers);
  if (token) headers.set('Authorization', `Bearer ${token}`);
  // 우리 함수(관광 API 중계)는 이 헤더로 App Check를 검사한다
  const appCheckToken = appCheck ? (await getToken(appCheck).catch(() => null))?.token : undefined;
  if (appCheckToken) headers.set('X-Firebase-AppCheck', appCheckToken);
  return fetch(input, { ...init, headers });
}
