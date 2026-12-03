#!/usr/bin/env node
// 사용: node .claude/skills/verify-matcha/scripts/drive.mjs <journey> [runId]
// journey: profile-nickname  (나머지 기능은 features/*.md의 절차를 lib.mjs로 직접 짠다)
import { openBrowser, newUser, shot, fsGet, evidenceDir, writeResult } from './lib.mjs';

const journeys = {
  // 프로필에서 닉네임을 바꿔 저장 → users/{uid}.nickname이 바뀌고, 다시 열어도 값이 남아 있다
  async 'profile-nickname'(dir) {
    const b = await openBrowser();
    try {
      const run = Date.now().toString(36);
      const nick = `검증닉 ${run}`;
      const a = await newUser(b, { email: `alice-${run}@example.com`, name: 'Alice Kim' }, dir);
      const before = await fsGet(`users/${a.uid}`);
      await a.page.getByRole('button', { name: '프로필' }).click();
      const field = a.page.getByPlaceholder('예: 연남동 디자이너');
      await field.waitFor({ state: 'visible' });
      await a.page.waitForTimeout(700); // 패널이 미끄러져 들어오는 중에 찍지 않게
      await field.fill(nick);
      await shot(a.page, dir, 'nickname-typed');
      await a.page.getByRole('button', { name: '저장하기' }).click();
      await field.waitFor({ state: 'detached', timeout: 15000 }); // 저장되면 패널이 닫힌다
      const after = await fsGet(`users/${a.uid}`);
      await a.page.getByRole('button', { name: '프로필' }).click();
      await field.waitFor({ state: 'visible' });
      await a.page.waitForTimeout(700);
      const reopened = await field.inputValue();
      await shot(a.page, dir, 'profile-reopened');
      const pass = after?.nickname === nick && reopened === nick && a.errors.length === 0;
      return { pass, summary: pass ? `users/${a.uid}.nickname = "${nick}", shown again after reopening`
          : `expected nickname "${nick}" saved and shown; got saved=${JSON.stringify(after?.nickname)} shown=${JSON.stringify(reopened)} uncaught=${a.errors.length}`,
        data: { uid: a.uid, nicknameBefore: before?.nickname ?? null, nicknameAfter: after?.nickname ?? null, reopened, uncaughtErrors: a.errors, consoleErrors: a.consoleErrors } };
    } finally { await b.close(); }
  },
};

const [journey, runId = new Date().toISOString().replace(/[:.]/g, '-')] = process.argv.slice(2);
if (!journeys[journey]) { console.error(`unknown journey "${journey}". Known: ${Object.keys(journeys).join(', ')}`); process.exit(2); }
const dir = evidenceDir(runId, journey);
try {
  const r = await journeys[journey](dir);
  writeResult(dir, { journey, ...r });
  process.exit(r.pass ? 0 : 1);
} catch (e) {
  writeResult(dir, { journey, pass: false, summary: `error: ${e.message.split('\n')[0]}`, stack: e.stack });
  process.exit(1);
}
