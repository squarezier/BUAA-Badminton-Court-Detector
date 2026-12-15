'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');
const { groupSlots } = require('../src/courts.cjs');
const { filter, count, share } = require('../src/ui/availability.js');

const date = '2026-12-16';
const tomorrow = '2026-12-17';
const slot = (start, end, extra) => ({ date, start, end, venue: '38', courts: [1], price: 25, ...extra });
const twoHours = { continuous: true };
const checked = { campus: 'xueyuanlu', lastAt: Date.parse('2026-12-15T10:26:30Z') };

test('availability combines date, venue and target with Beijing start periods', () => {
  const rows = [
    slot('11:30', '12:30'),
    slot('12:00', '13:00', { venue: '39', inTarget: true }),
    slot('17:59', '18:30', { venue: '39', date: tomorrow }),
    slot('18:00', '19:00', { date: tomorrow, courts: [3, 4] }),
  ];
  assert.deepEqual(filter(rows, { date: '', venue: '', period: 'all' }), rows);
  assert.equal(count(rows), 5);
  assert.deepEqual(filter(rows, { period: 'morning' }), [rows[0]]);
  assert.deepEqual(filter(rows, { period: 'afternoon' }), rows.slice(1, 3));
  assert.deepEqual(filter(rows, { period: 'evening' }), [rows[3]]);
  assert.deepEqual(filter(rows, { date, venue: '39', period: 'afternoon', targetOnly: true }), [rows[1]]);
  assert.deepEqual(filter(rows, { date: tomorrow, venue: '39', targetOnly: true }), []);
  assert.deepEqual(filter(rows, { date, venue: '38', period: 'afternoon' }), []);
});

test('two-hour options never bridge gaps, overlaps, dates, venues or different courts', () => {
  const first = slot('17:00', '18:00');
  const second = slot('18:00', '19:00');
  for (const extra of [{ date: tomorrow }, { venue: '39' }, { start: '18:01' }, { start: '17:59' }, { courts: [2] }]) {
    assert.deepEqual(filter([first, { ...second, ...extra }], twoHours), []);
  }
  assert.deepEqual(filter([{ ...first, venue: '57' }, { ...second, venue: '57', courts: ['B1'] }], twoHours), []);
  assert.deepEqual(filter([first, second], { ...twoHours, period: 'evening' }), []);
  assert.equal(count(filter([first, second], { ...twoHours, period: 'afternoon' })), 1);
});

test('two-hour limit uses complete intervals and recovers shorter runs after an overshoot', () => {
  const rows = [
    slot('09:00', '10:15'), slot('10:15', '11:30'), slot('11:30', '12:15'),
    slot('13:00', '15:00', { price: 0 }), slot('15:00', '18:00'),
  ];
  assert.deepEqual(filter(rows, twoHours).map(row => [row.start, row.end, row.minutes, row.price]), [
    ['10:15', '12:15', 120, 50], ['13:00', '15:00', 120, 0],
  ]);
});

test('same court and start are counted once, with totals in cents and natural court order', () => {
  const venue = '57';
  const first = slot('17:30', '18:00', { venue, courts: ['B1', 12, 2, 2], price: 0.1 });
  const second = slot('18:00', '19:30', { venue, courts: [2, 12, 'B1', 'B2'], price: 0.2 });
  const rows = [second, first, first, slot('17:30', '18:00', { venue, courts: ['B2'], price: 10 })];
  const before = structuredClone(rows);
  const choices = filter(rows, twoHours);
  assert.equal(count(choices), 4);
  assert.deepEqual(choices.map(row => [row.price, row.courts]), [[0.3, [2, 12, 'B1']], [10.2, ['B2']]]);
  assert.deepEqual(rows, before);
});

test('three consecutive hours offer both start times, only full matches count as in target', () => {
  const rows = [
    slot('17:00', '18:00', { inTarget: false }),
    slot('18:00', '19:00', { inTarget: true }),
    slot('19:00', '20:00', { inTarget: true }),
  ];
  const choices = filter(rows, twoHours);
  assert.deepEqual(choices.map(row => [row.start, row.end, row.inTarget]), [
    ['17:00', '19:00', false], ['18:00', '20:00', true],
  ]);
  assert.deepEqual(filter(rows, { ...twoHours, targetOnly: true }), [choices[1]]);
  assert.deepEqual(filter(rows, { ...twoHours, date: tomorrow }), []);
});

test('two-hour runs agree with an independent exhaustive search of a mixed timetable', () => {
  const clock = i => `${String(7 + Math.floor(i / 4)).padStart(2, '0')}:${['00', '15', '30', '45'][i % 4]}`;
  const slots = [];
  const expected = [];
  for (const day of [date, tomorrow]) {
    for (const venue of ['38', '39']) {
      for (let court = 1; court <= 18; court++) {
        const prices = Array.from({ length: 60 }, (_, i) =>
          (i + Number(venue) + court) % (9 + court % 6) ? (i * court + Number(venue)) % 20 : null);
        prices.forEach((price, i) => {
          if (price === null) return;
          slots.push({ date: day, start: clock(i), end: clock(i + 1), venue, court, price });
          const run = prices.slice(i, i + 8);
          if (run.length === 8 && !run.includes(null)) {
            expected.push([day, venue, court, clock(i), clock(i + 8), run.reduce((a, b) => a + b)]);
          }
        });
      }
    }
  }
  const choices = filter(groupSlots(slots), twoHours);
  const actual = choices.flatMap(row => row.courts.map(court => [row.date, row.venue, court, row.start, row.end, row.price]));
  assert.equal(count(choices), expected.length);
  assert.deepEqual(actual.sort(), expected.sort());
});

test('group copy uses the filtered options and Beijing check time, without unrelated state', () => {
  const rows = [
    slot('17:00', '18:00', { courts: [99], venue: '39' }),
    slot('18:00', '19:00', { courts: [3, 5], price: 15 }),
    slot('19:00', '20:00', { courts: [3, 5] }),
  ];
  const choices = filter(rows, { ...twoHours, venue: '38' });
  const message = share(choices, { ...twoHours, ...checked, account: 'private' });
  assert.match(message, /学院路校区 · 连打 2 小时/);
  assert.match(message, /12月16日 周三/);
  assert.match(message, /18:00–20:00 主馆 3、5号 · 合计 ¥40\/场/);
  assert.match(message, /12月15日\s+18:26:30 核验（北京时间）/);
  assert.match(message, /北航官网确认/);
  assert.doesNotMatch(message, /99|训练馆|private/);
});

test('copy omits elapsed starts, refuses unknown checks and handles free B courts', () => {
  const options = { campus: 'shahe', lastAt: Date.parse('2026-12-15T16:00:00Z') };
  const rows = [
    slot('08:00', '09:00', { venue: '57', courts: [5] }),
    slot('09:00', '10:00', { venue: '57', courts: ['B1', 'B2'], price: 0 }),
  ];
  assert.equal(share([], options), '');
  assert.equal(share(rows, { ...options, lastAt: null }), '');
  assert.equal(share(rows, { ...options, now: Date.parse('2026-12-16T01:00:00Z') }), '');
  const message = share(rows, { ...options, now: Date.parse('2026-12-16T00:00:00Z') });
  assert.match(message, /12月16日\s+00:00:00 核验/);
  assert.match(message, /综合馆 B1、B2号 · 免费/);
  assert.doesNotMatch(message, /08:00|5号/);
});

test('long group copy truncates only between rows and states remaining group and choice counts', () => {
  const rows = Array.from({ length: 12 }, (_, i) => slot(`${10 + i}:00`, `${11 + i}:00`, { courts: [1, 2] }));
  const message = share(rows, checked);
  assert.match(message, /另有 2 组（4 场次）未列出/);
  assert.doesNotMatch(message, /20:00–21:00/);
  const crowded = rows.map(row => ({ ...row, courts: Array.from({ length: 120 }, (_, i) => i + 1) }));
  const short = share(crowded, checked);
  assert.match(short, /119、120号/);
  assert.match(short, /另有 11 组（1320 场次）未列出/);
  assert.ok(short.length < 740);
});
