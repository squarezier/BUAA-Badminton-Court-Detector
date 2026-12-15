'use strict';

// Draw directly at export size. Avoid external images, user details and theme-dependent colors.
window.drawInvitation = function drawInvitation(canvas, { campus, date, start, end, venue, court, price, lastAt }) {
  canvas.width = 1080;
  canvas.height = 1200;
  const ctx = canvas.getContext('2d', { willReadFrequently: true });
  const pine = '#405e5b';
  const ink = '#263f3e';
  const clay = '#935642';
  const apricot = '#f5c7aa';
  const ivory = '#fffaf0';
  const song = '"Songti SC", STSong, SimSun, "Noto Serif CJK SC", serif';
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
  function circle(x, y, radius, fill) {
    ctx.beginPath();
    ctx.arc(x, y, radius, 0, 2 * Math.PI);
    ctx.fillStyle = fill;
    ctx.fill();
  }

  ctx.fillStyle = ivory;
  ctx.fillRect(0, 0, 1080, 1200);

  // Build the landscape from distant, misty ridges to the deep green foreground.
  ctx.save();
  ctx.beginPath();
  ctx.rect(0, 0, 1080, 544);
  ctx.clip();
  ctx.fillStyle = gradient(ctx.createLinearGradient(0, 0, 0, 414), ['#64807a', '#94a498', '#e7cdb5']);
  ctx.fillRect(0, 0, 1080, 544);
  circle(685, 170, 425, gradient(ctx.createRadialGradient(685, 170, 80, 685, 170, 423),
    ['#ffdbb498', '#fddbb540', '#ffdfc100']));
  circle(685, 170, 106, gradient(ctx.createLinearGradient(0, 60, 0, 268), ['#ffe4c0', '#f5bc9f']));

  ctx.beginPath();
  ctx.arc(685, 170, 118, 0, Math.PI * 2);
  ctx.strokeStyle = '#ffe6c566';
  ctx.lineWidth = 1.4;
  ctx.stroke();
  shape('M565 203Q627 196 759 197Q642 204 565 203M619 216Q677 211 782 212Q699 217 619 216', '#fff5dc40');

  // Use a repeatable ridge outline with detail at several scales.
  function ridge(heights, top, bottom, scale) {
    const paint = gradient(ctx.createLinearGradient(0, Math.min(...heights), 0, Math.max(...heights) + 80), [top, bottom]);
    ctx.beginPath();
    ctx.moveTo(0, 550);
    for (let x = 0; x <= 1080; x += 2) {
      const position = x / 1080 * (heights.length - 1);
      const i = Math.min(Math.floor(position), heights.length - 2);
      const k = position - i;
      const t = x + heights[0];
      const texture = Math.sin(t / 25) * 7 + Math.sin(t / 9) * 3.7 + Math.sin(t / 3.7) * 2 + Math.sin(t * 1.1);
      ctx.lineTo(x, heights[i] + (heights[i + 1] - heights[i]) * k + texture * scale);
    }
    ctx.lineTo(1080, 550);
    ctx.fillStyle = paint;
    ctx.fill();
  }
  ridge([201, 243, 173, 220, 203, 235, 280, 250, 267, 219, 193, 213, 159], '#948c81', '#edd4bc', 1.1);
  ridge([179, 199, 236, 244, 270, 289, 253, 313, 330, 300, 269, 246, 225], '#7f9292', '#d8d8c6', 1.25);
  shape('M271 252Q415 284 677 278Q534 296 271 252M675 314Q898 285 1003 291Q822 295 675 314', '#fff6df47');
  ridge([200, 191, 211, 261, 277, 304, 352, 332, 297, 286, 275, 312, 271], '#69847f', '#b8c3af', .83);
  ridge([186, 201, 263, 311, 350, 392, 417, 394, 371, 335, 294, 287, 229], '#537372', '#a7b3a5', .68);
  shape('M441 397Q582 363 826 369Q643 378 441 397M335 389Q521 368 605 362Q552 376 335 389', '#f7ead459');
  ridge([220, 265, 320, 359, 397, 439, 486, 473, 419, 411, 384, 332, 341], '#395854', '#81958b', .68);
  ridge([378, 398, 431, 425, 478, 488, 536, 519, 508, 466, 442, 398, 388], '#344f50', '#486763', .45);
  // A row of small pines breaks the silhouette of the nearest slope.
  for (const [x, y, height] of [[906, 468, 28], [925, 459, 27], [953, 444, 48], [979, 427, 24],
    [1001, 415, 33], [1020, 415, 43], [1049, 409, 66], [1074, 413, 46]]) {
    ctx.save();
    ctx.translate(x, y);
    ctx.scale(height / 60, height / 60);
    ctx.rotate(.05 * Math.sin(x));
    shape('M0 -60L6 -41L3 -43L10 -32L6 -34L13 -20L7 -22L17 -6L2 -10L2 0H-2V-10L-16 -6L-9 -22L-14 -20L-7 -34L-11 -32L-4 -43L-7 -41Z', '#375454');
    ctx.restore();
  }
  ctx.fillStyle = gradient(ctx.createLinearGradient(25, 0, 660, 0), ['#2b4949ef', '#3a5957cf', '#39585300']);
  ctx.fillRect(0, 0, 1080, 544);
  // Three swallows in the fading light.
  for (const [x, y, s] of [[457, 157, .76], [521, 135, 1], [492, 190, .56]]) {
    ctx.save();
    ctx.translate(x, y);
    ctx.scale(s, s);
    shape('M-32 -9Q-6 -9 0 2Q6 -11 31 -18Q8 -4 2 11Q-8 -3 -32 -9', '#3d5753');
    ctx.restore();
  }

  const flight = gradient(ctx.createLinearGradient(475, 500, 1080, 180), ['#fff6da00', '#ffddbe', '#fff6d928']);
  shape('M427 483Q897 585 1134 92Q885 611 427 483', flight);
  shape('M499 514Q904 577 1103 193', null, '#ffe7d499', 2);
  shape('M657 480Q931 475 1088 87', null, '#fff9e68a', 1.6);
  circle(939, 403, 5, ivory);

  // Overlap the plumes, each with a shaded vane and an ivory shaft.
  ctx.save();
  ctx.translate(697, 413);
  ctx.rotate(.94);
  shape('M-48 -33L-130 -294Q0 -333 130 -294L48 -33A53 53 0 1 1 -48 -33Z', '#203c3b46');
  ctx.translate(-20, -9);
  shape('M-42 -38L-119 -266Q0 -312 119 -266L42 -38Z',
    gradient(ctx.createLinearGradient(-112, 0, 112, 0), ['#6c827d', '#b6c3b6', '#627b79']));
  const feather = 'M-3 -28L-8 -107Q-38 -143 -32 -297L-13 -322Q-5 -331 9 -326L33 -309Q36 -176 8 -103L3 -28Z';
  const quill = gradient(ctx.createLinearGradient(-34, 0, 33, 0), ['#b9b8aa', '#ede9d7', '#fff6e4', ivory, '#dccfbb']);
  for (const i of [-3, 3, -2, 2, -1, 1, 0]) {
    ctx.save();
    ctx.translate(13 * i, -8);
    ctx.rotate(i * .085);
    shape(feather, quill, '#b6b7a6', 2);
    shape('M-1 -305Q-2 -206 -4 -36H4L1 -287Z', ivory);
    for (let y = -263; y < -152; y += 14) {
      shape(`M-2 ${y}l-21 -28M1 ${y}l23 -28`, null, '#847c6732', 1.4);
    }
    ctx.restore();
  }
  ctx.lineCap = 'round';
  shape('M-68 -115Q0 -88 68 -115M-59 -83Q0 -58 59 -83', null, '#fff6db', 8);
  const cork = gradient(ctx.createRadialGradient(-26, -9, 1, -14, -11, 75), [ivory, '#fff8e6', '#bec2b0']);
  shape('M-56 -46Q0 -24 56 -46V6A56 56 0 1 1 -56 6Z', cork);
  shape('M-57 -50Q0 -28 57 -50V-18Q0 4 -57 -18Z', '#394c4b');
  shape('M-57 -43Q0 -21 57 -43V-25Q0 -3 -57 -25Z', apricot);
  ctx.restore();

  // Small square seal and a two-line Song-style headline.
  ctx.save();
  ctx.translate(104, 77);
  ctx.beginPath();
  ctx.roundRect(-36, -36, 72, 72, 10);
  ctx.fillStyle = '#bd775e';
  ctx.fill();
  ctx.rotate(.25);
  shape('M-23 -21L-14 -26L-8 -7H-5L-8 -28H8L5 -7H8L14 -26L23 -21L10 11H-10Z', ivory);
  shape('M-9 15H9V18A9 8 0 0 1 -9 18Z', ivory);
  ctx.restore();
  text('候羽', 163, 94, 47, 620, ivory, 108);
  ctx.letterSpacing = '5px';
  text('HOUYU', 282, 90, 30, 550, ivory, 168);
  ctx.font = `700 163px ${song}`;
  ctx.fillStyle = ivory;
  ctx.fillText('一起', 62, 282);
  ctx.fillText('打球', 61, 460);
  ctx.fillStyle = '#ffcfaa';
  ctx.fillText('？', 405, 458);
  ctx.restore();

  // Printed ticket. A muted wash and a perforation separate the booking reminder.
  ctx.lineJoin = 'round';
  ctx.lineCap = 'round';
  ctx.fillStyle = '#f1ede2';
  ctx.fillRect(0, 950, 1080, 250);
  ctx.setLineDash([10, 14]);
  shape('M40 950H1040', null, '#b7a897', 2.5);
  ctx.setLineDash([]);
  circle(0, 950, 20, pine);
  circle(1080, 950, 20, pine);

  shape('M85 615H128Q134 615 134 621V659Q134 665 128 665H85Q79 665 79 659V621Q79 615 85 615ZM80 630H133M92 608V621M121 608V621', null, pine, 4.5);
  text(`${Number(month)}月${Number(day)}日  ${weekday}`, 162, 662, 55, 620, pine, 485);
  text(`${start}–${end}`, 71, 785, 106, 700, ink, 605);
  shape('M727 610V781', null, '#d7cdbc', 2.5);
  text(String(court), 878, 716, 145, 650, clay, 228, 'center');
  text('号场', 878, 789, 46, 630, ink, 170, 'center');
  shape('M106 897C91 880 80 866 80 852A26 26 0 1 1 132 852C132 866 121 880 106 897ZM116 852A10 10 0 1 1 96 852A10 10 0 1 1 116 852Z', null, pine, 4.5);
  text(place, 162, 884, 52, 620, ink, 482);
  text(price ? `整场合计 ¥${price}` : '整场免费', 1001, 884, 45, 600, pine, 332, 'right');

  text('尚未预约 · 以北航官网为准', 540, 1052, 53, 680, clay, 875, 'center');
  text(`${checked} 核验（北京时间）`, 540, 1133, 39, 500, '#526466', 894, 'center');

  // Very fine, seeded paper grain. Keep alpha intact for the opaque PNG exporter.
  const paper = ctx.getImageData(0, 0, 1080, 1200);
  const pixels = paper.data;
  let seed = 2137;
  for (let i = 0; i < pixels.length; i += 4) {
    seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0;
    const grain = (seed >>> 24) - 128;
    const tone = grain * (i < 544 * 1080 * 4 ? .071 : .027);
    pixels[i] += tone;
    pixels[i + 1] += tone;
    pixels[i + 2] += tone;
  }
  ctx.putImageData(paper, 0, 0);
};
