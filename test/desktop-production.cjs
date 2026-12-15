'use strict';

// Exercise the real desktop entry point with isolated test services and a temporary profile.
const assert = require('node:assert/strict');
const { once } = require('node:events');
const fs = require('node:fs');
const path = require('node:path');
const { app, BrowserWindow, Menu, nativeImage, nativeTheme, powerMonitor, safeStorage, session } = require('electron');
const { beijingDay, calendarDates } = require('../src/courts.cjs');
const { Preferences } = require('../src/preferences.cjs');
const nativeVault = Object.fromEntries(['isAsyncEncryptionAvailable', 'encryptStringAsync', 'decryptStringAsync']
  .map(method => [method, safeStorage[method].bind(safeStorage)]));

const profile = path.resolve(process.argv.at(-1));
const legacyToken = 'SCTtest-houyu-local-token-01';
const legacyCiphertext = Buffer.from('v11legacy-test-connection');
const feishuCiphertext = Buffer.from('v11feishu-test-connection');
const webhook = 'https://open.feishu.cn/open-apis/bot/v2/hook/11111111-2222-4333-8444-555555555555';
const secret = 'synthetic-feishu-signing-key';
const campusOrigin = 'https://cgyy.buaa.edu.cn';
const wallClock = Date.now;
let testClockOffset = Date.parse(`${beijingDay(wallClock())}T13:10:00+08:00`) - wallClock();
Date.now = () => wallClock() + testClockOffset;
const label = [...calendarDates(Date.now()).keys()][1];
let rejectSignature = false;
let vaultLocked = true;
let beforeDecrypt;
let pushRequests = 0;
let visibleCourts = [1];
let expired = false;
let loginFailure = '';
let changeVenueWhileReading = false;
let pushed = [];
let loads = 0;
let started = false;
let cases = 0;
const trayLabels = [];
const buildMenu = Menu.buildFromTemplate.bind(Menu);
Menu.buildFromTemplate = template => {
  if (template[0]?.label === '打开窗口') trayLabels.push(template[1].label);
  return buildMenu(template);
};

process.env.COURTWATCH_DEV_PROFILE = profile;
fs.mkdirSync(profile, { recursive: true });
const settings = path.join(profile, 'settings.json');
fs.writeFileSync(settings, JSON.stringify({
  version: 1, options: { campus: 'shahe', interval: 2 }, encryptedToken: legacyCiphertext.toString('base64'),
}), { mode: 0o600 });
safeStorage.isAsyncEncryptionAvailable = async () => !vaultLocked;
safeStorage.decryptStringAsync = async value => {
  if (beforeDecrypt) await beforeDecrypt();
  if (value.equals(feishuCiphertext)) return { result: JSON.stringify({ provider: 'feishu', webhook, secret }) };
  assert.deepEqual(value, legacyCiphertext);
  return { result: legacyToken };
};
safeStorage.encryptStringAsync = async value => {
  assert.deepEqual(JSON.parse(value), { provider: 'feishu', webhook, secret });
  return feishuCiphertext;
};

global.fetch = async (url, request) => {
  pushRequests++;
  assert.equal(url, webhook);
  assert.equal(request.method, 'POST');
  const { msg_type, timestamp, sign, card: { header, body } } = JSON.parse(request.body);
  const title = header.title.content;
  assert.equal(msg_type, 'interactive');
  assert.match(timestamp, /^\d{10}$/);
  assert.match(sign, /^[A-Za-z0-9+/]{43}=$/);
  assert.doesNotMatch(request.body, /synthetic-feishu-signing-key/);
  if (rejectSignature) {
    assert.match(title, /测试提醒/);
    return Response.json({ code: 19021 }, { status: 400 });
  }
  pushed.push({ title, content: body.elements.map(element => element.content ?? '').join('\n') });
  return Response.json({ code: 0 });
};

function venuePage() {
  const rows = [1, 2, 3, 4].map(id => {
    const state = visibleCourts.includes(id) ? 'free' : id === 2 ? 'reservation' : 'reserved';
    return `<tr><td>${id}号</td><td><div class="reserveBlock ${state}">${state === 'free' ? '￥15.00' : state === 'reserved' ? '已售' : ''}</div></td></tr>`;
  });
  const grid = `<tr><td>场地</td><td>07:00-08:00</td></tr>${rows.join('')}`;
  const update = changeVenueWhileReading ? `<script>setTimeout(() => {
    history.replaceState(null, '', '/venue/venue-reservation/39');
    document.querySelector('table').innerHTML = ${JSON.stringify(grid)};
  }, 250);</script>` : '';
  return `<style>.free{background:rgb(138,212,112)}.reservation,.reserved{background:rgb(253,75,55)}</style>
    <button>退出</button><div>开放时间 07:00 ~ 08:00</div>
    <div class="date_box"><div class="active"><span>${label}</span></div></div>
    <div class="spaceTable"><table>${changeVenueWhileReading ? '' : grid}</table></div>${update}`;
}

const html = body => new Response(body, { headers: { 'content-type': 'text/html; charset=utf-8', 'cache-control': 'no-store' } });
const mocked = app.whenReady().then(async () => {
  const campus = session.fromPartition('buaa-session');
  campus.protocol.handle('https', request => {
    const url = new URL(request.url);
    assert.equal(url.origin, campusOrigin);
    if (url.pathname === '/venue/login') {
      if (loginFailure === 'network') return Response.error();
      if (loginFailure === 'server') return new Response('Service Unavailable', { status: 503 });
      return expired ? html('<p>统一身份认证</p>') : Response.redirect(`${campusOrigin}/venue/home`);
    }
    if (url.pathname === '/venue/home') return html('<button>退出</button>');
    if (url.pathname.startsWith('/venue/venue-reservation/')) {
      loads++;
      return expired ? Response.redirect(`${campusOrigin}/venue/login`) : html(venuePage());
    }
    return new Response('', { status: 404 });
  });
  await campus.setProxy({ mode: 'fixed_servers', proxyRules: '127.0.0.1:1' });
});

// Windows on Arm launches the x64 Chromium scanner under emulation for each of the 30 sleep/wake rounds.
const deadline = setTimeout(() => fail(new Error('Desktop end-to-end test timed out')), 180000);
function fail(error) { process.stderr.write(`${error.stack}\n`); app.exit(1); }

const clipboard = {}, dialog = {};
async function checkInvitations(win) {
  const js = code => win.webContents.executeJavaScript(code);
  const directory = fs.mkdtempSync(path.join(profile, 'invitation-'));
  const destination = path.join(directory, 'card.png');
  let copied, requested, selected = { canceled: true, filePath: destination };
  clipboard.writeImage = image => { copied = image; };
  dialog.showSaveDialog = async (owner, options) => {
    assert.equal(owner, win);
    requested = options;
    return selected;
  };
  const send = action => js(`(() => {
    const pixels = new ImageData(1080, 1200).data;
    pixels.set([237, 92, 17, 255, 33, 2, 198, 32]);
    pixels.set([10, 20, 30, 255], pixels.length - 4);
    return window.courtWatch.exportInvitation('${action}', pixels);
  })()`);
  function checkImage(image) {
    assert.deepEqual(image.getSize(), { width: 1080, height: 1200 });
    const bitmap = image.toBitmap();
    assert.deepEqual([...bitmap.subarray(0, 8)], [17, 92, 237, 255, 198, 2, 33, 255]);
    assert.deepEqual([...bitmap.subarray(-4)], [30, 20, 10, 255]);
  }
  for (const invalid of ['new Uint8Array(1080 * 1200 * 4)', 'new Uint8ClampedArray(40)', '{ filePath: "card.png" }']) {
    await assert.rejects(js(`window.courtWatch.exportInvitation('save', ${invalid})`), /格式或尺寸无效/);
  }
  await assert.rejects(send('write'), /格式或尺寸无效/);
  assert.equal(requested, undefined);
  assert.equal(copied, undefined);
  assert.equal(await send('copy'), true);
  checkImage(copied);
  clipboard.writeImage = () => { throw new Error('fixture clipboard unavailable'); };
  await assert.rejects(send('copy'), /复制约球卡失败/);
  cases++;

  assert.equal(await send('save'), false);
  assert.deepEqual(requested.filters.map(item => item.extensions), [['png']]);
  assert.match(requested.defaultPath, /^候羽-约球卡-\d{4}-\d{2}-\d{2}-\d{6}\.png$/);
  assert.deepEqual(fs.readdirSync(directory), []);
  selected = { canceled: false, filePath: path.join(directory, 'not-an-image.txt') };
  await assert.rejects(send('save'), /\.png/);
  assert.deepEqual(fs.readdirSync(directory), []);
  selected.filePath = destination;
  assert.equal(await send('save'), true);
  const png = fs.readFileSync(destination);
  assert.equal(png.subarray(0, 8).toString('hex'), '89504e470d0a1a0a');
  checkImage(nativeImage.createFromBuffer(png));
  cases++;

  const existing = path.join(directory, 'existing.png');
  fs.writeFileSync(existing, 'keep this file');
  selected.filePath = existing;
  await assert.rejects(send('save'), /文件已存在/);
  assert.equal(fs.readFileSync(existing, 'utf8'), 'keep this file');
  selected.filePath = path.join(directory, 'missing-folder', 'card.png');
  await assert.rejects(send('save'), /保存失败/);
  dialog.showSaveDialog = async () => { throw new Error('fixture dialog unavailable'); };
  await assert.rejects(send('save'), /保存失败/);
  cases++;
}

async function run(win) {
  await mocked;
  let defaultSelectionPrevented = false;
  const selected = [];
  app.emit('select-client-certificate', { preventDefault() { defaultSelectionPrevented = true; } },
    win.webContents, new URL(campusOrigin), [{ issuerName: 'Test client identity' }], (...args) => { selected.push(args); });
  assert.equal(defaultSelectionPrevented, true);
  assert.deepEqual(selected, [[]], 'the app explicitly declines the OS client certificate');
  cases++;
  if (process.platform === 'win32') {
    const file = path.join(profile, 'dpapi-fixture.json');
    const connection = { provider: 'feishu', webhook, secret };
    const store = new Preferences(file, nativeVault);
    assert.equal(await store.saveConnection(connection), true);
    assert.doesNotMatch(fs.readFileSync(file, 'utf8'), /open\.feishu\.cn|synthetic-feishu/);
    const reopened = new Preferences(file, nativeVault);
    await reopened.load();
    assert.deepEqual(await reopened.readConnection(), connection);
    assert.equal(reopened.sessionConnection, null);
    cases++;
  }
  const js = code => win.webContents.executeJavaScript(code);
  const state = () => js('window.courtWatch.state()');
  async function click(selector) {
    const target = `document.querySelector(${JSON.stringify(selector)})`;
    await waitFor(() => js(`Boolean(${target} && ${target}.checkVisibility() && !${target}.matches(':disabled'))`), `enabled control ${selector}`);
    return js(`${target}.click()`);
  }
  async function waitFor(passes, description) {
    const until = wallClock() + 15000;
    while (wallClock() < until) {
      const current = await state();
      if (await passes(current)) return current;
      await new Promise(resolve => setTimeout(resolve, 35));
    }
    throw new Error(`Timed out: ${description}`);
  }
  const wake = () => { powerMonitor.emit('suspend'); powerMonitor.emit('resume'); };
  const campus = session.fromPartition('buaa-session');
  assert.notEqual(campus, win.webContents.session);
  assert.equal(campus.getStoragePath(), null);
  assert.equal(win.webContents.session.getStoragePath(), null);
  assert.equal(await js("typeof window.require === 'undefined' && typeof window.process === 'undefined' && !customElements.get('webview')"), true);
  cases++;
  await checkInvitations(win);

  loginFailure = 'network';
  const warning = once(process, 'warning', { signal: AbortSignal.timeout(10000) });
  const synthetic = new BrowserWindow({ show: false, webPreferences: { session: campus, sandbox: true, contextIsolation: true, nodeIntegration: false } });
  try {
    await assert.rejects(synthetic.loadURL(campusOrigin + '/venue/login?ticket=mock-ticket-for-test'));
    const [diagnostic] = await warning;
    assert.match(diagnostic.message, /Page navigation failed \(ERR_FAILED\)/);
    assert.doesNotMatch(diagnostic.message + diagnostic.stack, /mock-ticket|\/venue\/login|https?:\/\//);
  } finally { synthetic.destroy(); loginFailure = ''; }
  cases++;

  assert.equal(await js("getComputedStyle(document.querySelector('.window-bar')).getPropertyValue('app-region')"), 'drag');
  assert.equal(await js("document.querySelector('.window-bar').getBoundingClientRect().bottom <= document.querySelector('#monitor-action').getBoundingClientRect().top"), true);
  assert.ok(win.isResizable());
  if (process.platform !== 'linux') assert.ok(win.isMinimizable() && win.isMaximizable() && win.isClosable());
  if (process.platform === 'darwin') assert.deepEqual(win.getWindowButtonPosition(), { x: 17, y: 13 });
  if (process.platform === 'win32') {
    await waitFor(() => js("navigator.windowControlsOverlay?.visible && navigator.windowControlsOverlay.getTitlebarAreaRect().width < innerWidth"), 'native Windows system buttons occupy the titlebar overlay');
  }
  cases++;

  assert.equal((await state()).auth, 'signed-out');
  assert.equal(await js('document.querySelector("#monitor-action").disabled'), true);
  for (const failure of ['network', 'server']) {
    loginFailure = failure;
    await click('#account-action');
    await waitFor(async view => view.auth === 'signed-out' && await js(`
      !document.querySelector('#account-action').disabled && document.querySelector('#toast').textContent.includes('官网暂时无法打开')
    `), `login can be retried after a ${failure} error`);
  }
  loginFailure = '';
  cases++;
  await click('#account-action');
  await waitFor(view => view.auth === 'signed-in', 'sign-in');
  cases++;

  await click('[data-page=feishu]');
  const feedback = () => js("document.querySelector('#push-feedback').textContent");
  const submitConnection = address => js(`
    document.querySelector('#feishu-webhook').value = ${JSON.stringify(address)};
    document.querySelector('#feishu-secret').value = ${JSON.stringify(secret)};
    document.querySelector('#push-form').requestSubmit();
  `);
  const storedCiphertext = () => JSON.parse(fs.readFileSync(settings, 'utf8')).encryptedToken;
  const fillDraft = () => js("document.querySelector('#feishu-webhook').value = 'draft-address'; document.querySelector('#feishu-secret').value = 'draft-secret'");
  const clearedDraft = () => js("!document.querySelector('#feishu-webhook').value && !document.querySelector('#feishu-secret').value");
  await fillDraft();
  win.hide();
  await waitFor(clearedDraft, 'hiding to the tray clears unsubmitted credentials');
  win.show();
  await fillDraft();
  powerMonitor.emit('lock-screen');
  await waitFor(clearedDraft, 'locking clears both unsubmitted credentials');
  await fillDraft();
  await js(`
    const originalTimer = window.setTimeout;
    try {
      window.setTimeout = (callback, delay, ...args) => originalTimer(callback, delay === 300000 ? 25 : delay, ...args);
      document.querySelector('#feishu-secret').dispatchEvent(new Event('input', { bubbles: true }));
    } finally { window.setTimeout = originalTimer; }
  `);
  await waitFor(clearedDraft, 'unsubmitted credentials expire even without a platform lock-screen event');
  assert.equal(pushRequests, 0);
  cases++;
  assert.equal((await state()).delivery.configured, false, 'a locked startup never selects a plaintext fallback');
  await click('#push-unlock');
  await waitFor(async () => (await feedback()).includes('暂时无法解锁'), 'system vault stays locked');
  vaultLocked = false;
  await click('#push-unlock');
  await waitFor(view => view.delivery.configured && view.pushService === 'serverchan', 'unlock the original destination in place');
  assert.equal(pushRequests, 0, 'unlocking a saved connection sends no message');
  cases++;
  assert.equal((await state()).pushService, 'serverchan', 'an existing WeChat channel is loaded on upgrade');
  await submitConnection(webhook.replace('open.feishu.cn', 'example.invalid'));
  await waitFor(async () => (await feedback()).includes('请填写飞书'), 'webhook validation');
  assert.equal(pushRequests, 0);
  assert.equal(storedCiphertext(), legacyCiphertext.toString('base64'));
  rejectSignature = true;
  await click('#feishu-session-only');
  await submitConnection(webhook);
  const retained = await waitFor(async () => (await feedback()).includes('签名校验失败'), 'rejected Feishu connection');
  assert.deepEqual(await js("[document.querySelector('#feishu-webhook').value, document.querySelector('#feishu-secret').value]"), ['', '']);
  assert.doesNotMatch(JSON.stringify(retained), /open\.feishu\.cn|synthetic-feishu/);
  assert.equal(retained.pushService, 'serverchan');
  assert.equal(storedCiphertext(), legacyCiphertext.toString('base64'));
  assert.equal(pushRequests, 1);
  assert.equal(await js("document.querySelector('#feishu-session-only').checked"), true, 'retry preserves the privacy choice');
  await click('#feishu-session-only');
  cases++;

  testClockOffset += 16000;
  rejectSignature = false;
  await submitConnection(webhook);
  const connected = await waitFor(view => view.delivery.status === 'accepted', 'Feishu connection and test');
  assert.equal(connected.delivery.configured, true);
  assert.equal(connected.delivery.persistent, true);
  assert.equal(connected.pushService, 'feishu');
  assert.equal(storedCiphertext(), feishuCiphertext.toString('base64'));
  assert.doesNotMatch(fs.readFileSync(settings, 'utf8'), /feishu\.cn|synthetic-feishu-signing-key/);
  assert.doesNotMatch(JSON.stringify(connected), /feishu\.cn|synthetic-feishu-signing-key/);
  await waitFor(async () => await js("document.querySelector('#feishu-webhook').value === ''"), 'credential fields cleared');
  assert.match(pushed[0].title, /测试提醒/);
  assert.equal(pushed.length, 1);
  cases++;

  await click('[data-page=monitor]');
  const saveCadence = (value, unit) => js(`
    {
      const picker = document.querySelector('#interval-unit');
      const field = document.querySelector('#interval');
      picker.value = ${JSON.stringify(unit)};
      picker.dispatchEvent(new Event('change'));
      field.value = ${JSON.stringify(value)};
      field.dispatchEvent(new Event('input'));
      document.querySelector('#interval-form').requestSubmit();
    }
  `);
  await saveCadence('1', 'seconds');
  await waitFor(async view => view.options.interval === 1 / 60 && await js("!document.querySelector('#interval').disabled"),
    'one-second interval saved through the unit picker');
  assert.equal(JSON.parse(fs.readFileSync(settings, 'utf8')).options.interval, 1 / 60);
  assert.equal(await js("document.querySelector('#interval-unit').value"), 'seconds');
  await saveCadence('0', 'seconds');
  assert.equal(await js("document.querySelector('#interval').validity.rangeUnderflow"), true);
  assert.equal((await state()).options.interval, 1 / 60);
  await saveCadence('120', 'seconds');
  await waitFor(async view => view.options.interval === 2 && await js("document.querySelector('#interval-unit').value === 'minutes'"),
    'a whole number of minutes returns to the familiar unit');
  assert.equal(await js("document.querySelector('#interval').value"), '2');
  cases++;
  await click('#monitor-action');
  await waitFor(view => view.running && !view.checking && view.slotCount === 1, 'first green baseline');
  assert.equal(pushed.length, 1);
  cases++;

  // Pass actual canvas pixels through the isolated bridge and compare both
  // export routes with the on-screen invitation for this available court.
  const picture = path.join(fs.mkdtempSync(path.join(profile, 'poster-')), 'invite.png');
  let copiedCard;
  clipboard.writeImage = image => { copiedCard = image; };
  dialog.showSaveDialog = async () => ({ canceled: false, filePath: picture });
  const cardNote = () => js("document.querySelector('#invitation-note').textContent");
  await click('#rows .court-number');
  await click('#copy-card');
  await waitFor(async () => (await cardNote()).includes('已复制'), 'copied the rendered invitation');
  await click('#save-card');
  await waitFor(async () => (await cardNote()).includes('已保存'), 'saved the rendered invitation');
  const onDisk = nativeImage.createFromBuffer(fs.readFileSync(picture));
  assert.deepEqual(onDisk.getSize(), { width: 1080, height: 1200 });
  assert.ok(onDisk.toBitmap().equals(copiedCard.toBitmap()));
  await click('#close-invitation');
  assert.equal(pushed.length, 1);
  cases++;

  await js(`const field = document.querySelector('#interval'); field.value = '37'; field.dispatchEvent(new Event('input')); document.querySelector('#interval-form').requestSubmit()`);
  const adjusted = await waitFor(view => view.options.interval === 37 && view.nextAt !== null, 'custom interval while watching');
  assert.ok(adjusted.nextAt > Date.now() + 36 * 60000);
  assert.equal(JSON.parse(fs.readFileSync(settings, 'utf8')).options.interval, 37);
  cases++;

  win.close();
  assert.equal(win.isDestroyed(), false);
  assert.equal(win.isVisible(), false);
  visibleCourts = [1, 2, 4];
  vaultLocked = true;
  wake();
  await waitFor(view => !view.checking && view.delivery.status === 'retry' && view.slotCount === 3, 'a locked vault defers an eligible cancellation');
  assert.equal(pushed.length, 1);
  vaultLocked = false;
  testClockOffset += 61000;
  wake();
  await waitFor(view => view.slotCount === 3 && !view.checking && pushed.length === 2, 'only reopened slots are sent while hidden');
  assert.equal(pushed[1].title, '候羽｜沙河校区疑似退订 1 场次');
  assert.match(pushed[1].content, /^\*\*\d+月\d+日/);
  assert.match(pushed[1].content, /07:00–08:00 · 综合馆[\s\S]*场号 \*\*4 号\*\*.*¥15\/场/);
  assert.match(pushed[1].content, /venue-reservation\/57/);
  assert.doesNotMatch(pushed[1].content, /1 号|2 号/);
  app.emit(process.platform === 'linux' ? 'second-instance' : 'activate');
  assert.equal(win.isVisible(), true);
  cases++;

  for (let round = 0; round < 30; round++) {
    const before = loads;
    wake();
    await waitFor(view => loads > before && !view.checking && view.nextAt !== null, `unchanged scan ${round + 1}`);
    assert.equal(pushed.length, 2);
    await waitFor(() => BrowserWindow.getAllWindows().length === 1, 'the scanner window is closed after every round');
  }
  cases++;

  changeVenueWhileReading = true;
  const beforeRedirect = loads;
  wake();
  const mismatched = await waitFor(view => loads > beforeRedirect && !view.checking && view.nextAt !== null, 'scan with changing venue URL');
  assert.equal(mismatched.slotCount, 0, 'a different venue URL invalidates an otherwise readable timetable');
  assert.match(mismatched.venues[0].error, /跳转异常/);
  assert.equal(pushed.length, 2);
  changeVenueWhileReading = false;
  cases++;

  win.hide();
  const rendererGone = once(win.webContents, 'render-process-gone', { signal: AbortSignal.timeout(15000) });
  win.webContents.forcefullyCrashRenderer();
  await rendererGone;
  const reloaded = once(win.webContents, 'did-finish-load', { signal: AbortSignal.timeout(15000) });
  const beforeRecovery = loads;
  wake();
  app.emit('activate');
  await reloaded;
  await waitFor(view => loads > beforeRecovery && view.running && !view.checking && view.slotCount === 3, 'reopen a crashed interface while monitoring continues');
  assert.equal(win.isVisible(), true);
  assert.equal(pushed.length, 2);
  cases++;

  await click('#open-booking');
  const bookingWindow = () => BrowserWindow.getAllWindows().find(page =>
    page !== win && page.webContents.getURL() === `${campusOrigin}/venue/venue-reservation/57`
  );
  await waitFor(bookingWindow, 'official booking window');
  assert.equal(await bookingWindow().webContents.executeJavaScript("typeof window.courtWatch === 'undefined' && typeof window.require === 'undefined' && typeof window.process === 'undefined'"), true);
  assert.equal((await state()).auth, 'signed-in');

  // Keep the real IPC bridge, settings file and two isolated windows in this check.
  const schoolDark = () => bookingWindow().webContents.executeJavaScript("matchMedia('(prefers-color-scheme: dark)').matches");
  const originalSchoolDark = await schoolDark();
  const originalTheme = nativeTheme.themeSource;
  const appScheme = () => js('getComputedStyle(document.documentElement).colorScheme');
  const systemScheme = await appScheme();
  const original = await state();
  const scans = loads;
  assert.equal(Object.hasOwn(original.options, 'theme'), false);
  for (const invalid of ['auto', null, { theme: 'light' }]) {
    await assert.rejects(js(`window.courtWatch.saveTheme(${JSON.stringify(invalid)})`), /有效的外观/);
  }
  for (const theme of ['dark', 'light', 'system']) {
    await js(`window.courtWatch.saveTheme('${theme}')`);
    const expected = theme === 'system' ? original.options : { ...original.options, theme };
    const view = await state();
    assert.deepEqual(view.options, expected);
    assert.equal(view.nextAt, original.nextAt);
    assert.deepEqual(view.rows, original.rows);
    assert.deepEqual(JSON.parse(fs.readFileSync(settings, 'utf8')).options, expected);
    assert.equal(storedCiphertext(), feishuCiphertext.toString('base64'));
    const reopened = new Preferences(settings, safeStorage);
    await reopened.load();
    assert.deepEqual(reopened.options, expected);
    assert.equal(nativeTheme.themeSource, originalTheme);
    assert.equal(await schoolDark(), originalSchoolDark);
    const expectedScheme = theme === 'system' ? systemScheme : theme;
    await waitFor(async () => await appScheme() === expectedScheme, `app theme ${theme}`);
  }
  assert.equal(loads, scans);
  assert.equal(pushed.length, 2);
  cases++;

  expired = true;
  wake();
  const last = await waitFor(view => view.auth === 'expired', 'sign-in expires');
  assert.equal(last.running, false);
  assert.equal(last.slotCount, 0);
  assert.equal(last.nextAt, null);
  assert.equal(pushed.length, 2);
  await new Promise(resolve => setTimeout(resolve, 1100));
  assert.equal((await state()).auth, 'expired', 'an already open booking page cannot revive an expired login');
  await click('#account-action');
  await waitFor(view => view.auth === 'opening' && BrowserWindow.getAllWindows().some(page =>
    page !== win && page.webContents.getURL() === `${campusOrigin}/venue/login`
  ), 'relogin opens the official login page');
  expired = false;
  const loginPage = BrowserWindow.getAllWindows().find(page => page !== win && page.webContents.getURL().endsWith('/venue/login'));
  loginPage.webContents.reload();
  await waitFor(view => view.auth === 'signed-in', 'relogin after session expiry');
  cases++;

  await click('input[name="campus"][value="xueyuanlu"]');
  await waitFor(view => view.options.campus === 'xueyuanlu', 'switch to Xueyuanlu while paused');
  assert.equal(JSON.parse(fs.readFileSync(settings, 'utf8')).options.campus, 'xueyuanlu');
  await click('#booking-links button:nth-child(2)');
  await waitFor(() => BrowserWindow.getAllWindows().some(page =>
    page !== win && page.webContents.getURL() === `${campusOrigin}/venue/venue-reservation/39`
  ), 'the training hall booking link opens its own official venue');
  cases++;
  await click('#monitor-action');
  const xueyuanlu = await waitFor(view => view.running && !view.checking && view.slotCount === 6, 'both Xueyuanlu venues scanned');
  assert.deepEqual(xueyuanlu.rows.map(row => row.venue), ['38', '39']);
  assert.equal(pushed.length, 2);
  await click('#open-target');
  assert.equal(await js("document.querySelector('#page-target').hidden"), false);
  const targetDay = [...calendarDates(Date.now()).values()][1];
  await js(`
    document.querySelector('#target-date').value = ${JSON.stringify(targetDay)};
    document.querySelector('#target-start').value = '08:00';
    document.querySelector('#target-end').value = '07:00';
    document.querySelector('#target-form').requestSubmit();
  `);
  assert.match(await js("document.querySelector('#target-error').innerText"), /晚于开始/);
  assert.equal(await js("document.activeElement.id === 'target-end' && document.activeElement.getAttribute('aria-invalid') === 'true'"), true);
  assert.deepEqual((await state()).options.targets, {});
  await js(`document.querySelector('#target-start').value = '07:00';
    document.querySelector('#target-end').value = '08:00'`);
  const draftScan = loads;
  wake();
  await waitFor(view => loads > draftScan && !view.checking && view.nextAt !== null, 'unsubmitted target survives a background scan');
  assert.equal(await js("document.querySelector('#target-start').value"), '07:00');
  await js("document.querySelector('#target-form').requestSubmit()");
  const targeted = await waitFor(view => view.options.targets?.xueyuanlu?.start === '07:00', 'target saved through the form');
  assert.deepEqual(targeted.options.targets.xueyuanlu, { date: targetDay, start: '07:00', end: '08:00' });
  assert.deepEqual(JSON.parse(fs.readFileSync(settings, 'utf8')).options.targets, targeted.options.targets);
  assert.equal(storedCiphertext(), feishuCiphertext.toString('base64'));
  assert.equal(pushed.length, 2);
  cases++;

  visibleCourts = [1, 2, 3, 4];
  wake();
  await waitFor(view => view.slotCount === 8 && !view.checking && pushed.length === 3, 'both venues reopen and all matching courts reach Feishu');
  assert.match(pushed[2].title, /目标场次重新可约.*学院路校区 2 场次/);
  assert.match(pushed[2].content, /07:00–08:00.*体育馆训练馆[\s\S]*场号 \*\*3 号\*\*/);
  assert.match(pushed[2].content, /07:00–08:00.*体育馆主馆[\s\S]*场号 \*\*3 号\*\*/);
  assert.doesNotMatch(pushed[2].content, /综合馆|venue-reservation\/57/);
  for (const [campus, target] of [
    ['shahe', targeted.options.targets.xueyuanlu],
    ['xueyuanlu', { ...targeted.options.targets.xueyuanlu, date: '2000-01-01' }],
    ['xueyuanlu', { ...targeted.options.targets.xueyuanlu, end: '06:59' }],
  ]) {
    await assert.rejects(js(`window.courtWatch.saveTarget(${JSON.stringify(campus)}, ${JSON.stringify(target)})`));
  }
  assert.deepEqual((await state()).options.targets, targeted.options.targets);
  cases++;

  visibleCourts = [1, 2, 4];
  wake();
  await waitFor(view => !view.checking && view.slotCount === 6, 'a fresh sold baseline at both venues');
  const beforeRetarget = pushRequests;
  const unlock = Promise.withResolvers();
  let waitingForVault = false;
  beforeDecrypt = () => { waitingForVault = true; return unlock.promise; };
  try {
    visibleCourts = [1, 2, 3, 4];
    wake();
    await waitFor(() => waitingForVault, 'an eligible notice awaits the OS vault');
    const later = { ...targeted.options.targets.xueyuanlu, start: '09:00', end: '10:00' };
    await js(`window.courtWatch.saveTarget('xueyuanlu', ${JSON.stringify(later)})`);
    await js(`window.courtWatch.saveTarget('xueyuanlu', ${JSON.stringify(targeted.options.targets.xueyuanlu)})`);
  } finally {
    beforeDecrypt = null;
    unlock.resolve();
  }
  await waitFor(view => !view.checking && view.slotCount === 8, 'retired target is removed before the transport starts');
  assert.equal(pushRequests, beforeRetarget, 'no HTTP request is sent for courts removed during unlock');
  cases++;
  await click('[data-page=monitor]');
  await click('#monitor-action');
  await waitFor(view => !view.running && view.nextAt === null, 'manual pause cancels scheduling');
  cases++;

  await click('input[name="campus"][value="shahe"]');
  await waitFor(view => view.options.campus === 'shahe', 'Shahe retains all alerts');
  assert.equal(await js("document.querySelector('#shortcut-range').textContent"), '全部退订');
  await click('input[name="campus"][value="xueyuanlu"]');
  await waitFor(view => view.options.campus === 'xueyuanlu', 'target restored for the other campus');
  await click('#open-target');
  assert.equal(await js("document.querySelector('#target-start').value"), '07:00');
  await click('#clear-target');
  await waitFor(view => !Object.hasOwn(view.options.targets, 'xueyuanlu'), 'clearing the target restores all reopenings without sending');
  assert.equal(await js("document.querySelector('#saved-range').textContent"), '全部退订');
  assert.equal(pushed.length, 3);
  await click('[data-page=monitor]');
  cases++;

  const fakeCookie = { url: campusOrigin, name: 'fixture-session', value: 'isolated-fake-school-state', secure: true, httpOnly: true };
  await campus.cookies.set(fakeCookie);
  assert.equal((await campus.cookies.get({ name: fakeCookie.name })).length, 1);
  assert.equal((await win.webContents.session.cookies.get({ name: fakeCookie.name })).length, 0);
  const rotated = once(app, 'session-created', { signal: AbortSignal.timeout(10000) });
  await click('#account-action');
  const [freshSession] = await rotated;
  assert.notEqual(freshSession, campus);
  assert.equal(freshSession.getStoragePath(), null);
  assert.equal((await freshSession.cookies.get({ name: fakeCookie.name })).length, 0);
  const signedOut = await waitFor(view => view.auth === 'signed-out', 'explicit sign-out');
  assert.equal(signedOut.delivery.configured, true);
  await waitFor(async () => !(await campus.cookies.get({ name: fakeCookie.name })).length, 'explicit logout clears school cookies');
  cases++;

  // All traffic remains in the local protocol fixture in both sessions.
  await freshSession.setProxy({ mode: 'fixed_servers', proxyRules: '127.0.0.1:1' });
  freshSession.protocol.handle('https', request => new URL(request.url).pathname === '/venue/login'
    ? Response.redirect(campusOrigin + '/venue/home') : html('<button>退出</button>'));
  await click('#account-action');
  await waitFor(view => view.auth === 'signed-in', 'a new session can sign in independently');
  await freshSession.cookies.set(fakeCookie);
  const clearData = freshSession.clearStorageData.bind(freshSession);
  freshSession.clearStorageData = async () => { throw new Error('fixture data cleanup unavailable'); };
  const reattempt = once(app, 'session-created', { signal: AbortSignal.timeout(10000) });
  await assert.rejects(js('window.courtWatch.logOut()'), /部分旧缓存清理失败/);
  const [isolated] = await reattempt;
  assert.equal((await state()).auth, 'signed-out');
  assert.equal((await isolated.cookies.get({ name: fakeCookie.name })).length, 0);
  await clearData();
  cases++;

  await click('[data-page=feishu]');
  testClockOffset += 16000;
  await click('#replace-connection');
  await click('#feishu-session-only');
  await submitConnection(webhook);
  await waitFor(view => view.delivery.configured && !view.delivery.persistent && view.delivery.status === 'accepted', 'replace disk-backed connection with a session-only connection');
  assert.equal(storedCiphertext(), null);
  assert.equal(pushed.length, 4);
  cases++;
  await click('#remove-connection');
  await waitFor(view => !view.delivery.configured && view.pushService === null, 'disconnect notification provider');
  assert.equal(storedCiphertext(), null);
  assert.equal(pushed.length, 4);
  cases++;

  if (process.platform === 'linux') {
    assert.deepEqual(trayLabels, []);
  } else {
    assert.equal(trayLabels.length, new Set(trayLabels).size, 'reuse native menus when states recur');
    for (const campus of ['沙河校区', '学院路校区']) {
      assert.ok(trayLabels.includes(`${campus} · 监控已暂停`));
      assert.ok(trayLabels.includes(`${campus} · 监控中`));
    }
    assert.ok(trayLabels.some(label => label.endsWith('等待唤醒')));
    assert.ok(trayLabels.length <= 6, 'regular polls leave the native tray menu stable');
  }
  cases++;

  clearTimeout(deadline);
  for (const window of BrowserWindow.getAllWindows()) if (window !== win) window.destroy();
  process.stdout.write(`Production desktop ${process.arch}: ${cases} end-to-end scenarios passed, including 30 consecutive scanner-window cleanup checks.\n`);
  app.quit();
}

app.on('browser-window-created', (_event, window) => {
  window.webContents.on('did-finish-load', () => {
    if (started || window.webContents.getURL() !== 'courtwatch://app/index.html') return;
    started = true;
    run(window).catch(fail);
  });
});

{
  // Never touch the user's clipboard or show a native save dialog in these
  // tests. Also exercise Linux desktop sessions without a status notifier.
  const { Module } = require('node:module');
  const desktop = Object.create(require('electron'), {
    clipboard: { value: clipboard },
    dialog: { value: dialog },
    ...(process.platform === 'linux' ? {
      Tray: { value: class { constructor() { throw new Error('System tray unavailable'); } } },
    } : {}),
  });
  const filename = require.resolve('../src/main.cjs');
  const entry = new Module(filename, module);
  entry.require = id => id === 'electron' ? desktop : Module.prototype.require.call(entry, id);
  entry.load(filename);
}
