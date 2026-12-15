'use strict';

// Draw directly at export size. Avoid external images, user details and theme-dependent colors.
window.drawInvitation = function drawInvitation(canvas, { campus, date, start, end, venue, court, price, lastAt }) {
  canvas.width = 1080;
  canvas.height = 1200;
  const ctx = canvas.getContext('2d');
  const blue = '#164bde';
  const navy = '#102347';
  const lime = '#dcff66';
  const white = '#ffffff';
  const font = 'system-ui, "PingFang SC", "Microsoft YaHei", "Noto Sans CJK SC", sans-serif';
  const timeZone = 'Asia/Shanghai';
  const weekday = new Intl.DateTimeFormat('zh-CN', { timeZone, weekday: 'short' }).format(new Date(`${date}T12:00:00+08:00`));
  const [, month, day] = date.split('-');
  const checked = new Intl.DateTimeFormat('zh-CN', {
    timeZone, month: 'long', day: 'numeric', hourCycle: 'h23', hour: '2-digit', minute: '2-digit', second: '2-digit',
  }).format(lastAt);
  const place = `${campus === 'shahe' ? '沙河' : '学院路'}校区 · ${{ 38: '主馆', 39: '训练馆', 57: '综合馆' }[venue]}`;

  function gradient(paint, colors) {
    colors.forEach((color, i) => paint.addColorStop(i / (colors.length - 1), color));
    return paint;
  }
  function shape(data, fill, stroke, width = 1) {
    const path = new Path2D(data);
    if (fill) {
      ctx.fillStyle = fill;
      ctx.fill(path);
    }
    if (stroke) {
      ctx.strokeStyle = stroke;
      ctx.lineWidth = width;
      ctx.stroke(path);
    }
  }
  function text(value, x, y, size, weight, color, maxWidth, align = 'left') {
    ctx.fillStyle = color;
    ctx.font = `${weight} ${size}px ${font}`;
    ctx.textAlign = align;
    ctx.fillText(value, x, y, maxWidth);
  }

  // Court lines and the raised net, seen from above.
  ctx.fillStyle = gradient(ctx.createLinearGradient(-40, 10, 535, 1050), ['#153bc5', '#2665f6', '#0c37b7']);
  ctx.fillRect(0, 0, 1080, 1200);
  ctx.save();
  ctx.translate(852, 228);
  ctx.rotate(0.43);
  ctx.transform(1, 0, -.28, 1, 0, 0);
  ctx.globalAlpha = .27;
  shape('M-251 -670H251V670H-251Z', '#ffffff30', white, 5);
  shape('M-213 -670V670M213 -670V670M-251 -165H251M-251 165H251M0 -670V-165M0 165V670M-251 0H251', null, white, 4);
  ctx.transform(1, 0, .45, 1, 0, 0);
  let mesh = '';
  for (let x = -251; x <= 251; x += 15) mesh += `M${x} -65v65`;
  for (let y = -65; y < 0; y += 13) mesh += `M-251 ${y}h502`;
  shape(mesh, null, white, 2);
  shape('M-251 0V-65H251V0', null, white, 6);
  ctx.restore();

  // An arcing ribbon follows the shuttle.
  const flight = gradient(ctx.createLinearGradient(435, 400, 1070, 120), ['#deff7100', '#deff71', '#c2faff']);
  shape('M451 469C729 553 1143 145 1017 -66C1199 156 746 615 451 469', flight);
  ctx.setLineDash([10, 14]);
  shape('M477 498C798 617 1200 100 1046 -69', null, '#d5ecff96', 3);
  ctx.setLineDash([]);

  // Feather skirt. The near plumes overlap the back ones, each with a shaded vane and a white shaft.
  ctx.save();
  ctx.translate(664, 387);
  ctx.rotate(.77);
  shape('M-48 -33L-130 -294Q0 -333 130 -294L48 -33A53 53 0 1 1 -48 -33Z', '#06237959');
  ctx.translate(-20, -9);
  shape('M-42 -38L-119 -266Q0 -312 119 -266L42 -38Z',
    gradient(ctx.createLinearGradient(-112, 0, 112, 0), ['#547cc9', '#aecaf7', '#5f83cf']));
  const feather = 'M-3 -28L-8 -107Q-38 -143 -32 -297L-13 -322Q-5 -331 9 -326L33 -309Q36 -176 8 -103L3 -28Z';
  const quill = gradient(ctx.createLinearGradient(-34, 0, 33, 0), ['#a2c4fc', '#dfecff', '#eaf3ff', white, '#b2cfff']);
  for (const i of [-3, 3, -2, 2, -1, 1, 0]) {
    ctx.save();
    ctx.translate(13 * i, -8);
    ctx.rotate(i * .085);
    shape(feather, quill, '#8baded', 2);
    shape('M-1 -305Q-2 -206 -4 -36H4L1 -287Z', white);
    for (let y = -263; y < -152; y += 14) {
      shape(`M-2 ${y}l-21 -28M1 ${y}l23 -28`, null, '#6b95de24', 1.4);
    }
    ctx.restore();
  }
  ctx.lineCap = 'round';
  shape('M-68 -115Q0 -88 68 -115M-59 -83Q0 -58 59 -83', null, '#edfbff', 8);
  const cork = gradient(ctx.createRadialGradient(-26, -9, 1, -14, -11, 75), [white, '#f6faff', '#bdd6ff']);
  shape('M-56 -46Q0 -24 56 -46V6A56 56 0 1 1 -56 6Z', cork);
  shape('M-57 -50Q0 -28 57 -50V-18Q0 4 -57 -18Z', '#112e76');
  shape('M-57 -43Q0 -21 57 -43V-25Q0 -3 -57 -25Z', lime);
  ctx.restore();

  // Brand and slanted lettering.
  ctx.save();
  ctx.translate(107, 73);
  ctx.rotate(.3);
  shape('M-23 -21L-14 -26L-8 -7H-5L-8 -28H8L5 -7H8L14 -26L23 -21L10 11H-10Z', white);
  shape('M-9 15H9V18A9 8 0 0 1 -9 18Z', lime);
  ctx.restore();
  text('候羽', 146, 89, 44, 750, white, 100);
  ctx.save();
  ctx.translate(252, 88);
  ctx.transform(1, 0, -.22, 1, 0, 0);
  ctx.letterSpacing = '3px';
  text('HOUYU', 0, 0, 31, 850, white, 150);
  ctx.restore();
  ctx.save();
  ctx.translate(73, 290);
  ctx.transform(1, -.055, -.16, 1, 0, 0);
  ctx.lineJoin = 'round';
  ctx.letterSpacing = '-2px';
  for (const [value, x, y, color] of [['一起', 1, 0, white], ['打球', 0, 178, white], ['？', 360, 178, lime]]) {
    ctx.font = `900 176px ${font}`;
    ctx.fillStyle = '#032fa56b';
    ctx.fillText(value, x + 3, y + 11);
    ctx.lineWidth = 5;
    ctx.strokeStyle = color;
    ctx.strokeText(value, x, y);
    ctx.fillStyle = color;
    ctx.fillText(value, x, y);
  }
  shape('M386 -91L439 -107L441 -90L386 -81Z M383 -116L410 -141L419 -130L389 -110Z M388 -66L425 -60L421 -46L385 -58Z', lime);
  ctx.restore();

  // Ticket body, with two die cuts at the perforation.
  const paper = new Path2D('M78 523H1002Q1042 523 1042 563V907A25 25 0 0 0 1042 957V1118Q1042 1158 1002 1158H78Q38 1158 38 1118V957A25 25 0 0 0 38 907V563Q38 523 78 523Z');
  ctx.fillStyle = white;
  ctx.fill(paper);
  ctx.lineCap = 'round';
  ctx.lineJoin = 'round';
  shape('M104 595H147Q153 595 153 601V639Q153 645 147 645H104Q98 645 98 639V601Q98 595 104 595ZM99 610H152M111 588V601M140 588V601', null, blue, 5);
  text(`${Number(month)}月${Number(day)}日  ${weekday}`, 181, 642, 56, 710, blue, 478);
  text(`${start}–${end}`, 91, 766, 106, 830, navy, 594);
  shape('M724 594V765', null, '#dce4f6', 3);
  text(String(court), 880, 702, 151, 870, blue, 223, 'center');
  text('号场', 880, 767, 47, 690, navy, 185, 'center');
  shape('M126 880C111 863 100 849 100 835A26 26 0 1 1 152 835C152 849 141 863 126 880ZM136 835A10 10 0 1 1 116 835A10 10 0 1 1 136 835Z', null, blue, 5);
  text(place, 181, 863, 51, 690, navy, 473);
  text(price ? `整场合计 ¥${price}` : '整场免费', 982, 863, 44, 650, blue, 312, 'right');
  ctx.setLineDash([12, 15]);
  shape('M93 932H987', null, '#bbcbe6', 4);
  ctx.setLineDash([]);
  const status = '尚未预约 · 以北航官网为准';
  ctx.font = `720 54px ${font}`;
  const left = 540 - ctx.measureText(status).width / 2;
  const width = ctx.measureText('尚未预约').width + 18;
  shape(`M${left - 5} 1004l${width} -4l-7 39l-${width} 4Z`, lime);
  text(status, 540, 1031, 54, 720, navy, 875, 'center');
  text(`${checked} 核验（北京时间）`, 540, 1104, 39, 520, '#4c5e7a', 894, 'center');
};
