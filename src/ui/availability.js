'use strict';

// Works with CourtMonitor.state().rows. Dates and times already refer to Beijing.
(() => {
  const courtOrder = new Intl.Collator('en', { numeric: true });
  const minutes = clock => Number(clock.slice(0, 2)) * 60 + Number(clock.slice(3));
  const periodOf = start => start < '12:00' ? 'morning' : start < '18:00' ? 'afternoon' : 'evening';
  const cents = row => Math.round(row.price * 100);
  const campuses = { xueyuanlu: '学院路校区', shahe: '沙河校区' };
  const venues = { 38: '主馆', 39: '训练馆', 57: '综合馆' };
  const weekday = new Intl.DateTimeFormat('zh-CN', { timeZone: 'Asia/Shanghai', weekday: 'short' });
  const checkedTime = new Intl.DateTimeFormat('zh-CN', {
    timeZone: 'Asia/Shanghai', month: 'long', day: 'numeric',
    hour: '2-digit', minute: '2-digit', second: '2-digit', hourCycle: 'h23',
  });

  function continuousRows(rows) {
    const tracks = new Map();
    for (const row of rows) {
      for (const court of row.courts) {
        const key = `${row.date}/${row.venue}/${court}`;
        if (!tracks.has(key)) tracks.set(key, { court, slots: new Map() });
        tracks.get(key).slots.set(row.start, row);
      }
    }

    const groups = new Map();
    for (const { court, slots } of tracks.values()) {
      // One sliding window per court. The venue permits up to two hours:
      // only exact two-hour runs of whole, adjacent slots qualify.
      const track = [...slots.values()].sort((a, b) => a.start.localeCompare(b.start));
      let first = 0;
      let total = 0;
      let outside = 0;
      for (let i = 0; i < track.length; i++) {
        const slot = track[i];
        if (i && track[i - 1].end !== slot.start) {
          first = i;
          total = outside = 0;
        }
        total += cents(slot);
        if (!slot.inTarget) outside++;
        const { date, end, venue } = slot;
        while (first <= i) {
          const initial = track[first];
          const duration = minutes(end) - minutes(initial.start);
          if (duration < 120) break;
          if (duration === 120) {
            const start = initial.start;
            const inTarget = outside === 0;
            const key = `${date}/${start}/${end}/${venue}/${total}/${inTarget}`;
            if (!groups.has(key)) {
              groups.set(key, { date, start, end, venue, courts: [], price: total / 100, inTarget, minutes: duration });
            }
            groups.get(key).courts.push(court);
          }
          total -= cents(initial);
          if (!initial.inTarget) outside--;
          first++;
        }
      }
    }
    return [...groups].sort(([a], [b]) => courtOrder.compare(a, b)).map(([, row]) => {
      row.courts.sort(courtOrder.compare);
      return row;
    });
  }

  function filter(rows, { date, venue, period, targetOnly, continuous } = {}) {
    const matches = rows.filter(row =>
      (!date || row.date === date) && (!venue || row.venue === venue) && (!targetOnly || row.inTarget));
    const choices = continuous ? continuousRows(matches) : matches;
    // A late-afternoon start may legitimately finish in the evening.
    if (!period || period === 'all') return choices;
    return choices.filter(row => periodOf(row.start) === period);
  }

  function count(rows) {
    return rows.reduce((sum, row) => sum + row.courts.length, 0);
  }

  function share(rows, { campus, continuous, lastAt, now = lastAt }) {
    if (!Object.hasOwn(campuses, campus) || !Number.isFinite(lastAt) || !Number.isFinite(now) ||
        !Number.isFinite(new Date(lastAt).getTime())) return '';
    const upcoming = rows.filter(row => Date.parse(`${row.date}T${row.start}:00+08:00`) > Math.max(lastAt, now));
    if (!upcoming.length) return '';
    let message = `北航羽毛球｜${campuses[campus]} · ${continuous ? '连打 2 小时' : '空场'}`;
    let shown = 0;
    for (const row of upcoming) {
      const { date, start, end, venue, courts, price } = row;
      let line = '';
      if (date !== upcoming[shown - 1]?.date) {
        const [, month, day] = date.split('-');
        const week = weekday.format(new Date(`${date}T12:00:00+08:00`));
        line += `\n${Number(month)}月${Number(day)}日 ${week}`;
      }
      const cost = price ? `${continuous ? '合计 ' : ''}¥${price}/场` : '免费';
      line += `\n${start}–${end} ${venues[venue]} ${courts.join('、')}号 · ${cost}`;
      // Keep each price group intact, including the full list of court IDs.
      if (shown >= 10 || (shown && message.length + line.length > 640)) break;
      message += line;
      shown++;
    }
    if (shown < upcoming.length) {
      const rest = upcoming.slice(shown);
      message += `\n另有 ${rest.length} 组（${count(rest)} ${continuous ? '个连打方案' : '场次'}）未列出。`;
    }
    return `${message}\n${checkedTime.format(lastAt)} 核验（北京时间）\n余量随时变化，请在北航官网确认并预约。`;
  }

  const api = Object.freeze({ filter, count, share });
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
  else window.Availability = api;
})();
