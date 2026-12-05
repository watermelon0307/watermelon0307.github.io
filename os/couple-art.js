/* 情侶空間（os/Couple.html）的貼紙與小圖示：全部是手畫的 SVG（64×64），沒有外部圖檔。
 * CoupleArt.sticker(id) → 一張貼紙（外面一圈白邊由 couple.css 的 .ol 畫）；CoupleArt.mood(id) → 回憶的心情小圖；CoupleArt.room(theme) → 房間底圖。
 * 貼紙的 id、名字、稀有度在後端（index.app.js 的 ywCplStickers），這裡只管長相；後端多了這裡沒有的 id 時畫一顆愛心。 */
(function () {
  'use strict';
  var INK = '#6B4A3F';
  function p(d, f, x) { return '<path d="' + d + '"' + (f ? ' fill="' + f + '"' : '') + (x || '') + '/>'; }
  function c(cx, cy, r, f, x) { return '<circle cx="' + cx + '" cy="' + cy + '" r="' + r + '"' + (f ? ' fill="' + f + '"' : '') + (x || '') + '/>'; }
  var NS = ' stroke="none"';
  // 星星（五角，圓角）
  function star(cx, cy, r, f) {
    var d = '';
    for (var i = 0; i < 10; i++) {
      var a = -Math.PI / 2 + i * Math.PI / 5, rr = i % 2 ? r * 0.48 : r;
      d += (i ? 'L' : 'M') + (cx + Math.cos(a) * rr).toFixed(1) + ' ' + (cy + Math.sin(a) * rr).toFixed(1);
    }
    return p(d + 'z', f);
  }
  // 愛心：中心 (cx, cy)、寬約 2s
  function heart(cx, cy, s, f, x) {
    var k = s / 10;
    function q(dx, dy) { return (cx + dx * k).toFixed(1) + ' ' + (cy + dy * k).toFixed(1); }
    return p('M' + q(0, 9) + 'C' + q(-7, 4) + ' ' + q(-10, 0) + ' ' + q(-10, -3.5) + 'C' + q(-10, -7.5) + ' ' + q(-6.5, -9.5) + ' ' + q(-3.8, -8.6) + 'C' + q(-2, -8) + ' ' + q(-0.7, -6.6) + ' ' + q(0, -5.2) +
      'C' + q(0.7, -6.6) + ' ' + q(2, -8) + ' ' + q(3.8, -8.6) + 'C' + q(6.5, -9.5) + ' ' + q(10, -7.5) + ' ' + q(10, -3.5) + 'C' + q(10, 0) + ' ' + q(7, 4) + ' ' + q(0, 9) + 'z', f, x);
  }
  function ring(n, cx, cy, rx, ry, f, rot) {   // 一圈花瓣
    var s = '';
    for (var i = 0; i < n; i++) {
      var a = (i / n) * 360 + (rot || 0), rad = a * Math.PI / 180, r0 = ry * 0.9;
      s += '<ellipse cx="' + (cx + Math.cos(rad) * r0).toFixed(1) + '" cy="' + (cy + Math.sin(rad) * r0).toFixed(1) + '" rx="' + ry + '" ry="' + rx + '" transform="rotate(' + a.toFixed(0) + ' ' + (cx + Math.cos(rad) * r0).toFixed(1) + ' ' + (cy + Math.sin(rad) * r0).toFixed(1) + ')" fill="' + f + '"/>';
    }
    return s;
  }
  function eyes(x1, x2, y) { return c(x1, y, 1.6, INK, NS) + c(x2, y, 1.6, INK, NS); }
  function blush(x1, x2, y) { return c(x1, y, 2.2, '#F6B8C8', NS) + c(x2, y, 2.2, '#F6B8C8', NS); }

  var ART = {
    mug: p('M15 22h28v21a9 9 0 0 1-9 9H24a9 9 0 0 1-9-9z', '#F6B8C8') + p('M43 27h3.5a6 6 0 0 1 0 12H43') + heart(29, 36, 5, '#FFFFFF', NS) +
      p('M22 9.5c-2 3 2 4 0 7.5M29 7.5c-2 3 2 4 0 7.5M36 9.5c-2 3 2 4 0 7.5', null, ' stroke-width="1.8"'),
    polaroid: '<g transform="rotate(-7 32 32)">' + p('M14 9h36v46H14z', '#FFFDF8') + p('M18 13h28v27H18z', '#BFD9EE') + p('M18 34l8-7 6 5 5-4 9 8v4H18z', '#A8C69F', ' stroke-width="1.6"') +
      c(39, 20, 3.2, '#F9D77E', ' stroke-width="1.4"') + heart(32, 47.5, 3.4, '#F4A7B9', NS) + '</g>',
    plant: p('M32 33c0-9-3-15-10-18 0 9 4 14 10 18z', '#A8C69F') + p('M32 33c0-10 3-16 11-19 0 10-5 15-11 19z', '#8DB88A') + p('M32 33V21') +
      p('M20 37h24l-3 17H23z', '#E59A73') + p('M18 32h28v6H18z', '#F0B08E'),
    lamp: p('M32 28v18') + p('M21 51a11 4.5 0 0 1 22 0z', '#E7C9A9') + p('M22 11h20l7 17H15z', '#F9D77E') + p('M38 28v6') + c(38, 36, 1.8, '#F4A7B9') +
      p('M10 33l-3.5 2M54 33l3.5 2M12 24l-4-.5M52 24l4-.5', null, ' stroke="#E3B65A"'),
    vinyl: c(32, 32, 21, '#3E3236') + c(32, 32, 15, null, ' stroke="#7A666C" stroke-width="1"') + c(32, 32, 10.5, null, ' stroke="#7A666C" stroke-width="1"') + c(32, 32, 6.5, '#F4A7B9') +
      c(32, 32, 1.6, '#3E3236', NS) + p('M20 21.5a15 15 0 0 1 8.5-5', null, ' stroke="#FFFFFF" stroke-opacity=".55"'),
    blanket: p('M11 22h42v24a5 5 0 0 1-5 5H16a5 5 0 0 1-5-5z', '#F08A7E') + p('M11 31h42M11 41h42M21 22v29M33 22v29M45 22v29', null, ' stroke="#FCE3D9" stroke-width="2.6"') +
      p('M11 22h42v24a5 5 0 0 1-5 5H16a5 5 0 0 1-5-5z') + p('M11 22c0-3.5 2.5-6 6-6h30c3.5 0 6 2.5 6 6z', '#F6A99C'),
    kitty: p('M44 47c7 0 9-7 4.5-10', null, ' stroke-width="2.4"') + p('M19 53c-2-11 2-21 13-21s15 10 13 21z', '#FFF4E8') +
      p('M17 27l2-13 8 6.5h10l8-6.5 2 13c0 7.5-6.5 12.5-15 12.5S17 34.5 17 27z', '#FFF4E8') + eyes(26, 38, 27.5) + p('M30.5 31.5 32 33l1.5-1.5') + blush(22.5, 41.5, 31.5),
    cake: p('M14 34h36v14a4 4 0 0 1-4 4H18a4 4 0 0 1-4-4z', '#FFF4E0') + p('M14 42.5h36', null, ' stroke="#F4A7B9" stroke-width="3"') + p('M14 34h36v14a4 4 0 0 1-4 4H18a4 4 0 0 1-4-4z') +
      p('M14 35c0-7 8-10.5 18-10.5S50 28 50 35c-3 2.5-6 0-9 2s-6-1-9 1-6-1-9 1-6-1.5-9-4z', '#FDE3EA') + p('M32 25c-4.5-1-6.5-5.5-4.5-9.5 2 1 3 1 4.5 0 1.5 1 2.5 1 4.5 0 2 4 0 8.5-4.5 9.5z', '#F07A86') +
      p('M29 15.5l3-3 3 3', null, ' stroke="#6E9C66"'),
    macaron: p('M13 29a19 11 0 0 1 38 0z', '#F6B8C8') + p('M13 31h38v5H13z', '#FFF4E0', ' stroke-width="1.8"') + p('M13 38h38a19 11 0 0 1-38 0z', '#F6B8C8') +
      p('M21 22.5a12 6 0 0 1 9-3.5', null, ' stroke="#FFFFFF" stroke-opacity=".7"'),
    icecream: p('M21.5 33h21L32 59z', '#E8B87A') + p('M25 38.5l11 8M28.5 47l5 3.5M39 38.5l-11 8', null, ' stroke-width="1.4"') +
      c(26.5, 27, 8, '#F6B8C8') + c(37.5, 27, 8, '#FFF4E0') + c(32, 18, 7.5, '#9ED3C0') + c(34, 9, 2.8, '#E95E6E'),
    cocoa: p('M16 28h30v16a9 9 0 0 1-9 9H25a9 9 0 0 1-9-9z', '#C49A7A') + p('M46 32h3.5a5.5 5.5 0 0 1 0 11H46') +
      p('M15 28.5c0-5.5 4.5-8.5 9-7.5 2.5-4.5 10-4.5 12.5 0 5.5-1 11 2 11 7.5z', '#FFFDF8') + '<rect x="25" y="16" width="7" height="7" rx="2" fill="#F6B8C8" transform="rotate(-14 28.5 19.5)"/>' +
      '<rect x="34" y="17.5" width="6" height="6" rx="2" fill="#FFF4E0" transform="rotate(12 37 20.5)"/>' + heart(31, 40, 4, '#FFFFFF', NS),
    donut: c(32, 34, 19, '#E8B87A') + p('M14.5 32c2-10.5 10-16 17.5-16s15.5 5.5 17.5 16c-3 4.5-5.5 0-8.5 3.5s-5.5-1.5-9 2-5.5-2-9 1.5-6-3.5-8.5-7z', '#F6B8C8') +
      c(32, 32, 5.5, '#FFFDF8') + p('M22 25l2-1.5M38 22.5l1.5 1.8M42 30l2 .5M25 34l-.5 2M29 21.5l2 .5', null, ' stroke="#8EC5E6" stroke-width="2.2"') +
      p('M34.5 24.5l-1.5 1.5M20 30.5l1.5 1M40 35.5l1.5-1', null, ' stroke="#F9D77E" stroke-width="2.2"'),
    moon: p('M41 9a23 23 0 1 0 14.5 35.5A19 19 0 0 1 41 9z', '#F9D77E') + p('M22.5 33.5c1.5 1.6 4 1.6 5.5 0') + c(21, 40, 2.4, '#F6B8C8', NS) +
      star(51, 15, 4, '#FFF4E0'),
    stars: p('M5 15c16 13 38 13 54 0', null, ' stroke-width="1.6"') + p('M16 21.5v4M32 25v5M48 21.5v4', null, ' stroke-width="1.4"') +
      star(16, 32, 7.5, '#F9D77E') + star(32, 37, 8.5, '#FBE7A6') + star(48, 32, 7.5, '#F9D77E'),
    comet: p('M30 30L9 51M35 35L19 55M25 25L7 41', null, ' stroke="#C3B1E1" stroke-width="3.2"') + star(40, 23, 12, '#F9D77E') + c(37.5, 21.5, 1.3, INK, NS) + c(43.5, 21.5, 1.3, INK, NS),
    cloud: p('M17 45a9.5 9.5 0 0 1 1.5-19 12.5 12.5 0 0 1 24-3.5 10 10 0 0 1 5 22.5z', '#FFFDF8') + eyes(26, 36, 35) + p('M29.5 38.5c1 1 2.5 1 3.5 0') + blush(22.5, 39.5, 38.5),
    planet: '<ellipse cx="32" cy="34" rx="26" ry="7.5" transform="rotate(-16 32 34)" fill="none" stroke="#E3C77E" stroke-width="5"/>' + c(32, 32, 14.5, '#C3B1E1') +
      p('M18.5 36.5a26 7.5 -16 0 0 27 -1.5', null, ' stroke="#E3C77E" stroke-width="3.4"') + c(27, 26, 2.4, '#D8CBEC', NS) + c(37, 37, 1.6, '#D8CBEC', NS),
    tulip: p('M32 36v20') + p('M32 51c-6.5-2-10.5-7-10.5-13.5 6.5 2 9.5 6.5 10.5 13.5zM32 48.5c5-2 9-6.5 10-12.5-6 2-9 6-10 12.5z', '#A8C69F') +
      p('M21.5 17l5.5 5.5L32 14l5 8.5 5.5-5.5v10a10.5 10.5 0 0 1-21 0z', '#F6A0B8'),
    sunflower: p('M32 40v17') + p('M32 52c-6-1.5-10-5.5-10.5-11 6 1.5 9.5 5 10.5 11z', '#8DB88A') + ring(12, 32, 26, 3.4, 7, '#F9D77E') + c(32, 26, 8, '#9C6B45') +
      c(29.5, 24, 1.1, '#6B4A3F', NS) + c(34, 27.5, 1.1, '#6B4A3F', NS) + c(30.5, 29, 1.1, '#6B4A3F', NS),
    rose: p('M32 37v19') + p('M32 50c-7-1-11-5-11.5-10.5 7 1 10.5 4.5 11.5 10.5zM32 47c5.5-1.5 9.5-5 10-10-6 1-9.5 4.5-10 10z', '#8DB88A') +
      p('M21.5 24c0-7.5 6-12.5 10.5-12.5S42.5 16.5 42.5 24 38 37 32 37s-10.5-5.5-10.5-13z', '#E95E6E') + p('M27.5 22.5c2-3.5 7.5-3.5 8.5 1s-4.5 6.5-6.5 3.5M24 28c3 3 11 3.5 15-1.5', null, ' stroke-width="1.6"'),
    clover: p('M32 34c2 8 3 14 8 21', null, ' stroke-width="2.4"') + heart(32, 22.5, 7.5, '#8DB88A') + '<g transform="rotate(90 32 32)">' + heart(32, 22.5, 7.5, '#A8C69F') + '</g>' +
      '<g transform="rotate(180 32 32)">' + heart(32, 22.5, 7.5, '#8DB88A') + '</g>' + '<g transform="rotate(270 32 32)">' + heart(32, 22.5, 7.5, '#A8C69F') + '</g>' + c(32, 32, 2.4, '#6E9C66', NS),
    daisy: p('M32 40v17') + p('M32 51c-6-1.5-9.5-5-10-10 6 1.5 9 4.5 10 10z', '#A8C69F') + ring(10, 32, 26, 3.6, 7.5, '#FFFDF8') + c(32, 26, 6.5, '#F9D77E') + blush(28.5, 35.5, 28),
    letter: p('M10 18h44v31H10z', '#FFFDF8') + p('M10 19.5l22 16 22-16') + p('M10 49l16-14M54 49L38 35', null, ' stroke-width="1.6"') + heart(32, 36, 6.2, '#E95E6E'),
    cups: p('M7 27h20v17a7 7 0 0 1-7 7h-6a7 7 0 0 1-7-7z', '#F6B8C8') + p('M27 31h2.5a4 4 0 0 1 0 8H27') + heart(17, 38, 3.6, '#FFFFFF', NS) +
      p('M35 27h20v17a7 7 0 0 1-7 7h-6a7 7 0 0 1-7-7z', '#AFCBE6') + p('M35 31h-2.5a4 4 0 0 0 0 8H35') + heart(45, 38, 3.6, '#FFFFFF', NS) + heart(31, 16, 5, '#F07A86'),
    umbrella: p('M32 33v18a4.5 4.5 0 0 1-9 0') + p('M7 33a25 21 0 0 1 50 0c-4-3.5-8.5-3.5-12.5 0-4-3.5-8.5-3.5-12.5 0-4-3.5-8.5-3.5-12.5 0-4-3.5-8.5-3.5-12.5 0z', '#F6B8C8') +
      p('M32 12v-3') + heart(32, 22, 4.2, '#FFFFFF', NS),
    balloon: p('M32 46c-3 4 3 6 0 10s2 5 0 7', null, ' stroke-width="1.6"') + heart(32, 26, 18, '#F07A86') + p('M30 44.5l2 2.5 2-2.5z', '#F07A86', ' stroke-width="1.6"') +
      p('M20 20.5c1-3 3.5-5 6.5-5.5', null, ' stroke="#FFFFFF" stroke-opacity=".75" stroke-width="2.6"'),
    ringbox: p('M15 35l4-15h26l4 15z', '#F07A86') + p('M15 35h34v16a3 3 0 0 1-3 3H18a3 3 0 0 1-3-3z', '#E95E6E') + p('M21 31h22v6H21z', '#FFF4E0', ' stroke-width="1.6"') +
      c(32, 25, 6.5, null, ' stroke="#E3C77E" stroke-width="3"') + p('M28.5 17.5l3.5-4.5 3.5 4.5-3.5 3.5z', '#BFE3F2', ' stroke-width="1.6"'),
    frame: p('M10 12h44v40H10z', '#D9A77E') + p('M16 18h32v28H16z', '#FDF0E6') + c(26.5, 29, 4.5, '#FFE3D3') + p('M19 46c0-6 3.5-9.5 7.5-9.5s7.5 3.5 7.5 9.5', '#AFCBE6') +
      c(38, 30, 4.2, '#FFE3D3') + p('M31 46c0-5.5 3-9 7-9s7 3.5 7 9', '#F6B8C8') + heart(32, 23, 2.8, '#F07A86', NS),
    keys: '<g transform="rotate(-28 32 32)">' + heart(22, 18, 8, '#F6B8C8') + p('M22 26v26M22 44h5M22 49h4', null, ' stroke-width="2.6"') + '</g>' +
      '<g transform="rotate(28 32 32)">' + heart(42, 18, 8, '#AFCBE6') + p('M42 26v26M42 44h-5M42 49h-4', null, ' stroke-width="2.6"') + '</g>',
    heart: heart(32, 33, 25, '#F07A86') + p('M17 24c1.5-4 4.5-6.5 8.5-7', null, ' stroke="#FFFFFF" stroke-opacity=".8" stroke-width="3.2"') + c(46, 23, 1.8, '#FFFFFF', NS)
  };
  function wrap(inner, vb) {
    return '<svg viewBox="0 0 ' + (vb || 64) + ' ' + (vb || 64) + '" aria-hidden="true" focusable="false"><g class="ol">' + inner + '</g><g fill="none" stroke="' + INK + '" stroke-width="2" stroke-linecap="round" stroke-linejoin="round">' + inner + '</g></svg>';
  }
  var cache = {};
  function sticker(id) {
    if (cache[id]) return cache[id];
    return (cache[id] = wrap(ART[id] || ART.heart));
  }
  // 回憶的心情（24×24 的小圖，畫在 64 格裡再縮小）
  var MOOD = {
    heart: heart(32, 33, 22, '#F07A86'),
    smile: c(32, 32, 22, '#F9D77E') + eyes(24, 40, 28) + p('M23 37c5 6 13 6 18 0', null, ' stroke-width="2.6"'),
    star: star(32, 33, 25, '#F9D77E'),
    moon: p('M41 9a23 23 0 1 0 14.5 35.5A19 19 0 0 1 41 9z', '#F9D77E'),
    cry: c(32, 32, 22, '#AFCBE6') + eyes(24, 40, 29) + p('M26 42c4-3.5 8-3.5 12 0', null, ' stroke-width="2.6"') + p('M22 34c-2 4-2 6 0 7s3-1 2-3z', '#FFFFFF', ' stroke-width="1.6"'),
    flower: ring(5, 32, 32, 9, 12, '#F6B8C8', -90) + c(32, 32, 8, '#F9D77E'),
    sun: p('M32 4v8M32 52v8M4 32h8M52 32h8M12 12l6 6M46 46l6 6M12 52l6-6M46 18l6-6', null, ' stroke="#F0A04B" stroke-width="3.4"') + c(32, 32, 15, '#F9C46B'),
    coffee: p('M14 24h30v17a10 10 0 0 1-10 10H24a10 10 0 0 1-10-10z', '#C49A7A') + p('M44 28h4a6 6 0 0 1 0 12h-4') + p('M22 10c-2 3 2 5 0 8M30 8c-2 3 2 5 0 8M38 10c-2 3 2 5 0 8', null, ' stroke-width="2.4"')
  };
  var MOOD_N = { heart: '心動', smile: '開心', star: '紀念', moon: '晚安', cry: '難過', flower: '浪漫', sun: '出門', coffee: '日常' };
  function mood(id) { return '<svg viewBox="0 0 64 64" aria-hidden="true" focusable="false"><g fill="none" stroke="' + INK + '" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round">' + (MOOD[id] || MOOD.heart) + '</g></svg>'; }
  // 情頭套組的小記號（月與星）
  function mark(id) { return id === 'moon' ? mood('moon') : id === 'star' ? mood('star') : ''; }
  // 房間底圖（寬:高＝3:4，300×400）
  function room(theme) {
    var s = '<svg class="cp-room" viewBox="0 0 300 400" preserveAspectRatio="xMidYMid slice" aria-hidden="true" focusable="false">';
    if (theme === 'night') {
      s += '<defs><linearGradient id="cpN" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#2B2E57"/><stop offset=".75" stop-color="#4C4778"/><stop offset="1" stop-color="#8A6E9A"/></linearGradient></defs>' +
        '<rect width="300" height="400" fill="#3A3656"/><rect x="18" y="14" width="264" height="262" rx="20" fill="url(#cpN)"/>' +
        '<path d="M150 14v262M18 150h264" stroke="#2A2747" stroke-width="5"/><rect x="18" y="14" width="264" height="262" rx="20" fill="none" stroke="#E9D9C4" stroke-width="7"/>';
      var pts = [[52, 46], [96, 88], [210, 52], [246, 110], [70, 190], [182, 126], [128, 40], [236, 214], [110, 226], [262, 60]];
      pts.forEach(function (q, i) { s += '<circle cx="' + q[0] + '" cy="' + q[1] + '" r="' + (i % 3 ? 1.6 : 2.4) + '" fill="#FFF4D6" opacity="' + (i % 2 ? .7 : 1) + '"/>'; });
      s += '<path d="M0 284h300v18H0z" fill="#E9D9C4"/><path d="M0 302h300v98H0z" fill="#5A4E73"/><ellipse cx="150" cy="356" rx="120" ry="30" fill="#7A6A93"/><ellipse cx="150" cy="356" rx="96" ry="22" fill="none" stroke="#9C8BB4" stroke-width="3" stroke-dasharray="2 7" stroke-linecap="round"/>';
    } else if (theme === 'cork') {
      s += '<rect width="300" height="400" fill="#C89B6D"/><rect x="12" y="12" width="276" height="376" rx="10" fill="#D9B285"/>';
      for (var i = 0; i < 90; i++) { var x = (i * 73) % 270 + 18, y = (i * 131) % 360 + 22; s += '<circle cx="' + x + '" cy="' + y + '" r="' + (i % 4 ? 1.3 : 2) + '" fill="#B9895B" opacity=".55"/>'; }
      s += '<rect x="12" y="12" width="276" height="376" rx="10" fill="none" stroke="#A4774D" stroke-width="10"/>';
    } else {
      s += '<rect width="300" height="400" fill="#FBEFE6"/>';
      for (var j = 0; j < 11; j++) s += '<rect x="' + (j * 28 + 6) + '" y="0" width="12" height="262" fill="#F6E2D6" opacity=".7"/>';
      s += '<rect x="78" y="30" width="144" height="118" rx="14" fill="#CFE3F1"/><path d="M78 112c30-12 52-4 74 4s50 10 70-2v24a14 14 0 0 1-14 14H92a14 14 0 0 1-14-14z" fill="#E6F0E2"/>' +
        '<path d="M150 30v118M78 89h144" stroke="#FFFDF8" stroke-width="6"/><rect x="78" y="30" width="144" height="118" rx="14" fill="none" stroke="#FFFDF8" stroke-width="8"/>' +
        '<path d="M66 26c18 22 22 70 8 130M234 26c-18 22-22 70-8 130" fill="none" stroke="#F4C3C9" stroke-width="16" stroke-linecap="round"/>' +
        '<rect x="56" y="214" width="188" height="12" rx="6" fill="#D9A77E"/><path d="M76 226v30M224 226v30" stroke="#C48F66" stroke-width="7" stroke-linecap="round"/>' +
        '<path d="M0 262h300v138H0z" fill="#E7C29D"/>';
      for (var k = 0; k < 6; k++) s += '<path d="M0 ' + (282 + k * 22) + 'h300" stroke="#D7AE86" stroke-width="2"/>';
      s += '<ellipse cx="150" cy="350" rx="110" ry="26" fill="#F4C3C9" opacity=".75"/>';
    }
    return s + '</svg>';
  }
  window.CoupleArt = { sticker: sticker, mood: mood, moodName: function (id) { return MOOD_N[id] || ''; }, moods: Object.keys(MOOD), mark: mark, room: room, heart: function (f) { return '<svg viewBox="0 0 64 64" aria-hidden="true" focusable="false">' + heart(32, 33, 24, f || '#F07A86') + '</svg>'; } };
})();
