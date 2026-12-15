'use strict';

const app = window.courtWatch;
document.documentElement.dataset.platform = app?.platform ?? '';
const get = id => document.getElementById(id);
const text = (id, value) => { if (get(id).textContent !== value) get(id).textContent = value; };
const time = new Intl.DateTimeFormat('zh-CN', { timeZone: 'Asia/Shanghai', hour: '2-digit', minute: '2-digit', hourCycle: 'h23' });
const timeWithSeconds = new Intl.DateTimeFormat('zh-CN', { timeZone: 'Asia/Shanghai', hour: '2-digit', minute: '2-digit', second: '2-digit', hourCycle: 'h23' });
const weekday = new Intl.DateTimeFormat('zh-CN', { timeZone: 'Asia/Shanghai', weekday: 'short' });
const isoDay = new Intl.DateTimeFormat('en-CA', { timeZone: 'Asia/Shanghai', year: 'numeric', month: '2-digit', day: '2-digit' });
const number = new Intl.NumberFormat('zh-CN', { maximumFractionDigits: 2 });
const campusNames = { shahe: '沙河校区', xueyuanlu: '学院路校区' };
let current;
let busy = false;
let toastTimer;
let connectionDraftTimer;
let renderedRows = '';
let expiryTimer;
let intervalDirty = false;
let pushError = '';
let testingPush = false;
let editorVersion;
let editorDay;
let editorOccurrence;
let weeklyDraft = false;
let continuous = false;
let targetOnly = false;
let visibleRows = [];
let invitation;
let exporting = false;
let targetDirty = false;
let replacingConnection = false;
let bookingVenues = '';
let viewedDate = '';
let renderedDates = '';

const venueNames = { '38': '主馆', '39': '训练馆', '57': '综合馆' };
const venueName = venue => venueNames[venue.id] ?? venue.label;

function showToast(message) {
  const toast = get('toast');
  toast.textContent = message;
  toast.hidden = false;
  playMotion(toast, 'houyu-toast', [{ opacity: .7, transform: 'translateY(4px)' }, { opacity: 1, transform: 'none' }], 220);
  clearTimeout(toastTimer);
  toastTimer = setTimeout(() => { toast.hidden = true; }, 4800);
}

async function act(action) {
  if (busy) return;
  busy = true;
  if (current) render();
  try { await action(); }
  catch (error) { showToast(error.message?.replace(/^Error: /, '') || '操作未完成，请重试。'); }
  finally {
    busy = false;
    if (current) render();
  }
}

function runPushAction(action) {
  return act(async () => {
    pushError = '';
    try { await action(); }
    catch (error) { pushError = error.message?.replace(/^Error: /, '') || '操作未完成，请重试。'; }
  });
}

function runPushTest(action) {
  return runPushAction(async () => {
    testingPush = true;
    render();
    try {
      await action();
      if (activePage === 'feishu' && current.pushService === 'feishu') {
        fly(get('letter-plane'), get('letter-trail'), 'houyu-letter', 460);
        reveal(get('push-feedback'));
      }
    } finally { testingPush = false; }
  });
}

function clearConnectionInputs() {
  clearTimeout(connectionDraftTimer);
  get('feishu-webhook').value = '';
  get('feishu-secret').value = '';
}

const compactLayout = matchMedia('(max-width: 660px)');
const reducedMotion = matchMedia('(prefers-reduced-motion: reduce)');
const pageScroll = new Map();
let activePage = 'monitor';

function stopMotion(root) {
  for (const animation of root.getAnimations({ subtree: true })) {
    if (animation.id.startsWith('houyu-')) animation.cancel();
  }
}

function playMotion(element, id, frames, duration, easing = 'cubic-bezier(.22,.72,.28,1)') {
  if (reducedMotion.matches || !element.checkVisibility()) return;
  for (const animation of element.getAnimations()) {
    if (animation.id === id) animation.cancel();
  }
  element.animate(frames, { id, duration, easing });
}

function reveal(element) {
  playMotion(element, 'houyu-reveal', [{ opacity: .87, transform: 'translateY(5px)' }, { opacity: 1, transform: 'none' }], 230);
}

const flightEasing = 'cubic-bezier(.28,.22,.34,1)';

function fly(element, route, id, duration) {
  if (reducedMotion.matches || !element.checkVisibility()) return;
  const length = route.getTotalLength();
  let angle = 0;
  const frames = Array.from({ length: 25 }, (_, index) => {
    const at = length * index / 24;
    const point = route.getPointAtLength(at);
    const before = route.getPointAtLength(Math.max(0, at - .3));
    const after = route.getPointAtLength(Math.min(length, at + .3));
    const heading = Math.atan2(after.y - before.y, after.x - before.x) * 180 / Math.PI;
    angle = heading + 360 * Math.round((angle - heading) / 360);
    return { transform: `translate(${point.x}px, ${point.y}px) rotate(${angle}deg)` };
  });
  playMotion(element, id, frames, duration, flightEasing);
}

function showServe() {
  playMotion(get('serve-arc'), 'houyu-serve', [{ strokeDashoffset: '1' }, { strokeDashoffset: '0' }], 480, flightEasing);
  fly(get('shuttle'), get('serve-arc'), 'houyu-shuttle', 480);
}

function drawDial() {
  const dial = get('dial-range');
  const end = dial.getAttribute('stroke-dasharray');
  if (end) playMotion(dial, 'houyu-dial', [{ strokeDasharray: '0 1440' }, { strokeDasharray: end }], 390);
}

function moveNavInk(button) {
  const ink = get('nav-ink');
  if (ink.parentElement === button) return;
  const slide = !reducedMotion.matches && !compactLayout.matches;
  const from = slide ? ink.getBoundingClientRect().top : 0;
  stopMotion(ink);
  button.prepend(ink);
  if (!slide) return;
  const offset = from - ink.getBoundingClientRect().top;
  if (Math.abs(offset) > .5) {
    playMotion(ink, 'houyu-nav', [{ transform: `translateY(${offset}px)` }, { transform: 'none' }], 240);
  }
}

reducedMotion.addEventListener('change', () => {
  if (reducedMotion.matches) stopMotion(document.documentElement);
});

function setSidebar(open) {
  const opened = compactLayout.matches && open;
  const sidebar = get('sidebar');
  if (opened) sidebar.dataset.disclosure = '';
  else if (!compactLayout.matches) delete sidebar.dataset.disclosure;
  get('rail-toggle').setAttribute('aria-expanded', String(opened));
  sidebar.classList.toggle('open', opened);
  sidebar.inert = compactLayout.matches && !opened;
  get('workspace').inert = opened;
}

function showPage(page) {
  const workspace = get('workspace');
  const changed = page !== activePage;
  if (changed) {
    clearTimeout(toastTimer);
    get('toast').hidden = true;
    pageScroll.set(activePage, workspace.scrollTop);
    stopMotion(get(`page-${activePage}`));
  }
  setSidebar(false);
  if (page !== 'feishu') {
    clearConnectionInputs();
    replacingConnection = false;
    pushError = '';
    if (current) render();
  }
  for (const nav of document.querySelectorAll('[data-page]')) {
    const selected = nav.dataset.page === page;
    nav.classList.toggle('current', selected);
    if (selected) {
      nav.setAttribute('aria-current', 'page');
      moveNavInk(nav);
    }
    else nav.removeAttribute('aria-current');
    get(`page-${nav.dataset.page}`).hidden = !selected;
  }
  const panel = get(`page-${page}`);
  const title = panel.querySelector('h1');
  title.tabIndex = -1;
  title.focus({ preventScroll: true });
  if (changed) {
    activePage = page;
    workspace.scrollTop = pageScroll.get(page) ?? 0;
    reveal(panel);
    if (page === 'monitor') showServe();
    if (page === 'target') drawDial();
    if (page === 'feishu') {
      playMotion(document.querySelector('.message-card'), 'houyu-card',
        [{ opacity: .8, transform: 'translateY(6px) rotate(-.6deg)' }, { opacity: 1, transform: 'none' }], 310);
    }
  }
}

function shortDay(value) {
  const [, month, day] = value.split('-');
  return `${Number(month)}月${Number(day)}日 ${weekday.format(new Date(`${value}T12:00:00+08:00`))}`;
}

function nextOccurrenceEnd(target, now) {
  if (!target) return 0;
  const first = Date.parse(`${target.date}T${target.end}:00+08:00`);
  if (!target.weekly || first > now) return first;
  const week = 7 * 86400000;
  return first + (Math.floor((now - first) / week) + 1) * week;
}

function setPressed(button, selected) {
  if (button.getAttribute('aria-pressed') !== String(selected)) button.setAttribute('aria-pressed', String(selected));
}

function renderDraft() {
  const date = get('target-date').value;
  const start = get('target-start').value;
  const end = get('target-end').value;
  setPressed(get('target-weekly'), weeklyDraft);
  setPressed(get('target-once'), !weeklyDraft);
  text('date-label', weeklyDraft ? '首次日期' : '日期');
  for (const button of get('date-presets').children) setPressed(button, button.dataset.day === date);
  for (const button of get('time-presets').children) {
    setPressed(button, button.dataset.start === start && button.dataset.end === end);
  }
  const day = new Date(`${date}T12:00:00+08:00`);
  const rule = weeklyDraft && Number.isFinite(day.getTime()) ? `每${weekday.format(day)}重复。` : '';
  text('draft-summary', rule + '按北京时间，场次须完整落在时段内。');
}

function renderDatePresets(now) {
  get('date-presets').replaceChildren(...['今天', '明天', '后天'].map((label, offset) => {
    const button = document.createElement('button');
    button.type = 'button';
    const day = isoDay.format(now + offset * 86400000);
    button.dataset.day = day;
    button.textContent = label;
    button.title = shortDay(day);
    button.setAttribute('aria-label', `${label}，${button.title}`);
    return button;
  }));
}

function renderTarget(options, venues, now) {
  const target = options.targets?.[options.campus];
  const version = JSON.stringify([options.campus, target === undefined ? 'all' : target]);
  const endsAt = nextOccurrenceEnd(target, now);
  const occurrence = target?.weekly ? isoDay.format(endsAt) : target?.date;
  const expired = Boolean(target && endsAt <= now);
  const mode = target ? (expired ? 'expired' : 'active') : (target === null ? 'invalid' : 'all');
  const campus = campusNames[options.campus];
  const coverage = `${venues.map(venueName).join('、')} · 全部场号`;
  text('target-coverage', coverage);
  const today = isoDay.format(now);
  let range = '全部退订';
  let place = '所有时段、所有场号';
  let note = '';
  if (target) {
    const year = target.date.slice(0, 4);
    const yearLabel = year === today.slice(0, 4) ? '' : `${year}年`;
    range = `${yearLabel}${shortDay(target.date)}${expired ? ' · 已结束' : ''}`;
    place = `${target.start}–${target.end}`;
    if (target.weekly) range = `每${weekday.format(endsAt)}`;
    if (expired) note = '目标已结束。修改日期或移除目标后可继续接收提醒。';
  } else if (target === null) {
    range = '目标无法读取';
    place = '提醒已暂停';
    note = '请重新保存或移除目标。';
  }
  text('target-campus', campus);
  get('next-target').hidden = !target?.weekly;
  const nextDate = target?.weekly ? (occurrence.slice(0, 4) === today.slice(0, 4) ? '' : occurrence.slice(0, 4) + '年') + shortDay(occurrence) : '';
  text('next-target', nextDate ? `下次目标 · ${nextDate}` : '');
  get('target-summary').dataset.state = mode;
  get('saved-heading').parentElement.dataset.state = mode;
  text('saved-range', range);
  text('shortcut-range', target?.weekly ? `${range} · ${nextDate.split(' ')[0]}` : range);
  text('saved-place', place);
  get('saved-place').classList.toggle('saved-hours', Boolean(target));
  const minute = clock => Number(clock.slice(0, 2)) * 60 + Number(clock.slice(3));
  const start = target ? minute(target.start) : 0;
  const end = target ? minute(target.end) : target === null ? 0 : 1440;
  if (version !== editorVersion) {
    get('band-range').setAttribute('x', String(start));
    get('band-range').setAttribute('width', String(end - start));
    get('band-ends').setAttribute('d', `M${start} 3v17 M${end} 3v17`);
    get('dial-range').setAttribute('stroke-dasharray', `${end - start} ${1440 - (end - start)}`);
    get('dial-range').setAttribute('stroke-dashoffset', String(-start));
  }
  get('day-band').hidden = target === null;
  const duration = end - start;
  const parts = [Math.floor(duration / 60) ? `${Math.floor(duration / 60)} 小时` : '', duration % 60 ? `${duration % 60} 分钟` : ''].filter(Boolean);
  text('band-duration', target ? `时长 ${parts.join(' ')}` : '全天');
  text('shortcut-place', target ? place : '');
  text('shortcut-scope', mode === 'active' ? `${campus} · 全部场号` : mode === 'all' ? '' : '此校区提醒已暂停');
  text('saved-note', note);
  get('saved-note').hidden = !note;
  text('target-link-label', target === undefined ? '设置目标' : '编辑');
  get('open-target').setAttribute('aria-label', target === undefined ? '设置提醒目标' : '编辑提醒目标');
  get('clear-target').hidden = target === undefined;
  get('target-date').min = today;
  if (version !== editorVersion) targetDirty = false;
  if (editorDay !== today) renderDatePresets(now);
  if (version !== editorVersion || (!targetDirty && (occurrence !== editorOccurrence || (!target && editorDay !== today)))) {
    editorVersion = version;
    weeklyDraft = Boolean(target?.weekly);
    get('target-date').value = occurrence ?? isoDay.format(now + 86400000);
    get('target-start').value = target?.start ?? '18:00';
    get('target-end').value = target?.end ?? '20:00';
    get('target-error').hidden = true;
    get('target-date').removeAttribute('aria-invalid');
    get('target-end').removeAttribute('aria-invalid');
  }
  editorDay = today;
  editorOccurrence = occurrence;
  renderDraft();
  for (const control of get('target-form').elements) control.disabled = busy;
  get('clear-target').disabled = busy;
  const nextMidnight = Date.parse(`${today}T00:00:00+08:00`) + 86400000;
  return endsAt > now ? Math.min(endsAt, nextMidnight) : nextMidnight;
}

function validateTargetRange(focus = false) {
  const date = get('target-date');
  const start = get('target-start');
  const end = get('target-end');
  const error = get('target-error');
  let field;
  let message = '';
  if (date.value && date.value < date.min) {
    field = date;
    message = '请选择今天或以后的日期。';
  } else if (start.value && end.value && start.value >= end.value) {
    field = end;
    message = '结束时间需要晚于开始时间。';
  } else if (Date.parse(`${date.value}T${end.value}:00+08:00`) <= Date.now()) {
    field = end;
    message = '请选择尚未结束的北京时间段。';
  }
  for (const input of [date, end]) input.setAttribute('aria-invalid', String(input === field));
  text('target-error', message);
  error.hidden = !message;
  if (focus && field) field.focus();
  return !field;
}

function visibleBand() {
  const band = get('band-range');
  if (reducedMotion.matches || !band.checkVisibility()) return null;
  const track = band.ownerSVGElement.getBoundingClientRect();
  const rect = band.getBoundingClientRect();
  if (!track.width || !rect.width) return null;
  const units = band.ownerSVGElement.viewBox.baseVal.width / track.width;
  return { start: (rect.left - track.left) * units, width: rect.width * units,
    savedStart: band.x.baseVal.value, savedWidth: band.width.baseVal.value };
}

function settleBand(previous) {
  if (!previous) return;
  const range = get('band-range');
  const start = range.x.baseVal.value;
  const width = range.width.baseVal.value;
  if (!width || (start === previous.savedStart && width === previous.savedWidth)) return;
  const scale = previous.width / width;
  const offset = previous.start - start * scale;
  playMotion(get('band-selection'), 'houyu-range',
    [{ transform: `translateX(${offset}px) scaleX(${scale})` }, { transform: 'none' }], 320);
  drawDial();
}

function submitTarget(event) {
  event.preventDefault();
  if (!current || !validateTargetRange(true)) return;
  const date = get('target-date').value;
  const start = get('target-start').value;
  const end = get('target-end').value;
  const error = get('target-error');
  const campus = current.options.campus;
  const target = weeklyDraft ? { date, start, end, weekly: true } : { date, start, end };
  void act(async () => {
    try {
      const previous = visibleBand();
      await app.saveTarget(campus, target);
      targetDirty = false;
      error.hidden = true;
      if (activePage === 'target' && current.options.campus === campus) {
        settleBand(previous);
        reveal(get('saved-place'));
        showToast(target.weekly ? '每周提醒已保存。' : '提醒目标已保存。');
      }
    } catch (err) { text('target-error', err.message || '目标保存失败，请重试。'); error.hidden = false; }
  });
}

function appendCell(row, value) {
  const cell = row.insertCell();
  cell.textContent = value;
  return cell;
}

function renderBookingLinks(venues) {
  const key = venues.map(venue => venue.id).join(',');
  if (bookingVenues === key) return;
  bookingVenues = key;
  get('booking-links').replaceChildren(...venues.map((venue, index) => {
    const link = document.createElement('button');
    link.type = 'button';
    link.className = 'quiet';
    if (index === 0) link.id = 'open-booking';
    link.textContent = `${venueName(venue)}预约 ↗`;
    link.setAttribute('aria-label', `打开${venue.label}官方预约页`);
    link.addEventListener('click', () => act(() => app.openVenue(venue.id)));
    return link;
  }));
}

function renderDateFilter(rows, verifiedDates, now) {
  const dates = [...new Set(rows.map(row => row.date))];
  if (!verifiedDates.includes(viewedDate) && !dates.includes(viewedDate)) viewedDate = '';
  if (viewedDate && !dates.includes(viewedDate)) dates.push(viewedDate);
  dates.sort();
  const today = isoDay.format(now);
  const key = JSON.stringify([dates, today]);
  const group = get('date-filter');
  const focusDate = group.contains(document.activeElement) ? document.activeElement.dataset.date : null;
  group.hidden = dates.length < 2 && !viewedDate;
  if (group.hidden && focusDate != null) get('schedule-title-label').focus({ preventScroll: true });
  if (key !== renderedDates) {
    renderedDates = key;
    const tomorrow = isoDay.format(now + 86400000);
    group.replaceChildren(...['', ...dates].map(date => {
      const button = document.createElement('button');
      button.type = 'button';
      button.dataset.date = date;
      button.textContent = !date ? '全部' : date === today ? '今天' : date === tomorrow ? '明天' : date.slice(5).replace('-', '/');
      button.setAttribute('aria-label', date ? shortDay(date) : '全部日期');
      return button;
    }));
    if (!group.hidden && focusDate != null) {
      const next = [...group.children].find(button => button.dataset.date === focusDate) ?? group.firstElementChild;
      next.focus({ preventScroll: true });
    }
  }
  for (const button of group.children) button.setAttribute('aria-pressed', String(button.dataset.date === viewedDate));
}

function renderTable(rows, venues, now) {
  const today = isoDay.format(now);
  const tomorrow = isoDay.format(now + 86400000);
  const fingerprint = JSON.stringify([today, rows]);
  if (fingerprint === renderedRows) return;
  renderedRows = fingerprint;
  const body = get('rows');
  const focusedSlot = body.contains(document.activeElement) ? document.activeElement.dataset.slot : null;
  body.replaceChildren();
  let restoreFocus;
  let dateCell;
  for (const slot of rows) {
    const row = body.insertRow();
    if (dateCell?.dataset.date !== slot.date) {
      row.className = 'new-day';
      dateCell = document.createElement('th');
      dateCell.className = 'date-cell';
      dateCell.id = `day-${slot.date}`;
      dateCell.dataset.date = slot.date;
      dateCell.setAttribute('aria-label', shortDay(slot.date));
      const day = document.createElement('strong');
      day.textContent = slot.date.slice(5).replace('-', '/');
      const week = document.createElement('small');
      const relative = slot.date === today ? '今天' : slot.date === tomorrow ? '明天' : '';
      const dayOfWeek = weekday.format(new Date(`${slot.date}T12:00:00+08:00`));
      week.textContent = [relative, dayOfWeek].filter(Boolean).join(' · ');
      dateCell.append(day, week);
      row.append(dateCell);
    } else {
      dateCell.rowSpan++;
    }
    const timeCell = row.insertCell();
    timeCell.className = 'slot-time';
    const starts = document.createElement('strong');
    starts.textContent = slot.start;
    timeCell.append(starts, `–${slot.end}`);
    if (slot.inTarget) {
      row.classList.add('in-target');
      const label = document.createElement('small');
      label.className = 'target-caption';
      label.textContent = '目标内';
      timeCell.append(label);
    }
    const venue = venues.find(item => item.id === slot.venue);
    const link = document.createElement('button');
    link.type = 'button';
    link.className = 'quiet venue-link';
    link.dataset.venue = slot.venue;
    link.dataset.slot = JSON.stringify([slot.date, slot.start, slot.end, slot.venue, slot.price]);
    if (focusedSlot === link.dataset.slot) restoreFocus = link;
    link.textContent = venue ? venueName(venue) : '预约页';
    link.setAttribute('aria-label', `打开${venue?.label ?? '场馆'}官方预约页`);
    link.addEventListener('click', () => act(() => app.openVenue(slot.venue)));
    row.insertCell().append(link);
    const courts = document.createElement('span');
    courts.className = 'court-numbers';
    courts.setAttribute('role', 'group');
    courts.setAttribute('aria-label', `${slot.courts.join('、')}号`);
    const when = `${shortDay(slot.date)} ${slot.start}–${slot.end} ${link.textContent}`;
    for (const court of slot.courts) {
      const mark = document.createElement('button');
      mark.type = 'button';
      mark.title = '生成约球卡';
      mark.setAttribute('aria-haspopup', 'dialog');
      mark.setAttribute('aria-label', `${when} ${court} 号场，生成约球卡`);
      mark.dataset.slot = JSON.stringify([slot.date, slot.start, slot.end, slot.venue, slot.price, court]);
      if (mark.dataset.slot === focusedSlot) restoreFocus = mark;
      mark.addEventListener('click', () => openInvitation(slot, court, mark));
      mark.className = 'court-number';
      mark.textContent = court;
      courts.append(mark);
    }
    row.insertCell().append(courts);
    appendCell(row, slot.price ? `¥${number.format(slot.price)}` : '免费').className = 'price';
    const columns = ['time', 'venue', 'courts', 'price'];
    row.querySelectorAll('td').forEach((cell, index) => cell.headers = `${dateCell.id} col-${columns[index]}`);
  }
  if (focusedSlot) (restoreFocus ?? get('schedule-title-label')).focus({ preventScroll: true });
}

function invitationAvailable() {
  if (!invitation || current.auth !== 'signed-in' || current.options.campus !== invitation.campus) return false;
  const { slot, court } = invitation;
  return visibleRows.some(row => row.date === slot.date && row.start === slot.start && row.end === slot.end &&
    row.venue === slot.venue && row.price === slot.price && row.courts.includes(court));
}

function updateInvitation() {
  const dialog = get('invitation');
  if (!dialog.open) return;
  if (current.auth !== 'signed-in' || current.options.campus !== invitation?.campus) {
    dialog.close();
    return;
  }
  const valid = invitationAvailable();
  const changed = dialog.classList.contains('unavailable');
  dialog.classList.toggle('unavailable', !valid);
  get('copy-card').disabled = get('save-card').disabled = exporting || !valid;
  if (!valid) text('invitation-note', '余量或价格已变，暂时无法分享。请回到列表重新选择。');
  else if (changed) {
    window.drawInvitation(get('poster'), { ...invitation.slot, court: invitation.court, campus: invitation.campus, lastAt: current.lastAt });
    text('invitation-note', '该场次已恢复可约，请到官网确认。');
  }
}

function openInvitation(slot, court, button) {
  if (exporting || !current.lastAt) return;
  const dialog = get('invitation');
  invitation = { slot, court, campus: current.options.campus, trigger: button.dataset.slot };
  const poster = get('poster');
  window.drawInvitation(poster, { ...slot, court, campus: invitation.campus, lastAt: current.lastAt });
  poster.setAttribute('aria-label', `${campusNames[invitation.campus]}${venueNames[slot.venue]} ${court} 号场，${shortDay(slot.date)} ${slot.start}–${slot.end}，合计 ${slot.price} 元，尚未预约`);
  text('invitation-note', '发给球友，一起确认时间。预约请前往北航官网。');
  dialog.classList.remove('unavailable');
  dialog.showModal();
  dialog.scrollTop = 0;
  updateInvitation();
  playMotion(dialog, 'houyu-invite', [
    { opacity: .4, transform: 'translateY(16px) scale(.96) rotate(-1.4deg)' },
    { opacity: 1, transform: 'none' },
  ], 280);
}

async function exportInvitation(action) {
  if (exporting || !get('invitation').open) return;
  render();
  if (!invitationAvailable()) return;
  const card = invitation;
  const canvas = get('poster');
  const pixels = canvas.getContext('2d').getImageData(0, 0, canvas.width, canvas.height).data;
  exporting = true;
  updateInvitation();
  try {
    const exported = await app.exportInvitation(action, pixels);
    if (exported && card === invitation && invitationAvailable()) {
      text('invitation-note', action === 'copy' ? '约球卡已复制，可以粘贴给球友了。' : '约球卡已保存为 PNG 图片。');
      reveal(get('invitation-note'));
    }
  } catch (error) {
    if (card === invitation && invitationAvailable()) text('invitation-note', error.message || '导出图片失败，请重试。');
  } finally {
    exporting = false;
    updateInvitation();
  }
}

function resetFilters() {
  viewedDate = '';
  get('venue-filter').value = '';
  get('period-filter').value = 'all';
  continuous = targetOnly = false;
}

function applyFilters() {
  render();
  if (get('table-wrap').hidden) return reveal(get('empty'));
  if (reducedMotion.matches) return;
  for (const [index, row] of [...get('rows').rows].slice(0, 8).entries()) {
    playMotion(row, 'houyu-filter', [
      { opacity: .5, transform: 'translateY(7px)' },
      { opacity: 1, transform: 'none' },
    ], 185 + index * 21);
  }
}

function filterSchedule(rows, anyResult) {
  const { options, venues, lastAt } = current;
  const hasTarget = get('target-summary').dataset.state === 'active';
  if (!hasTarget) targetOnly = false;
  const hits = hasTarget && anyResult ? Availability.count(rows.filter(row => row.inTarget)) : 0;
  get('target-results').hidden = !hits;
  if (hits) text('target-hits', `${current.running ? '目标内可约' : '上次核验'} ${hits} 场次`);
  const venue = get('venue-filter').value;
  const period = get('period-filter').value;
  const filtered = Boolean(venue || period !== 'all' || continuous || targetOnly);
  visibleRows = Availability.filter(rows, { date: viewedDate, venue, period, continuous, targetOnly });
  get('venue-filter').hidden = venues.length < 2;
  get('slot-tools').hidden = !anyResult && !filtered;
  get('target-only').hidden = !hasTarget;
  get('copy-slots').disabled = !visibleRows.length || !lastAt;
  get('reset-filters').hidden = !filtered && !viewedDate;
  setPressed(get('continuous'), continuous);
  setPressed(get('target-only'), targetOnly);
  const amount = Availability.count(visibleRows);
  const note = continuous ? `可选 ${amount} 个方案 · 同馆同场号，价格为每块场地两小时合计`
    : `筛选出 ${amount} 场次 · 仅筛选当前列表，提醒范围不变`;
  const showNote = Boolean(anyResult && (filtered || viewedDate) && amount);
  text('result-note', showNote ? note : '');
  get('result-note').hidden = !showNote;
  text('col-price', continuous ? '合计' : '价格');
  return filtered;
}

// Copy only the current timetable in a user gesture. No clipboard-read permission
// or generic clipboard bridge is granted to the renderer or booking website.
function copyVisible() {
  if (!current) return;
  render();
  const message = Availability.share(visibleRows, {
    campus: current.options.campus, continuous, lastAt: current.lastAt, now: Date.now(),
  });
  if (!message) return showToast('没有可复制的场次，请重新检查。');
  let copied = false;
  const write = event => {
    event.preventDefault();
    event.clipboardData.setData('text/plain', message);
    copied = true;
  };
  document.addEventListener('copy', write, { once: true });
  try { document.execCommand('copy'); }
  catch { copied = false; }
  finally { document.removeEventListener('copy', write); }
  showToast(copied ? (message.includes('未列出') ? '已复制部分场次，缩小筛选范围可复制更多。' : '已复制场次，可以粘贴给球友了。') : '复制未完成，请重试。');
}

function render() {
  const { auth, options, venues, running, checking, suspended, lastAt, nextAt, rows: sampledRows, delivery } = current;
  clearTimeout(expiryTimer);
  const now = Date.now();
  let nextExpiry = renderTarget(options, venues, now);
  const rows = sampledRows.filter(row => {
    const starts = Date.parse(`${row.date}T${row.start}:00+08:00`);
    if (starts <= now) return false;
    nextExpiry = Math.min(nextExpiry, starts);
    return true;
  });
  if (Number.isFinite(nextExpiry)) expiryTimer = setTimeout(render, Math.min(2147483647, nextExpiry - now + 10));
  const slotCount = rows.reduce((total, row) => total + row.courts.length, 0);
  const signedIn = auth === 'signed-in';
  const errors = venues.filter(venue => venue.error || venue.unreadDates?.length);
  const verifiedVenues = signedIn ? venues.filter(venue => venue.at && !venue.error) : [];
  const anyResult = verifiedVenues.length > 0;
  const accountLabels = { opening: '等待官网登录', expired: '登录已失效', 'signed-in': '已登录', 'signed-out': '尚未登录' };
  text('account-state', accountLabels[auth]);
  get('account-dot').dataset.tone = signedIn ? 'good' : auth === 'expired' ? 'warn' : 'neutral';
  text('account-action', signedIn ? '退出登录' : auth === 'expired' ? '重新登录' : '登录北航');
  get('account-action').disabled = busy || auth === 'opening';

  let status = signedIn ? '已暂停' : '等待登录';
  let tone = 'neutral';
  if (auth === 'expired') { status = '登录已失效'; tone = 'warn'; }
  if (running) {
    status = '监控运行中';
    tone = 'good';
    if (suspended) { status = '设备休眠'; tone = 'neutral'; }
    else if (errors.length) { status = '下轮重试'; tone = 'warn'; }
  }
  text('monitor-state-label', running && checking && !suspended ? '正在查询' : status);
  const availability = anyResult ? `，可约 ${slotCount} 场次` : '';
  text('monitor-context', `${campusNames[options.campus]}，${status}${availability}`);
  get('monitor-state').dataset.tone = tone;
  text('selected-campus', campusNames[options.campus]);
  text('selected-venues', venues.map(venueName).join(' · '));
  renderBookingLinks(venues);
  text('count', anyResult ? number.format(slotCount) : '—');
  const intervalSeconds = Math.round(options.interval * 60);
  const scanClock = intervalSeconds % 60 ? timeWithSeconds : time;
  text('checked', lastAt ? scanClock.format(lastAt) : '—');
  text('next', nextAt ? scanClock.format(nextAt) : checking ? '查询中' : '—');
  text('monitor-action-label', running ? '暂停监控' : '开始监控');
  get('monitor-action').dataset.running = String(running);
  get('monitor-action').disabled = busy || !signedIn;
  get('campus-hint').hidden = !running;
  const theme = options.theme ?? 'system';
  if (document.documentElement.dataset.theme !== theme) document.documentElement.dataset.theme = theme;
  for (const button of document.querySelectorAll('.themes button[data-theme]')) {
    setPressed(button, button.dataset.theme === theme);
    button.disabled = busy;
  }
  get('campus-field').disabled = busy || running;
  get('campus-field').title = running ? '暂停监控后可切换校区' : '';
  for (const input of document.querySelectorAll('input[name="campus"]')) input.checked = input.value === options.campus;
  if (!intervalDirty) {
    const useMinutes = intervalSeconds % 60 === 0;
    get('interval-unit').value = useMinutes ? 'minutes' : 'seconds';
    get('interval').value = String(useMinutes ? intervalSeconds / 60 : intervalSeconds);
  }
  updateIntervalBounds();
  get('interval').disabled = busy;
  get('interval-unit').disabled = busy;
  get('save-interval').disabled = busy || !intervalDirty;
  text('schedule-title-label', !running && anyResult ? '上次核验空场' : '当前空场');

  const dates = [...new Set(verifiedVenues.flatMap(venue => venue.dates))].sort();
  const showDate = value => `${Number(value.slice(5, 7))}月${Number(value.slice(8, 10))}日`;
  const range = dates.length > 1 ? `${showDate(dates[0])}–${showDate(dates.at(-1))}` : dates[0] ? showDate(dates[0]) : '';
  text('scope', range);
  get('read-error').hidden = !errors.length;
  text('read-error', errors.map(venue => `${venueName(venue)} · ${venue.error || venue.unreadDates.map(showDate).join('、') + '的时段表待核验'}`).join('\n'));
  renderDateFilter(rows, dates, now);
  const filtered = filterSchedule(rows, anyResult);
  renderTable(visibleRows, venues, now);
  updateInvitation();
  get('empty').hidden = visibleRows.length > 0;
  get('table-wrap').hidden = visibleRows.length === 0;
  if (!visibleRows.length) {
    let title = '登录北航后可查看场地';
    let note = '';
    if (signedIn) title = '开始监控后查看空场';
    if (checking) title = '正在读取场地…';
    else if (errors.length) { title = '部分场地未能核验'; note = running ? '将在下轮检查时重试。' : ''; }
    else if (anyResult) title = viewedDate ? `${shortDay(viewedDate)}没有可约场次` : running ? '当前没有绿色可约场次' : '上次检查没有绿色可约场次';
    if (anyResult && filtered && !errors.length) {
      title = continuous ? '没有符合条件的两小时连场' : '没有符合筛选条件的场次';
      note = continuous ? '需要同一场号连续可约满两小时，试试其他日期或时段。' : '可以放宽筛选条件，提醒目标会保持不变。';
    }
    const waiting = !signedIn && auth !== 'opening';
    const canStart = signedIn && !running && !anyResult;
    get('empty-action').hidden = !waiting && !canStart;
    get('empty-action').disabled = busy;
    if (waiting) {
      title = auth === 'expired' ? '登录已失效' : '登录后查看场地余量';
      note = '在北航统一身份认证页面登录，候羽只在本次运行中保留会话。';
    } else if (auth === 'opening') {
      title = '请在北航窗口完成登录';
      note = '完成后会自动返回候羽。';
    } else if (canStart && !errors.length) {
      note = '首次检查会列出可约场次，后续发现符合条件的退订时再提醒。';
    }
    text('empty-action', waiting ? get('account-action').textContent : '开始监控');
    text('empty-title', title);
    get('empty-note').hidden = !note;
    text('empty-note', note);
  }

  const legacyService = { pushplus: 'PushPlus', serverchan: 'Server酱' }[current.pushService];
  text('preview-title', `候羽｜${campusNames[options.campus]}疑似退订 2 场次`);
  text('preview-date', shortDay(isoDay.format(now + 86400000)));
  text('preview-venue', venues[0]?.label ?? '羽毛球馆');
  const pushNeedsAttention = delivery.status === 'blocked' || (delivery.persistent && !delivery.configured);
  const pushStatus = legacyService ? '待切换' : pushNeedsAttention ? '需检查配置' : delivery.configured ? '已连接' : '未连接';
  get('push-service').hidden = !legacyService;
  text('push-service', legacyService ? `当前使用 ${legacyService}。飞书测试通过后切换。` : '');
  text('push-status', pushStatus);
  get('push-status').dataset.tone = pushNeedsAttention ? 'warn' : delivery.configured && !legacyService ? 'good' : 'neutral';
  get('storage-note').hidden = !delivery.configured || delivery.persistent;
  get('push-connect').disabled = busy;
  text('push-connect', testingPush ? '正在测试…' : '连接并测试');
  get('feishu-webhook').disabled = busy;
  get('feishu-secret').disabled = busy;
  get('feishu-session-only').disabled = busy;
  const connected = delivery.configured && current.pushService === 'feishu';
  get('push-form').hidden = connected && !replacingConnection;
  get('cancel-replace').hidden = !connected || !replacingConnection;
  get('cancel-replace').disabled = busy;
  get('replace-connection').hidden = !connected || replacingConnection;
  get('replace-connection').disabled = busy;
  get('push-actions').hidden = (!delivery.configured && !delivery.persistent) || (connected && replacingConnection);
  get('push-test').hidden = !delivery.configured;
  get('push-unlock').hidden = delivery.configured || !delivery.persistent;
  get('push-unlock').disabled = busy;
  get('push-test').disabled = busy;
  text('push-test', testingPush ? '正在测试…' : legacyService ? '测试当前渠道' : '发送测试');
  get('remove-connection').disabled = busy;
  get('push-feedback').hidden = !pushError && !delivery.text;
  get('push-feedback').dataset.tone = pushError || ['blocked', 'retry', 'unknown'].includes(delivery.status) ? 'warn' : delivery.status === 'accepted' ? 'good' : 'neutral';
  const deliveryNote = delivery.at ? `${time.format(delivery.at)} · ${delivery.text}` : delivery.text;
  text('push-feedback', pushError || deliveryNote);
}

function receive(state) {
  const initial = !current;
  if (state.options.campus !== current?.options.campus || state.auth !== 'signed-in') resetFilters();
  current = state;
  render();
  if (initial) showServe();
}

function updateIntervalBounds() {
  const seconds = get('interval-unit').value === 'seconds';
  get('interval').max = seconds ? '86400' : '1440';
  get('interval').title = seconds ? '1–86400 秒' : '1–1440 分钟';
}

function changeCampus(campus) {
  return act(async () => {
    await app.saveOptions({ ...current.options, campus });
    if (activePage === 'monitor' && current.options.campus === campus) showServe();
  });
}

if (!app) {
  showToast('桌面服务未启动。请从应用程序重新打开。');
} else {
  setSidebar(false);
  const toggle = get('rail-toggle');
  toggle.addEventListener('click', () => setSidebar(toggle.getAttribute('aria-expanded') !== 'true'));
  document.addEventListener('keydown', event => {
    if (event.key !== 'Escape' || !get('workspace').inert) return;
    setSidebar(false);
    toggle.focus();
  });
  compactLayout.addEventListener('change', () => {
    const active = document.activeElement;
    setSidebar(false);
    if (compactLayout.matches && get('sidebar').contains(active)) toggle.focus();
    else if (!compactLayout.matches && active === toggle) document.querySelector('.nav.current').focus();
  });
  for (const nav of document.querySelectorAll('[data-page]')) nav.addEventListener('click', () => showPage(nav.dataset.page));
  get('account-action').addEventListener('click', () => act(() => current?.auth === 'signed-in' ? app.logOut() : app.login()));
  get('monitor-action').addEventListener('click', () => act(() => current?.running ? app.pause() : app.start()));
  get('empty-action').addEventListener('click', () => {
    if (current) get(current.auth === 'signed-in' ? 'monitor-action' : 'account-action').click();
  });
  for (const button of document.querySelectorAll('.themes button[data-theme]')) {
    button.addEventListener('click', () => act(() => app.saveTheme(button.dataset.theme)));
  }
  get('close-invitation').addEventListener('click', () => get('invitation').close());
  get('invitation').addEventListener('close', () => {
    if (get('invitation').open) return;
    const trigger = [...get('rows').querySelectorAll('.court-number')].find(item => item.dataset.slot === invitation?.trigger);
    invitation = null;
    const canvas = get('poster');
    canvas.getContext('2d').clearRect(0, 0, canvas.width, canvas.height);
    canvas.removeAttribute('aria-label');
    (trigger ?? get('schedule-title-label')).focus({ preventScroll: true });
  });
  get('invite-book').addEventListener('click', () => {
    const venue = invitation.slot.venue;
    get('invitation').close();
    void act(() => app.openVenue(venue));
  });
  get('copy-card').addEventListener('click', () => exportInvitation('copy'));
  get('save-card').addEventListener('click', () => exportInvitation('save'));
  for (const id of ['period-filter', 'venue-filter']) get(id).addEventListener('change', applyFilters);
  get('continuous').addEventListener('click', () => { continuous = !continuous; applyFilters(); });
  get('target-only').addEventListener('click', () => { targetOnly = !targetOnly; applyFilters(); });
  get('reset-filters').addEventListener('click', () => {
    resetFilters();
    applyFilters();
    get('schedule-title-label').focus({ preventScroll: true });
  });
  get('copy-slots').addEventListener('click', copyVisible);
  get('open-target').addEventListener('click', () => showPage('target'));
  get('go-to-hits').addEventListener('click', () => {
    resetFilters();
    targetOnly = true;
    pageScroll.set('monitor', 0);
    showPage('monitor');
    get('target-only').focus({ preventScroll: true });
  });
  get('date-filter').addEventListener('click', event => {
    const button = event.target.closest('button[data-date]');
    if (!button || button.dataset.date === viewedDate) return;
    const direction = button.dataset.date > viewedDate ? 1 : -1;
    viewedDate = button.dataset.date;
    render();
    const content = get('table-wrap').hidden ? get('empty') : get('table-wrap');
    playMotion(content, 'houyu-date', [{ opacity: .84, transform: `translateX(${direction * 5}px)` }, { opacity: 1, transform: 'none' }], 230);
  });
  get('target-form').addEventListener('click', event => {
    const button = event.target.closest('button[type=button]');
    if (!button || busy) return;
    if (button.dataset.day) get('target-date').value = button.dataset.day;
    else if (button.dataset.start) {
      get('target-start').value = button.dataset.start;
      get('target-end').value = button.dataset.end;
    } else weeklyDraft = button.id === 'target-weekly';
    targetDirty = true;
    renderDraft();
    if (button.dataset.start) reveal(document.querySelector('.range-fields'));
    if (button.dataset.day) reveal(get('target-date'));
    if (!button.dataset.start && !button.dataset.day) reveal(get('draft-summary'));
    validateTargetRange();
  });
  get('target-form').addEventListener('input', () => {
    renderDraft();
    targetDirty = true;
    if (!get('target-error').hidden) validateTargetRange();
  });
  get('target-form').addEventListener('focusout', event => {
    if (targetDirty && !busy && event.target.matches('input')) validateTargetRange();
  });
  get('target-form').addEventListener('submit', submitTarget);
  get('clear-target').addEventListener('click', () => act(async () => {
    await app.saveTarget(current.options.campus, null);
    showToast('已恢复此校区的全部退订提醒。');
  }));
  const editInterval = () => {
    intervalDirty = true;
    updateIntervalBounds();
    get('save-interval').disabled = busy;
  };
  get('interval').addEventListener('input', editInterval);
  get('interval-unit').addEventListener('change', editInterval);
  get('interval-form').addEventListener('submit', event => {
    event.preventDefault();
    const input = get('interval');
    if (!current || !input.reportValidity()) return;
    const seconds = get('interval-unit').value === 'seconds';
    const value = input.valueAsNumber;
    const options = { ...current.options, interval: seconds ? value / 60 : value };
    void act(async () => {
      await app.saveOptions(options);
      intervalDirty = false;
      showToast(`检查间隔已设为 ${value} ${seconds ? '秒' : '分钟'}。`);
    });
  });
  for (const input of document.querySelectorAll('input[name="campus"]')) {
    input.addEventListener('change', () => { if (input.checked && current) void changeCampus(input.value); });
  }
  get('push-guide').addEventListener('click', () => act(() => app.pushGuide()));
  get('replace-connection').addEventListener('click', () => {
    replacingConnection = true;
    pushError = '';
    render();
    get('feishu-webhook').focus();
  });
  get('cancel-replace').addEventListener('click', () => {
    clearConnectionInputs();
    replacingConnection = false;
    pushError = '';
    render();
    get('replace-connection').focus();
  });
  get('push-form').addEventListener('input', () => {
    clearTimeout(connectionDraftTimer);
    if (get('feishu-webhook').value || get('feishu-secret').value) {
      connectionDraftTimer = setTimeout(() => {
        clearConnectionInputs();
        showToast('未提交的飞书连接已清除，请重新粘贴。');
      }, 5 * 60 * 1000);
    }
  });
  get('push-form').addEventListener('submit', event => {
    event.preventDefault();
    if (!current || busy) return;
    const connection = { webhook: get('feishu-webhook').value, secret: get('feishu-secret').value, sessionOnly: get('feishu-session-only').checked };
    clearConnectionInputs();
    void runPushTest(async () => { await app.connectPush(connection); replacingConnection = false; });
  });
  get('remove-connection').addEventListener('click', () => runPushAction(async () => { await app.disconnectPush(); clearConnectionInputs(); replacingConnection = false; showToast('通知连接已断开。'); }));
  get('push-unlock').addEventListener('click', () => runPushAction(app.unlockPush));
  get('push-test').addEventListener('click', () => runPushTest(app.testPush));
  app.onState(receive);
  app.onClearDraft(clearConnectionInputs);
  app.state().then(state => { if (!current) receive(state); }).catch(() => showToast('桌面服务无法连接，请重新打开应用。'));
  window.addEventListener('focus', () => { if (current) render(); });
}
