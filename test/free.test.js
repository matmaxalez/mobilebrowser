// The variant without activation codes (npm run build:free).
import { test, before, after } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { execFileSync } from 'node:child_process';
import { startServer, launch, msg, tabIdOf, reloadedProbe } from './helpers.js';

const root = path.resolve(import.meta.dirname, '..');
const FREE_PATH = path.join(root, 'dist', 'mobile-emulator-free');
let srv, br;

before(async () => {
  execFileSync(process.execPath, [path.join(root, 'scripts', 'build.mjs'), '--free'], { stdio: 'ignore' });
  srv = await startServer();
  br = await launch({ activated: false, extPath: FREE_PATH });
});

after(async () => {
  await br?.context.close();
  srv?.server.close();
  if (br) fs.rmSync(br.userDataDir, { recursive: true, force: true });
});

test('free build ships no hashes and a renamed manifest', () => {
  assert.equal(fs.existsSync(path.join(FREE_PATH, 'src', 'license-hashes.js')), false);
  const m = JSON.parse(fs.readFileSync(path.join(FREE_PATH, 'manifest.json'), 'utf8'));
  assert.match(m.name, /bez aktywacji/);
});

test('free build emulates without an activation code', async () => {
  const state = await msg(br.ext, { type: 'getState', tabId: null });
  assert.equal(state.activated, true);
  assert.equal(state.free, true);
  await msg(br.ext, { type: 'saveSettings', settings: { mode: 'full', deviceId: 'pixel-9', viewport: 'tab' } });

  const page = await br.context.newPage();
  const url = `${srv.url}?free=1`;
  await page.goto(url);
  const tabId = await tabIdOf(br.ext, url);
  const on = await reloadedProbe(page, () => msg(br.ext, { type: 'toggle', tabId }));
  assert.match(on.ua, /Android/);

  // Popup: no activation form, no deactivate link.
  const popup = await br.context.newPage();
  await popup.goto(`chrome-extension://${br.extId}/popup/popup.html?tab=${tabId}`);
  await popup.waitForSelector('#main:not([hidden])');
  assert.equal(await popup.isHidden('#activation'), true);
  assert.equal(await popup.isHidden('#licenseInfo'), true);
  await popup.close();
  await page.close();
});
