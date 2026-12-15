'use strict';

// Run with Electron and an isolated profile. No site, notification service or OS clipboard.
const assert = require('node:assert/strict');
const { mkdirSync } = require('node:fs');
const { readFile } = require('node:fs/promises');
const path = require('node:path');
const { setTimeout: delay } = require('node:timers/promises');
const { app, BrowserWindow, ipcMain, protocol, session } = require('electron');
const { CourtMonitor } = require('../src/monitor.cjs');
const { files } = require('../package.json');

const profile = path.resolve(process.argv.at(-1));
mkdirSync(profile, { recursive: true });
app.setPath('userData', profile);
app.setPath('sessionData', profile);
app.enableSandbox();
protocol.registerSchemesAsPrivileged([{ scheme: 'courtwatch', privileges: { standard: true, secure: true } }]);

const today = '2026-11-19';
const friday = '2026-11-20';
const now = Date.parse(`${today}T08:24:00+08:00`);
const hour = h => String(h).padStart(2, '0') + ':00';
const slots = [
  [today, '38', 9, 15, [2]], [today, '39', 15, 20, [21]],
  [friday, '38', 17, 15, [4]], [friday, '38', 18, 20, [4, 7]], [friday, '38', 19, 30, [7]],
  [friday, '38', 20, 30, [7]], [friday, '39', 18, 25, [18]], [friday, '39', 19, 25, [19]],
  [friday, '57', 18, 15, ['B2', 3]], [friday, '57', 19, 15, ['B2']],
].flatMap(([date, venue, h, price, courts]) => courts.map(court =>
  ({ date, venue, start: hour(h), end: hour(h + 1), court, price })));

async function run() {
  const mime = { '.html': 'text/html', '.css': 'text/css', '.js': 'text/javascript', '.png': 'image/png' };
  const assets = new Map(files.filter(file => file.startsWith('src/ui/')).map(file =>
    ['courtwatch://app/' + file.slice('src/ui/'.length), file]));
  session.defaultSession.setPermissionRequestHandler((_contents, _permission, reply) => reply(false));
  session.defaultSession.protocol.handle('courtwatch', async request => {
    const file = assets.get(request.url);
    if (!file) return new Response(null, { status: 404 });
    return new Response(await readFile(path.join(__dirname, '..', file)), { headers: {
      'content-type': mime[path.extname(file)],
      'content-security-policy': "default-src 'self'; connect-src 'none'; form-action 'none'",
    } });
  });
  const win = new BrowserWindow({
    show: false, width: 1080, height: 760, useContentSize: true,
    webPreferences: { preload: path.join(__dirname, '../src/preload.cjs'), backgroundThrottling: false,
      sandbox: true, contextIsolation: true, nodeIntegration: false },
  });
  let available = slots;
  const monitor = new CourtMonitor({
    now: () => now, options: { campus: 'xueyuanlu', interval: 2, targets: {} },
    checkVenue: async id => ({ dates: [today, friday], slots: available.filter(s => s.venue === id) }),
    onChange: state => win.webContents.send('courtwatch:state', state),
  });
  const handle = (name, run) => ipcMain.handle('courtwatch:' + name, async (_, value) => ({ ok: true, value: await run(value) }));
  const exports = [];
  handle('export-invitation', ({ action, pixels }) => {
    exports.push({ action, length: pixels.length, type: pixels.constructor.name });
    return true;
  });
  handle('state', () => monitor.state());
  handle('login', () => monitor.setAuth('signed-in'));
  handle('log-out', () => monitor.setAuth('signed-out'));
  handle('start', () => { monitor.start(); return monitor.check(); });
  handle('pause', () => monitor.stop());
  handle('options', ({ campus }) => monitor.setOptions({ ...monitor.options, campus }));
  handle('target', ({ campus, target }) => monitor.setOptions({ ...monitor.options, targets: { [campus]: target } }));

  const js = expression => win.webContents.executeJavaScript(expression);
  async function until(expression) {
    const deadline = Date.now() + 5000;
    while (!await js(expression)) {
      if (Date.now() >= deadline) assert.fail('Timed out waiting for ' + expression);
      await delay(20);
    }
  }
  async function click(selector) {
    const element = `el(${JSON.stringify(selector)})`;
    await until(`${element}?.checkVisibility() && !${element}.matches(':disabled')`);
    await js(`${element}.click()`);
  }
  const select = (id, value) => js(`el('#${id}').value = '${value}';
    el('#${id}').dispatchEvent(new Event('change', { bubbles: true }))`);
  const courts = () => js("[...document.querySelectorAll('#rows .court-number')].map(node => node.textContent)");

  await win.loadURL('courtwatch://app/index.html');
  await js(`
    window.el = selector => document.querySelector(selector);
    Date.now = () => ${now};
    document.execCommand = command => {
      if (command !== 'copy') return false;
      const event = new ClipboardEvent('copy', { clipboardData: new DataTransfer(), bubbles: true, cancelable: true });
      document.activeElement.dispatchEvent(event);
      window.copiedText = event.clipboardData.getData('text/plain');
      return event.defaultPrevented;
    };
    window.dispatchEvent(new Event('focus'));
  `);
  await until("el('input[value=xueyuanlu]').checked && el('#target-date').min === '2026-11-19' && !!window.Availability");
  await click('#account-action');
  await click('#monitor-action');
  await until("el('#count').textContent === '9'");
  await click('#open-target');
  await click('#target-weekly');
  await js(`el('#target-date').value = '${friday}'; el('#target-start').value = '18:00';
    el('#target-end').value = '20:00'; el('#target-form').requestSubmit()`);
  await until("el('#saved-range').textContent.includes('每周五') && !el('#save-target').disabled");
  assert.deepEqual(monitor.target, { date: friday, start: '18:00', end: '20:00', weekly: true });
  await click('#go-to-hits');
  assert.equal(await js("el('#target-only').getAttribute('aria-pressed')"), 'true');
  assert.deepEqual(await courts(), ['4', '7', '18', '7', '19']);
  await click('#reset-filters');

  await select('period-filter', 'morning');
  assert.deepEqual(await courts(), ['2']);
  await select('period-filter', 'afternoon');
  assert.deepEqual(await courts(), ['21', '4']);
  await click(`#date-filter [data-date="${friday}"]`);
  assert.deepEqual(await courts(), ['4']);
  await select('period-filter', 'evening');
  await select('venue-filter', '39');
  assert.deepEqual(await courts(), ['18', '19']);
  await click('#continuous');
  assert.deepEqual(await courts(), [], 'changing courts is not a continuous session');
  assert.ok(await js("el('#empty').checkVisibility() && (el('#copy-slots').disabled || !el('#copy-slots').checkVisibility())"));
  await select('venue-filter', '38');
  assert.deepEqual(await courts(), ['7', '7']);
  await click('#target-only');
  assert.deepEqual(await courts(), ['7']);
  assert.equal(await js("el('#rows .price').textContent"), '¥50');
  assert.equal(await js("el('#count').textContent"), '9', 'local filters do not change the campus total');
  await click('#copy-slots');
  const copied = await js('window.copiedText');
  assert.match(copied, /学院路校区.*连打.*11月20日.*18:00–20:00 主馆 7号.*¥50.*北航官网/s);
  assert.doesNotMatch(copied, /训练馆|19:00–21:00|11月19日 周四/);

  await click('#rows .court-number');
  await until("el('#invitation').open");
  assert.match(await js("el('#poster').getAttribute('aria-label')"), /学院路校区主馆 7 号场.*18:00–20:00.*50 元.*尚未预约/);
  await click('#copy-card');
  await until("el('#invitation-note').textContent.includes('已复制')");
  await click('#save-card');
  await until("el('#invitation-note').textContent.includes('PNG')");
  assert.deepEqual(exports, ['copy', 'save'].map(action => ({
    action, type: 'Uint8ClampedArray', length: 1080 * 1200 * 4,
  })), 'only the card pixels are exported');
  available = slots.filter(s => s.venue !== '38' || s.start !== '19:00');
  await monitor.check();
  await until("el('#count').textContent === '8' && el('#empty').checkVisibility()");
  assert.ok(await js("el('#copy-card').disabled && el('#save-card').disabled && el('#invitation-note').textContent.includes('已变')"),
    'a vanished option cannot be exported from an open card');
  await click('#close-invitation');
  await until("document.activeElement === el('#schedule-title-label')");
  assert.deepEqual(await courts(), [], 'a fresh scan retires a session that lost one hour');
  await click('#reset-filters');
  assert.equal((await courts()).length, 8);
  assert.equal(await js("document.querySelectorAll('#rows .date-cell').length"), 2);
  win.setContentSize(500, 760);
  await until('innerWidth <= 520');
  assert.ok(await js(`['#period-filter', '#venue-filter', '#continuous', '#copy-slots'].every(selector => {
    const node = el(selector);
    const box = node.getBoundingClientRect();
    return node.checkVisibility() && box.left >= -1 && box.right <= innerWidth + 1;
  })`), 'the planner controls fit a narrow workspace');
  win.setContentSize(1080, 760);
  await until('innerWidth > 660');
  await select('venue-filter', '39');
  await click('#target-only');
  await click('#monitor-action');
  await click('input[name=campus][value=shahe]');
  await click('#monitor-action');
  await until("el('#count').textContent === '3'");
  assert.deepEqual(await courts(), ['3', 'B2', 'B2'], 'campus changes discard the previous hall and target filters');
  await click('#continuous');
  assert.deepEqual(await courts(), ['B2']);
  await click('#account-action');
  await until("el('#account-state').textContent === '尚未登录'");
  assert.deepEqual(await courts(), []);
  await click('#account-action');
  await click('#monitor-action');
  await until("el('#count').textContent === '3'");
  assert.equal((await courts()).length, 3, 'a new session starts without local filters');
  await click('#monitor-action');
  await click('input[name=campus][value=xueyuanlu]');
  await click('#open-target');
  await until("el('#target-weekly').getAttribute('aria-pressed') === 'true'");
  await js("Date.now = () => Date.parse('2026-11-20T20:00:00+08:00'); window.dispatchEvent(new Event('focus'))");
  assert.equal(await js("el('#target-date').value"), '2026-11-27', 'at the exact end, edit the next occurrence');
  await click('#target-once');
  assert.equal(await js("el('#target-weekly').getAttribute('aria-pressed')"), 'false');
  assert.ok(monitor.target.weekly, 'a draft does not change the saved alert');
  console.log('Planner checks passed: weekly alerts, hall and time filters, two-hour sessions, sharing, resizing and session isolation.');
}

app.whenReady().then(run).then(() => app.exit(0)).catch(error => {
  console.error(error.stack);
  app.exit(1);
});
