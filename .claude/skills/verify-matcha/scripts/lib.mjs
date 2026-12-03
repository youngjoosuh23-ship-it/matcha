// verify-matcha 공통 도구. 앱(http://127.0.0.1:3100)은 에뮬레이터 모드여야 한다 (doctor.sh로 확인).
import { createRequire } from 'node:module';
import { mkdirSync, writeFileSync } from 'node:fs';
import { execSync } from 'node:child_process';
import path from 'node:path';
const require = createRequire(new URL('../.deps/package.json', import.meta.url));
const { chromium } = require('playwright-core');

export const APP = 'http://127.0.0.1:3100';
export const PROJECT = 'demo-matcha';
export const DB = 'ai-studio-83469dda-d152-4d67-83ea-b50033ec8101';
// 기본 위치: 연남동 근처. 체크인은 장소 150m 안이어야 하므로 시나리오에서 장소 좌표로 바꾼다
export const YEONNAM = { latitude: 37.5626, longitude: 126.9254 };
const ROOT = execSync('git rev-parse --show-toplevel', { cwd: path.dirname(new URL(import.meta.url).pathname) }).toString().trim();

export function evidenceDir(runId, journey) {
  const dir = path.join(ROOT, '.verify-evidence', runId, journey);
  mkdirSync(dir, { recursive: true });
  return dir;
}

export async function openBrowser() {
  return chromium.launch({ channel: 'chrome', headless: process.env.HEADED !== '1' });
}

// 사용자 한 명 = 브라우저 컨텍스트 하나 (저장소·쿠키 분리). 폰 크기, 한국어, 위치 허용
export async function newUser(browser, { email, name, geo = YEONNAM }, dir) {
  const ctx = await browser.newContext({ viewport: { width: 390, height: 844 }, geolocation: geo, permissions: ['geolocation'], locale: 'ko-KR' });
  const page = await ctx.newPage();
  // errors = 처리되지 않은 예외 (실패 판정에 쓴다). consoleErrors = console.error 전부 (React 개발 경고 포함, 증거로만 남긴다)
  const errors = [], consoleErrors = [];
  page.on('console', (m) => { if (m.type() === 'error') consoleErrors.push(m.text()); });
  page.on('pageerror', (e) => errors.push(e.message));
  await page.goto(APP, { waitUntil: 'networkidle' });
  // 로그인 화면: 필수 동의 3개 → "Google로 시작하기" → 에뮬레이터 Google 팝업
  for (const cb of await page.getByRole('checkbox').all()) await cb.check();
  const [pop] = await Promise.all([ctx.waitForEvent('page'), page.getByRole('button', { name: 'Google로 시작하기' }).click()]);
  await pop.waitForLoadState('networkidle'); // 스크립트가 붙기 전에 누르면 클릭이 무시된다
  await pop.getByRole('button', { name: /Add new account/ }).click();
  await pop.locator('#email-input').waitFor({ state: 'visible' });
  await pop.locator('#email-input').fill(email);
  await pop.locator('#display-name-input').fill(name);
  await pop.locator('#sign-in').click();
  await pop.waitForEvent('close').catch(() => {});
  await page.getByRole('button', { name: '프로필' }).waitFor({ state: 'visible', timeout: 20000 });
  const uid = await uidOf(email);
  if (dir) await shot(page, dir, `${name}-signed-in`);
  return { ctx, page, uid, errors, consoleErrors };
}

export async function shot(page, dir, name) {
  const file = path.join(dir, `${String(Date.now()).slice(-6)}-${name.replace(/[^\w가-힣-]+/g, '_')}.png`);
  await page.screenshot({ path: file });
  return file;
}

// 관리자 읽기 (규칙 무시, 에뮬레이터 전용 owner 토큰): 화면이 아니라 저장된 데이터로 부수 효과를 확인
export async function fsGet(docPath) {
  const r = await fetch(`http://127.0.0.1:8080/v1/projects/${PROJECT}/databases/${DB}/documents/${docPath}`, { headers: { Authorization: 'Bearer owner' } });
  if (r.status === 404) return null;
  if (!r.ok) throw new Error(`fsGet ${docPath}: ${r.status} ${await r.text()}`);
  return plain((await r.json()).fields ?? {});
}
function plain(fields) {
  const v = (x) => 'stringValue' in x ? x.stringValue : 'integerValue' in x ? Number(x.integerValue) : 'doubleValue' in x ? x.doubleValue
    : 'booleanValue' in x ? x.booleanValue : 'timestampValue' in x ? x.timestampValue : 'nullValue' in x ? null
    : 'arrayValue' in x ? (x.arrayValue.values ?? []).map(v) : 'mapValue' in x ? plain(x.mapValue.fields ?? {}) : x;
  return Object.fromEntries(Object.entries(fields).map(([k, x]) => [k, v(x)]));
}

export async function uidOf(email) {
  const r = await fetch(`http://127.0.0.1:9099/identitytoolkit.googleapis.com/v1/projects/${PROJECT}/accounts:query`, {
    method: 'POST', headers: { Authorization: 'Bearer owner', 'Content-Type': 'application/json' }, body: JSON.stringify({ returnUserInfo: true }) });
  const u = ((await r.json()).userInfo ?? []).find((x) => x.email === email);
  if (!u) throw new Error(`no auth emulator account for ${email}`);
  return u.localId;
}

export function writeResult(dir, result) {
  writeFileSync(path.join(dir, 'result.json'), JSON.stringify(result, null, 2));
  console.log(`${result.pass ? 'PASS' : 'FAIL'} ${result.journey}: ${result.summary}\nevidence: ${dir}`);
}
