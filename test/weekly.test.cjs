'use strict';

const assert = require('node:assert/strict');
const { test } = require('node:test');
const { mkdtemp, writeFile, rm } = require('node:fs/promises');
const { join } = require('node:path');
const { tmpdir } = require('node:os');
const { validTarget, targetFields, matchesTarget } = require('../src/courts.cjs');
const { CourtMonitor } = require('../src/monitor.cjs');
const { Preferences } = require('../src/preferences.cjs');

const once = { date: '2027-12-28', start: '18:00', end: '20:00' };
const weekly = { ...once, weekly: true };
const slot = (date, overrides) => ({
  venue: '57', court: 'B1', date, start: '18:00', end: '19:00', price: 25, ...overrides,
});

test('only an explicit boolean opts into weekly alerts and one-off targets keep their format', () => {
  assert.ok(validTarget(weekly));
  assert.deepEqual(targetFields({ ...weekly, unknown: 1 }), weekly);
  for (const target of [once, { ...once, weekly: false }]) {
    assert.ok(validTarget(target));
    assert.deepEqual(targetFields(target), once);
    assert.equal(matchesTarget(slot('2028-01-04'), target), false);
  }
  for (const value of [null, undefined, 'true', 'false', 0, 1, [], {}]) {
    assert.equal(validTarget({ ...once, weekly: value }), false);
  }
  assert.equal(validTarget(Object.assign(Object.create({ weekly: true }), once)), false);
  assert.equal(validTarget({ ...weekly, date: '2027-02-29' }), false);
});

test('weekly alerts respect the first date, Beijing weekday and both clock boundaries', () => {
  for (const date of ['2027-12-28', '2028-01-04', '2028-02-29', '2028-03-14']) {
    assert.ok(matchesTarget(slot(date, { end: '20:00' }), weekly), date);
    assert.ok(matchesTarget(slot(date, { start: '19:00', end: '20:00' }), weekly), date);
    assert.equal(matchesTarget(slot(date, { start: '17:59' }), weekly), false);
    assert.equal(matchesTarget(slot(date, { end: '20:01' }), weekly), false);
  }
  for (const date of ['2027-12-21', '2027-12-27', '2028-02-28', '2028-03-01']) {
    assert.equal(matchesTarget(slot(date), weekly), false, date);
  }
});

test('weekly targets survive restart and a malformed flag mutes only its campus', async t => {
  const dir = await mkdtemp(join(tmpdir(), 'houyu-weekly-'));
  t.after(() => rm(dir, { recursive: true, force: true }));
  const file = join(dir, 'prefs.json');
  const options = { campus: 'shahe', interval: 2, targets: { shahe: weekly, xueyuanlu: once } };
  await new Preferences(file, {}).saveOptions(options);
  const loaded = new Preferences(file, {});
  await loaded.load();
  assert.deepEqual(loaded.options, options);
  options.targets.shahe = { ...weekly, weekly: 'false' };
  await writeFile(file, JSON.stringify({ options }));
  await loaded.load();
  assert.deepEqual(loaded.options.targets, { shahe: null, xueyuanlu: once });
  assert.equal(matchesTarget(slot(once.date), loaded.options.targets.shahe), false);
});

test('a later week highlights only matching slots and rechecks retries against live target edits', async t => {
  let now = Date.parse('2028-02-28T13:00:00+08:00');
  const day = '2028-02-29';
  const other = '2028-03-01';
  const candidates = [slot(day), slot(other), slot(day, { start: '20:00', end: '21:00' })];
  let sample = { dates: [day, other], slots: [], reserved: candidates };
  const messages = [];
  const monitor = new CourtMonitor({
    options: { campus: 'shahe', interval: 2, targets: { shahe: weekly } },
    now: () => now, onChange() {}, checkVenue: async () => sample,
    async dispatch(build) {
      messages.push(build());
      return { kind: 'retry', text: 'limited', retryAfterMs: 1000 };
    },
  });
  t.after(() => monitor.stop());
  monitor.setAuth('signed-in');
  monitor.setDelivery(true, true);
  monitor.start();
  await monitor.check();
  sample = { dates: [day, other], slots: candidates, reserved: [] };
  await monitor.check();
  assert.deepEqual(monitor.state().rows.map(row => row.inTarget), [true, false, false]);
  assert.equal(messages.length, 1);
  assert.match(messages[0].title, /目标场次重新可约.*沙河校区 1 场次/);
  assert.match(messages[0].markdown, /2月29日/);
  assert.equal(monitor.pending.size, 1);
  const green = sample;
  now += 1000;
  sample = { dates: [other], slots: [slot(other)], unreadDates: [day] };
  await monitor.check();
  assert.equal(messages.length, 1);
  assert.equal(monitor.pending.size, 1);
  monitor.setOptions({ ...monitor.options, targets: { shahe: { ...once, date: other } } });
  assert.equal(monitor.pending.size, 0);
  monitor.setOptions({ ...monitor.options, targets: { shahe: weekly } });
  sample = green;
  await monitor.check();
  assert.equal(messages.length, 1, 'widening the target does not replay an old reopening');
});
