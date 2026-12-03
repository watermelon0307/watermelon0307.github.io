/* 餘溫 DEBATE CLUB · 場地、準備室、正式辯論場、評審席、裁決 */
(function () {
  'use strict';
  const DC = window.DC, R = DC.room, E = R.E;
  const { $, $$, esc, mmss, pad } = DC;
  const V = (DC.views = DC.views || {});
  const A = DC.act;
  const I = (n, c) => DC.I(n, c);
  const SZ = (side) => (side === 'aff' ? '正方' : side === 'neg' ? '反方' : side === 'host' ? '主持' : '觀眾');
  const SEN = (side) => (side === 'aff' ? 'AFFIRMATIVE' : side === 'neg' ? 'NEGATIVE' : side === 'host' ? 'MODERATOR' : 'FLOOR');
  const ZH = (n) => ['零', '一', '二', '三', '四', '五', '六', '七', '八', '九', '十', '十一', '十二', '十三', '十四'][n] || String(n);
  const f1 = (x) => (+x || 0).toFixed(1);

  // ================= 場地（六套主題：舞台與場地預覽共用同一張圖） =================
  const VENUES = [
    { id: 'oak', zh: '橡木議事廳', en: 'OAK CHAMBER', note: '胡桃木牆與黃銅燈' },
    { id: 'crimson', zh: '緋紅書院', en: 'CRIMSON LIBRARY', note: '酒紅與古銅的藏書牆' },
    { id: 'moon', zh: '月光講堂', en: 'MOONLIT HALL', note: '尖拱高窗與一輪冷月' },
    { id: 'neon', zh: '霓虹議事廳', en: 'NEON ASSEMBLY', note: '藍黑與液態玻璃' },
    { id: 'marble', zh: '大理石圓廳', en: 'MARBLE ROTUNDA', note: '象牙石柱與晨光' },
    { id: 'glass', zh: '玻璃溫室', en: 'THE CONSERVATORY', note: '鑄鐵窗格與綠意' },
  ];
  DC.VENUES = VENUES;
  DC.venueOf = (id) => VENUES.filter((v) => v.id === id)[0] || VENUES[0];
  const PAL = {
    oak: { w0: '#2E2720', w1: '#1A1612', floor: '#2C2018', wood: '#4E3828', wood2: '#33251A', trim: 'rgba(214,190,140,.36)', glow: '255,214,160' },
    crimson: { w0: '#33191F', w1: '#1D0F13', floor: '#3A1820', wood: '#5A2732', wood2: '#381820', trim: 'rgba(205,160,110,.45)', glow: '255,196,150' },
    moon: { w0: '#1B2336', w1: '#0E1421', floor: '#131A28', wood: '#2C3648', wood2: '#1C2433', trim: 'rgba(165,185,212,.32)', glow: '200,220,255' },
    neon: { w0: '#101629', w1: '#070A14', floor: '#0A0F1E', wood: '#18223A', wood2: '#0F1628', trim: 'rgba(111,227,255,.55)', glow: '120,220,255' },
    marble: { w0: '#3A352F', w1: '#221F1B', floor: '#2E2A25', wood: '#4A4239', wood2: '#322C26', trim: 'rgba(236,226,206,.34)', glow: '255,238,210' },
    glass: { w0: '#1C2A23', w1: '#0F1813', floor: '#2F241D', wood: '#3B3127', wood2: '#28211A', trim: 'rgba(176,196,176,.36)', glow: '216,240,200' },
  };
  let vseq = 0;
  function prng(seed) { let x = seed; return () => { x = (x * 16807) % 2147483647; return (x - 1) / 2147483646; }; }
  DC.venueSvg = function (id, o) {
    o = o || {};
    const v = PAL[id] ? id : 'oak', P = PAL[v], W = 390, H = o.h || 276, u = 'vn' + (++vseq), r = prng(v.length * 977 + 13);
    const wy = Math.round(H * 0.63), fy = Math.round(H * 0.78), cx = W / 2;
    const ln = (x1, y1, x2, y2, st, sw, op) => '<path d="M' + x1 + ' ' + y1 + 'L' + x2 + ' ' + y2 + '" stroke="' + st + '" stroke-width="' + (sw || 1) + '"' + (op != null ? ' opacity="' + op + '"' : '') + '/>';
    let d = '<defs><linearGradient id="' + u + 'w" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="' + P.w0 + '"/><stop offset="1" stop-color="' + P.w1 + '"/></linearGradient>' +
      '<linearGradient id="' + u + 'f" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="' + P.floor + '"/><stop offset="1" stop-color="#090B0F"/></linearGradient>' +
      '<radialGradient id="' + u + 'g"><stop offset="0" stop-color="rgb(' + P.glow + ')" stop-opacity=".6"/><stop offset="1" stop-color="rgb(' + P.glow + ')" stop-opacity="0"/></radialGradient>' +
      '<linearGradient id="' + u + 'l" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="rgb(' + P.glow + ')" stop-opacity=".2"/><stop offset="1" stop-color="rgb(' + P.glow + ')" stop-opacity=".03"/></linearGradient>' +
      '<linearGradient id="' + u + 'p" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="' + P.wood + '"/><stop offset="1" stop-color="' + P.wood2 + '"/></linearGradient>' +
      (v === 'neon' ? '<filter id="' + u + 'n" x="-30%" y="-30%" width="160%" height="160%"><feGaussianBlur stdDeviation="2.4"/></filter>' : '') + '</defs>';
    let g = '<rect width="' + W + '" height="' + H + '" fill="url(#' + u + 'w)"/>';
    const floor = (lines) => {
      let f = '<path d="M0 ' + fy + 'H' + W + 'V' + H + 'H0z" fill="url(#' + u + 'f)"/>';
      if (lines === 'planks') for (let k = 1; k < 7; k++) { const y = fy + (H - fy) * Math.pow(k / 7, 1.6); f += ln(0, y.toFixed(1), W, y.toFixed(1), 'rgba(0,0,0,.35)', 1); }
      if (lines !== 'none') for (let k = -4; k <= 4; k++) f += ln(cx + k * 30, fy, cx + k * 105, H, lines === 'neon' ? 'rgba(111,227,255,.16)' : 'rgba(0,0,0,.3)', 1);
      if (lines === 'neon') for (let k = 1; k < 6; k++) { const y = fy + (H - fy) * Math.pow(k / 6, 1.5); f += ln(0, y.toFixed(1), W, y.toFixed(1), 'rgba(111,227,255,.1)', 1); }
      if (lines === 'checker') {
        for (let k = 0; k < 6; k++) {
          const y0 = fy + (H - fy) * Math.pow(k / 6, 1.4), y1 = fy + (H - fy) * Math.pow((k + 1) / 6, 1.4);
          for (let j = -5; j < 5; j++) {
            if ((j + k) % 2) continue;
            const x = (yy, jj) => cx + jj * (30 + 75 * (yy - fy) / (H - fy));
            f += '<path d="M' + x(y0, j).toFixed(1) + ' ' + y0.toFixed(1) + 'L' + x(y0, j + 1).toFixed(1) + ' ' + y0.toFixed(1) + 'L' + x(y1, j + 1).toFixed(1) + ' ' + y1.toFixed(1) + 'L' + x(y1, j).toFixed(1) + ' ' + y1.toFixed(1) + 'z" fill="rgba(236,226,206,.07)"/>';
          }
        }
      }
      return f + ln(0, fy, W, fy, P.trim, 1, 0.7);
    };
    const wains = (panels) => {
      let w = '<rect x="0" y="' + wy + '" width="' + W + '" height="' + (fy - wy) + '" fill="url(#' + u + 'p)" opacity=".75"/>' + ln(0, wy, W, wy, P.trim, 1.2);
      if (panels) for (let x = 8; x < W - 20; x += 48) w += '<rect x="' + x + '" y="' + (wy + 6) + '" width="40" height="' + (fy - wy - 12) + '" fill="none" stroke="rgba(0,0,0,.35)"/><path d="M' + (x + 1) + ' ' + (fy - 7) + 'H' + (x + 39) + '" stroke="rgba(255,235,205,.06)"/>';
      return w;
    };
    if (v === 'oak') {
      for (let x = 6; x < W; x += 13) g += ln(x, 0, x, wy, 'rgba(0,0,0,.16)', 1);
      for (let x = 12; x < W; x += 26) g += ln(x, 0, x, wy, 'rgba(255,225,190,.022)', 1);
      g += ln(0, H * 0.07, W, H * 0.07, P.trim, 1, 0.8);
      [58, 138, 252, 332].forEach((x) => {
        const t = H * 0.17, b = wy - 14, w = 20;
        g += '<path d="M' + (x - w) + ' ' + b + 'V' + (t + w) + 'a' + w + ' ' + w + ' 0 0 1 ' + 2 * w + ' 0V' + b + 'z" fill="url(#' + u + 'l)" stroke="' + P.trim + '"/>' + ln(x, t, x, b, P.trim, 0.6, 0.7) + ln(x - w, (t + b) / 2 + 6, x + w, (t + b) / 2 + 6, P.trim, 0.6, 0.7);
      });
      [98, 292].forEach((x) => { g += '<circle cx="' + x + '" cy="' + (H * 0.38).toFixed(1) + '" r="24" fill="url(#' + u + 'g)" opacity=".5"/><circle cx="' + x + '" cy="' + (H * 0.38).toFixed(1) + '" r="2.6" fill="rgb(' + P.glow + ')"/>'; });
      g += wains(true) + floor('planks');
    } else if (v === 'crimson') {
      const BK = ['#6B2A35', '#8A3A44', '#4A1E26', '#9C6B3E', '#5C4630', '#7A2F3A', '#3E2A22', '#A07A4A'];
      [[0, 132], [258, 390]].forEach(([x0, x1]) => {
        for (let y = H * 0.1; y + 26 < wy; y += 30) {
          let x = x0 + 4;
          while (x < x1 - 8) { const bw = 4 + Math.floor(r() * 5), bh = 15 + Math.floor(r() * 10); if (r() < 0.08) { x += 6; continue; } g += '<rect x="' + x + '" y="' + (y + 26 - bh).toFixed(1) + '" width="' + bw + '" height="' + bh + '" fill="' + BK[Math.floor(r() * BK.length)] + '" opacity=".85"/>'; x += bw + 1; }
          g += '<rect x="' + x0 + '" y="' + (y + 26).toFixed(1) + '" width="' + (x1 - x0) + '" height="3" fill="' + P.wood + '"/>';
        }
        g += ln(x0 === 0 ? x1 : x0, H * 0.08, x0 === 0 ? x1 : x0, wy, P.trim, 1.4);
      });
      g += '<path d="M150 ' + wy + 'V' + (H * 0.28).toFixed(1) + 'a45 45 0 0 1 90 0V' + wy + 'z" fill="rgba(0,0,0,.28)" stroke="' + P.trim + '" stroke-width="1.2"/>';
      g += '<path d="M156 ' + wy + 'V' + (H * 0.29).toFixed(1) + 'a39 39 0 0 1 78 0V' + wy + 'z" fill="url(#' + u + 'l)"/>';
      g += '<circle cx="' + cx + '" cy="' + (H * 0.2).toFixed(1) + '" r="30" fill="url(#' + u + 'g)" opacity=".45"/>';
      g += wains(true) + floor('planks');
      g += '<path d="M128 ' + fy + 'H262L330 ' + H + 'H60z" fill="#5A1F2A" opacity=".55"/><path d="M134 ' + fy + 'H256L320 ' + H + 'H70z" fill="none" stroke="' + P.trim + '" stroke-width=".8"/>';
    } else if (v === 'moon') {
      [[80, 46], [195, 56], [310, 46]].forEach(([x, w], i) => {
        const t = H * 0.07, b = wy - 10, l = x - w / 2, rr = x + w / 2, t2 = t + w * 0.55;
        g += '<path d="M' + l + ' ' + b + ' ' + (l + 30) + ' ' + H + 'H' + (rr + 60) + 'L' + rr + ' ' + b + 'z" fill="url(#' + u + 'l)" opacity=".35"/>';
        g += '<path d="M' + l + ' ' + b + 'V' + t2.toFixed(1) + 'Q' + l + ' ' + (t + 4).toFixed(1) + ' ' + x + ' ' + (t - 6).toFixed(1) + 'Q' + rr + ' ' + (t + 4).toFixed(1) + ' ' + rr + ' ' + t2.toFixed(1) + 'V' + b + 'z" fill="url(#' + u + 'l)" stroke="' + P.trim + '"/>';
        g += ln(x, t, x, b, P.trim, 0.6, 0.6);
        for (let k = 0; k < 5; k++) g += '<circle cx="' + (l + 4 + r() * (w - 8)).toFixed(1) + '" cy="' + (t2 + r() * (b - t2) * 0.6).toFixed(1) + '" r="' + (0.5 + r() * 0.7).toFixed(2) + '" fill="#E8EEF8" opacity="' + (0.4 + r() * 0.5).toFixed(2) + '"/>';
        if (i === 1) g += '<circle cx="' + (x + 8) + '" cy="' + (t2 + 6).toFixed(1) + '" r="26" fill="url(#' + u + 'g)" opacity=".7"/><circle cx="' + (x + 8) + '" cy="' + (t2 + 6).toFixed(1) + '" r="9" fill="#EEF2FA" opacity=".92"/>';
      });
      g += wains(false) + floor('lines');
      g += '<path d="M150 ' + fy + 'H240L270 ' + H + 'H120z" fill="rgb(' + P.glow + ')" opacity=".05"/>';
    } else if (v === 'neon') {
      for (let x = 0; x < W; x += 48) { g += '<rect x="' + (x + 2) + '" y="' + (H * 0.05).toFixed(1) + '" width="44" height="' + (wy - H * 0.05 - 4).toFixed(1) + '" fill="rgba(255,255,255,.018)" stroke="rgba(111,227,255,.08)"/>'; g += '<path d="M' + (x + 6) + ' ' + (H * 0.05 + 10).toFixed(1) + 'l16 0-12 ' + (wy * 0.5).toFixed(1) + 'h-4z" fill="rgba(255,255,255,.035)"/>'; }
      const arch = (w, top, col, sw) => { const p = 'M' + (cx - w) + ' ' + wy + 'V' + (top + w).toFixed(1) + 'a' + w + ' ' + w + ' 0 0 1 ' + 2 * w + ' 0V' + wy; return '<path d="' + p + '" fill="none" stroke="' + col + '" stroke-width="' + (sw * 2.6) + '" opacity=".55" filter="url(#' + u + 'n)"/><path d="' + p + '" fill="none" stroke="' + col + '" stroke-width="' + sw + '"/>'; };
      g += '<rect x="' + (cx - 76) + '" y="' + (H * 0.16).toFixed(1) + '" width="152" height="' + (wy - H * 0.16).toFixed(1) + '" fill="rgba(111,227,255,.04)"/>';
      g += arch(78, H * 0.14, '#6FE3FF', 1.6) + arch(62, H * 0.22, '#E47BD9', 1.2);
      g += '<path d="M0 ' + wy + 'H' + W + '" stroke="#6FE3FF" stroke-width="3" opacity=".45" filter="url(#' + u + 'n)"/>' + ln(0, wy, W, wy, '#8EEBFF', 1);
      [22, 368].forEach((x) => { g += ln(x, H * 0.1, x, wy - 8, '#E47BD9', 1, 0.55); });
      g += '<rect x="0" y="' + wy + '" width="' + W + '" height="' + (fy - wy) + '" fill="#0C1324" opacity=".9"/>' + floor('neon');
      g += '<ellipse cx="' + cx + '" cy="' + (fy + (H - fy) * 0.4).toFixed(1) + '" rx="90" ry="10" fill="#6FE3FF" opacity=".08"/>';
    } else if (v === 'marble') {
      for (let k = 0; k < 6; k++) g += '<path d="M' + (r() * W).toFixed(1) + ' 0C' + (r() * W).toFixed(1) + ' ' + (wy * 0.3).toFixed(1) + ' ' + (r() * W).toFixed(1) + ' ' + (wy * 0.6).toFixed(1) + ' ' + (r() * W).toFixed(1) + ' ' + wy + '" fill="none" stroke="rgba(255,250,240,.045)" stroke-width="1"/>';
      const R0 = 150, cy0 = wy + 10;
      g += '<path d="M' + (cx - R0) + ' ' + cy0 + 'a' + R0 + ' ' + R0 + ' 0 0 1 ' + 2 * R0 + ' 0" fill="url(#' + u + 'l)" opacity=".5" stroke="' + P.trim + '"/>';
      g += '<path d="M' + (cx - R0 + 22) + ' ' + cy0 + 'a' + (R0 - 22) + ' ' + (R0 - 22) + ' 0 0 1 ' + 2 * (R0 - 22) + ' 0" fill="none" stroke="' + P.trim + '" stroke-width=".7"/>';
      for (let k = 1; k < 8; k++) { const a = Math.PI * k / 8; g += ln((cx - Math.cos(a) * (R0 - 22)).toFixed(1), (cy0 - Math.sin(a) * (R0 - 22)).toFixed(1), (cx - Math.cos(a) * R0).toFixed(1), (cy0 - Math.sin(a) * R0).toFixed(1), P.trim, 0.7); }
      [34, 108, 282, 356].forEach((x) => {
        const t = H * 0.1, b = wy;
        g += '<rect x="' + (x - 11) + '" y="' + t.toFixed(1) + '" width="22" height="' + (b - t).toFixed(1) + '" fill="rgba(236,226,206,.1)" stroke="' + P.trim + '" stroke-width=".7"/>';
        [-5, 0, 5].forEach((dx) => { g += ln(x + dx, t + 6, x + dx, b - 6, 'rgba(0,0,0,.25)', 1); });
        g += '<rect x="' + (x - 15) + '" y="' + (t - 6).toFixed(1) + '" width="30" height="6" fill="rgba(236,226,206,.16)" stroke="' + P.trim + '" stroke-width=".6"/><rect x="' + (x - 14) + '" y="' + (b - 5) + '" width="28" height="5" fill="rgba(236,226,206,.14)"/>';
      });
      g += '<rect x="0" y="' + wy + '" width="' + W + '" height="' + (fy - wy) + '" fill="rgba(236,226,206,.07)"/>' + ln(0, wy, W, wy, P.trim, 1.2) + floor('checker');
    } else {
      const t = H * 0.04, sp = H * 0.34;
      g += '<path d="M18 ' + wy + 'V' + sp.toFixed(1) + 'Q18 ' + t.toFixed(1) + ' ' + cx + ' ' + t.toFixed(1) + 'Q372 ' + t.toFixed(1) + ' 372 ' + sp.toFixed(1) + 'V' + wy + 'z" fill="url(#' + u + 'l)" stroke="' + P.trim + '" stroke-width="1.6"/>';
      const archY = (x) => { const k = Math.abs(x - cx) / (cx - 18); return sp - (sp - t) * Math.sqrt(Math.max(0, 1 - k * k)); };
      for (let x = 18 + 35; x < 372; x += 35) g += ln(x, archY(x).toFixed(1), x, wy, P.trim, 0.8, 0.8);
      [H * 0.34, H * 0.5].forEach((y) => { g += ln(18, y.toFixed(1), 372, y.toFixed(1), P.trim, 0.8, 0.8); });
      g += '<circle cx="' + cx + '" cy="' + (t + 30).toFixed(1) + '" r="40" fill="url(#' + u + 'g)" opacity=".35"/>';
      const leaf = (x, y, rx, ry, a, c) => '<ellipse cx="' + x + '" cy="' + y + '" rx="' + rx + '" ry="' + ry + '" transform="rotate(' + a + ' ' + x + ' ' + y + ')" fill="' + c + '"/>';
      g += wains(false) + floor('planks');
      [[16, -1], [374, 1]].forEach(([x, dir]) => {
        for (let k = 0; k < 9; k++) g += leaf(x + dir * (r() * 40 - 6), wy - 30 + r() * 60, 6 + r() * 6, 15 + r() * 10, dir * (20 + r() * 60) - 10, k % 2 ? '#2A4A33' : '#1F3A28');
      });
      g += '<path d="M0 ' + fy + 'H' + W + 'V' + H + 'H0z" fill="#3A2A22" opacity=".35"/>';
    }
    if (o.pod) {
      const pt = Math.round(H * 0.56), pb = Math.round(H * 0.84);
      g += '<path d="M' + (cx - 16) + ' 0L' + (cx + 16) + ' 0L' + (cx + 70) + ' ' + pb + 'H' + (cx - 70) + 'z" fill="rgb(' + P.glow + ')" opacity=".07"/>';
      g += '<ellipse cx="' + cx + '" cy="' + (pb + 4) + '" rx="58" ry="7" fill="rgb(' + P.glow + ')" opacity=".12"/>';
      g += '<path d="M' + (cx - 34) + ' ' + (pt + 7) + 'H' + (cx + 34) + 'L' + (cx + 27) + ' ' + pb + 'H' + (cx - 27) + 'z" fill="' + P.wood + '" stroke="' + P.trim + '"/><rect x="' + (cx - 40) + '" y="' + pt + '" width="80" height="8" fill="' + P.wood2 + '" stroke="' + P.trim + '"/>';
    }
    return '<svg class="vn-svg" viewBox="0 0 ' + W + ' ' + H + '" preserveAspectRatio="xMidYMid slice" aria-hidden="true">' + d + g + '</svg>';
  };

  // ================= 準備室 =================
  let prepT = 0;
  function prepSide(s) { return DC.ui.prepSide || R.userSide(s) || 'aff'; }
  // 每個論點的完成度：標題、理由、例證、補充過的例證
  function argPct(a) {
    let p = a.title ? 20 : 0;
    p += Math.min(30, Math.round(((a.reason || '').length / 40) * 30));
    p += Math.min(30, Math.round(((a.evidence || '').length / 28) * 30));
    if (a.more || (a.evidence || '').length > 48) p += 20;
    return Math.max(0, Math.min(100, p));
  }
  function progress(P) {
    if (P.status !== 'ready') return P.status === 'loading' ? 0.3 : 0;
    const args = P.args || [], ap = args.length ? args.reduce((a, x) => a + argPct(x), 0) / (args.length * 100) : 0;
    return Math.min(1, (P.stance ? 0.2 : 0) + ap * 0.6 + ((P.huddle || []).length ? 0.1 : 0) + ((P.drills || []).length || (P.memo || []).length ? 0.1 : 0));
  }
  // 等 AI 寫準備稿時的一行狀態：前 20 秒不說話；之後說明為什麼久；自動再試一次時照實說
  function waitNote(P) {
    if (!P || P.status !== 'loading') return '';
    if (P.again) return '第一次沒有寫成，正在再試一次。';
    const sec = P.since ? (Date.now() - P.since) / 1000 : 0;
    if (sec >= 75) return '比平常久。最多等到兩分半，再讓你決定怎麼做。';
    if (sec >= 20) return '模型還在寫，會先思考的模型通常要半分鐘以上。';
    return '';
  }
  // 準備稿沒寫成：怎麼了 → 可以怎麼做（再試一次／調整 AI 設定／沿用上一份或不帶準備稿）
  function prepFail(s, side, P, sealed) {
    const mine = R.userSide(s) === side, kept = !!(P.stance && (P.args || []).length);   // 重新準備失敗時，上一份稿還在
    return '<div class="pg-fail" role="alert"><p class="pg-why">' + esc(P.error || '這次沒有寫成。') + '</p><div class="pg-act"><button type="button" class="dc-btn p" data-a="pregen" data-v="' + side + '">' + I('replay') + (sealed ? '替對方再試一次' : '再試一次') + '</button>' +
      (P.errFix ? '<button type="button" class="dc-btn" data-a="goai">調整 AI 設定</button>' : '') + '</div>' +
      (kept ? '<button type="button" class="dc-link" data-a="pkeep" data-v="' + side + '">沿用原本那份準備稿</button>'
        : '<button type="button" class="dc-link" data-a="pskip" data-v="' + side + '">' + (mine ? '改成自己寫這份稿' : '不用準備稿，讓' + SZ(side) + '臨場發揮') + '</button>') + '</div>';
  }
  function clockPill(s) {
    const left = (s.prep.deadline - Date.now()) / 1000;
    return '<span class="prep-clock' + (left <= 0 ? ' over' : '') + '" id="prep-clock" role="timer" aria-label="準備倒數">' + I('clock') + '<small>準備</small><em class="mono">' + (left > 0 ? mmss(left) : '時間到') + '</em></span>';
  }
  V.prep = {
    scene: () => 'prep',
    html() {
      const s = DC.S;
      if (!s) return DC.top({ back: '大廳' }) + '<p class="dc-empty">沒有正在準備的辯論。</p>';
      const side = prepSide(s), us = R.userSide(s);
      let h = DC.top({ back: '大廳', kicker: 'PREPARATION · VOL. ' + pad(s.no, 3), title: '準備室' });
      h += '<div class="prep-mot"><div class="pm-row"><h1 class="dc-display dc-hero">Preparation <i>Room</i></h1>' + clockPill(s) + '</div><p>' + esc(s.motion.title) + '</p></div>';
      h += '<div class="doors" role="tablist" aria-label="準備室">' + ['aff', 'neg'].map((x) => {
        const P = s.prep[x], sealed = us && us !== x;
        const st = P.status === 'loading' ? '準備中' : P.status === 'error' ? '需要重試' : P.status === 'ready' ? (P.ready ? '準備完成' : '待確認') : '等待中';
        return '<button type="button" role="tab" class="door ' + x + '" aria-selected="' + (side === x) + '" data-a="pside" data-v="' + x + '"><span class="door-t">' + DC.mark(x) + '<b>' + SZ(x) + '準備室</b>' + (sealed ? I('lock', 'sm') : '') + '</span><small>' + SEN(x) + ' · ' + (sealed ? '封存' : st) + '</small><i class="door-bar" style="--p:' + progress(P).toFixed(2) + '"></i></button>';
      }).join('') + '</div>';
      h += '<p class="iso">' + I('lock') + '雙方 AI 各自準備：生成正方稿時讀不到反方的稿，反之亦然。</p>';
      h += '<main class="dc-scroll prep-body" id="prep-body">' + prepBody(s, side) + '</main>';
      const both = s.prep.aff.status === 'ready' && s.prep.neg.status === 'ready';
      const mineOk = !us || (s.prep[us].status === 'ready' && s.prep[us].ready);
      h += '<footer class="prep-foot">' +
        (us ? '<button type="button" class="dc-btn' + (both && !mineOk ? ' nudge' : '') + '" data-a="pready" aria-pressed="' + !!s.prep[us].ready + '"' + (s.prep[us].status !== 'ready' ? ' disabled' : '') + '>' + I('check') + (s.prep[us].ready ? '已準備完成' : SZ(us) + '準備完成') + '</button>'
          : '<span class="prep-note">' + (both ? '雙方都準備好了' : '等雙方準備好就能開庭') + '</span>') +
        '<button type="button" class="dc-btn p" data-a="enter-chamber"' + (both && mineOk ? '' : ' disabled') + '>' + I('gavel') + '開庭</button></footer>';
      return h;
    },
    mount() {
      d3Preload(DC.S);
      clearInterval(prepT);
      prepT = setInterval(() => {
        const s = DC.S, el = $('#prep-clock');
        if (!s || !el || DC.ui.view !== 'prep') return;
        const left = (s.prep.deadline - Date.now()) / 1000, em = el.querySelector('em');
        if (em) em.textContent = left > 0 ? mmss(left) : '時間到';
        el.classList.toggle('over', left <= 0);
        if (left <= 0 && !s.prep.chimed) { s.prep.chimed = true; DC.snd.chime(2); DC.toast('準備時間到了，可以開庭'); DC.saveS(); }
        const w = $('#pg-wait'); if (w) { const t = waitNote(s.prep[w.dataset.side]); if (w.textContent !== t) w.textContent = t; }
      }, 500);
    },
    leave() { clearInterval(prepT); },
    paint() {
      if (DC.ui.view !== 'prep') return;
      DC.keepScroll(() => DC.render());
      const desk = $('#dc-sheet .desk');
      if (desk) desk.outerHTML = deskHtml(DC.S, prepSide(DC.S));
    },
  };
  function prepBody(s, side) {
    const P = s.prep[side], us = R.userSide(s), sealed = us && us !== side, canEdit = us === side, team = R.debaterKeys(s).filter((k) => k.slice(0, 3) === side);
    const faces = team.map((k) => DC.face(R.who(s, k), 30)).join('');
    let h = '<div class="pg-prog"><span class="' + (P.stance ? 'on' : '') + '">' + I('check') + '核心立場</span><span class="' + (P.args.length >= 3 ? 'on' : '') + '">' + I('check') + '論點 <em class="mono">' + Math.min(3, P.args.length) + '/3</em></span><span class="' + ((P.huddle || []).length ? 'on' : '') + '">' + I('check') + '隊內討論</span><span class="' + ((P.drills || []).length ? 'on' : '') + '">' + I('check') + '模擬質詢</span></div>';
    if (sealed) {
      return h + '<div class="sealed"><div class="seal-lock">' + I('lock') + '</div><b>對方準備室 · 封存中</b><p>你是' + SZ(us) + (s.role === 'debater' ? '辯手' : '教練') + '，看不到' + SZ(side) + '的稿。這是規則，也是 AI 之間的隔離：' + SZ(side) + '的 AI 只拿得到' + SZ(side) + '自己的資料。</p><div class="sealed-faces">' + faces + '</div>' + (P.status === 'error' ? '<small>對方的準備稿沒有寫成。原因和稿子的內容無關，可以替對方處理：</small>' + prepFail(s, side, P, true) : '<small>' + (P.status === 'ready' ? (P.skipped ? '對方不帶準備稿上場' : '對方已準備完成') : '對方正在準備…') + '</small>') + '</div>';
    }
    if (P.status === 'loading' || P.status === 'idle') {
      const steps = ['查閱資料', '擬定核心立場', '整理三個論點', '隊內討論'];
      return h + '<div class="pg-load"><div class="pg-faces">' + faces + '</div><b>' + team.map((k) => (R.who(s, k) || {}).name).filter((x, i, a) => a.indexOf(x) === i).join('、') + ' 正在準備</b><p>' + (s.demo ? '示範模式：翻開寫好的備賽稿' : 'AI 正在為' + SZ(side) + '寫備賽稿（只看得到' + SZ(side) + '的資料）') + '</p><ol class="pg-steps">' + steps.map((x) => '<li>' + x + '</li>').join('') + '</ol><span class="quill-line" aria-hidden="true"><i></i></span>' + (s.demo ? '' : '<p class="pg-wait" id="pg-wait" data-side="' + side + '" role="status">' + esc(waitNote(P)) + '</p>') + '</div>';
    }
    if (P.status === 'error') return h + '<div class="pg-err"><b>這份準備稿沒有寫成</b>' + prepFail(s, side, P, false) + '</div>';
    if (P.skipped && !canEdit && !P.stance && !P.args.length) return h + '<div class="pg-err"><b>' + SZ(side) + '不帶準備稿上場</b><p class="pg-why">辯手會依辯題與現場的發言臨場發揮。</p><button type="button" class="dc-link" data-a="pregen" data-v="' + side + '">' + I('replay') + '還是請' + SZ(side) + '準備一份</button></div>';
    const ed = canEdit && DC.ui.prepEdit;
    if (canEdit) {
      h += '<div class="pg-tools" role="toolbar" aria-label="準備工具">' + [['huddle', 'users', '隊內討論'], ['desk', 'search', '查找資料'], ['edit', ed ? 'check' : 'edit', ed ? '完成撰寫' : '撰寫辯稿'], ['drill', 'target', '模擬質詢']].map((t) =>
        '<button type="button" data-a="ptool" data-v="' + t[0] + '"' + (t[0] === 'edit' ? ' aria-pressed="' + !!ed + '"' : '') + '>' + I(t[1]) + '<span>' + t[2] + '</span></button>').join('') + '</div>';
    }
    h += '<article class="dc-paper dossier ' + side + '"><div class="dos-h"><small>DOSSIER · ' + SEN(side) + '</small>' + (canEdit ? '<button type="button" class="dos-edit" data-a="pedit" aria-pressed="' + !!ed + '">' + I(ed ? 'check' : 'edit') + (ed ? '完成' : '編輯') + '</button>' : '<span class="dos-ro">' + (us ? '' : '僅檢視') + '</span>') + '</div>';
    h += '<div class="dos-sec"><span class="dos-k">核心立場 · CORE STANCE</span>' + (ed ? '<textarea class="dos-in" rows="3" data-in="pa-stance" maxlength="160" placeholder="一句話寫下你方的核心立場" aria-label="核心立場">' + esc(P.stance) + '</textarea>' : '<p class="dos-stance">' + esc(P.stance) + '</p>') + '</div>';
    h += '<div class="dos-sec"><span class="dos-k">論點 · ARGUMENTS</span><ol class="dos-args">' + P.args.map((a, i) => {
      const pc = argPct(a);
      return '<li><span class="dos-n">' + ['I', 'II', 'III', 'IV'][i] + '</span><div>' +
        (ed ? '<input class="dos-in t" data-in="pa-t-' + i + '" maxlength="30" value="' + esc(a.title) + '" placeholder="論點標題" aria-label="論點 ' + (i + 1) + ' 標題"><textarea class="dos-in" rows="3" data-in="pa-r-' + i + '" maxlength="200" placeholder="理由" aria-label="論點 ' + (i + 1) + ' 理由">' + esc(a.reason) + '</textarea><textarea class="dos-in ev" rows="2" data-in="pa-e-' + i + '" maxlength="200" placeholder="例證或生活經驗" aria-label="論點 ' + (i + 1) + ' 例證">' + esc(a.evidence) + '</textarea>'
          : '<div class="dos-at"><b>' + esc(a.title) + '</b><span class="arg-pr" title="完成度" aria-label="完成度 ' + pc + '%"><i style="--p:' + (pc / 100).toFixed(2) + '"></i><em class="mono">' + pc + '%</em></span></div><p>' + esc(a.reason) + '</p>' + (a.evidence ? '<p class="dos-ev">例證｜' + esc(a.evidence) + '</p>' : '')) +
        (canEdit && !ed ? '<button type="button" class="dos-more" data-a="pmore" data-i="' + i + '"' + (a.busy ? ' disabled' : '') + '>' + (a.busy ? '查找中…' : I('search') + '補充例證') + '</button>' : '') + '</div></li>';
    }).join('') + '</ol></div>';
    if ((P.anticipate || []).length) h += '<div class="dos-sec"><span class="dos-k">預想攻防 · ANTICIPATION</span><ul class="dos-ant">' + P.anticipate.map((x) => '<li>' + esc(x) + '</li>').join('') + '</ul></div>';
    if ((P.drills || []).length) h += '<div class="dos-sec"><span class="dos-k">模擬質詢 · MOCK CROSS-EXAMINATION</span>' + P.drills.slice(-4).map((d) => '<div class="dos-drill"><p class="q"><span>問</span>' + esc(d.q) + '</p><p class="a"><span>答</span>' + esc(d.a) + '</p>' + (d.fb ? '<p class="fb"><span>教練</span>' + esc(d.fb) + '</p>' : '') + '</div>').join('') + '</div>';
    h += '</article>';
    const me = s.role === 'debater' ? (R.roleOf(s, R.userSeat(s)) || {}).short || '辯手' : '教練';
    const huddle = (P.huddle || []).map((x) => { const p = R.who(s, x.seat); return '<div class="hud">' + DC.face(p, 32) + '<div><b>' + esc(p ? p.name : '') + '<small>' + (R.roleOf(s, x.seat) || {}).short + '</small></b><p>' + esc(x.line) + '</p></div></div>'; }).join('') +
      (P.memo || []).map((m) => '<div class="hud me">' + DC.face(DC.USER, 32) + '<div><b>你<small>' + esc(m.role || me) + '</small></b><p>' + esc(m.line) + '</p></div></div>').join('');
    if (huddle || canEdit) {
      h += '<section class="huddle" id="huddle"><div class="pg-secT"><span>隊內討論</span><span class="mono">TEAM HUDDLE</span></div>' + huddle;
      if (canEdit) h += '<div class="memo"><input type="text" id="memo-in" data-in="memo" maxlength="60" placeholder="留一句話給隊友：要盯住哪一點？" aria-label="留言給隊友" enterkeyhint="send"><button type="button" class="dc-btn sm" data-a="memo-send">送出</button></div><small class="memo-tip">' + (s.demo ? '示範模式：留言會收進檔案冊；設定 AI 後，辯手上場時會參考這些留言。' : '你方辯手上場時，AI 會參考這些留言；對方看不到。') + '</small>';
      h += '</section>';
    }
    h += '<section class="pnotes"><div class="pg-secT"><span>私人筆記</span><span class="mono">PRIVATE NOTES</span></div><textarea rows="4" data-in="pnote" data-side="' + side + '" placeholder="寫給自己的提醒：想追問的點、要小心的陷阱……" aria-label="' + SZ(side) + '準備室私人筆記">' + esc(P.notes || '') + '</textarea><small>只存在這台裝置，不會給任何 AI 看。</small></section>';
    if (!canEdit && P.status === 'ready') h += '<button type="button" class="dc-link" data-a="pregen" data-v="' + side + '">' + I('replay') + '請' + SZ(side) + '重新準備</button>';
    if (us && !(s.prep[us].ready)) h += '<p class="pg-gate">' + I('lock') + '按下方的「' + SZ(us) + '準備完成」之後，才能開庭。</p>';
    return h;
  }
  // 資料工作台：每個論點的例證與完成度，一鍵補充
  function deskHtml(s, side) {
    const P = s.prep[side];
    return '<div class="desk">' + DC.sheetHead('EVIDENCE DESK', '資料工作台') + '<div class="dc-sbody"><p class="dc-p">' + (s.demo ? '示範模式：補充的例證來自寫好的資料卡。' : 'AI 只替' + SZ(side) + '找資料，不捏造研究數據或出處。') + '</p>' +
      P.args.map((a, i) => { const pc = argPct(a); return '<div class="desk-a"><div class="dos-at"><b><span class="dos-n">' + ['I', 'II', 'III', 'IV'][i] + '</span>' + esc(a.title) + '</b><span class="arg-pr"><i style="--p:' + (pc / 100).toFixed(2) + '"></i><em class="mono">' + pc + '%</em></span></div><p class="dos-ev">' + esc(a.evidence || '還沒有例證') + '</p><button type="button" class="dc-btn sm" data-a="pmore" data-i="' + i + '"' + (a.busy ? ' disabled' : '') + '>' + (a.busy ? '查找中…' : I('search') + '補充例證') + '</button></div>'; }).join('') + '</div></div>';
  }
  // 模擬質詢：對方 AI 提一題，你在準備室先寫回答
  let drill = null;
  function drillHtml(s) {
    const d = drill, o = R.other(d.side);
    let h = '<div class="drill">' + DC.sheetHead('MOCK CROSS-EXAMINATION', '模擬質詢') + '<div class="dc-sbody"><p class="dc-p">由' + DC.sideTag(o) + 'AI 提問。它只知道辯題與雙方立場，看不到你方的準備稿。</p>';
    h += '<div class="drill-q ' + o + '"><small class="mono">QUESTION ' + pad(d.i + 1) + '</small><p>' + (d.busy && !d.q ? '<span class="quill-line sm" aria-hidden="true"><i></i></span>對方正在想問題…' : esc(d.q || '')) + '</p></div>';
    h += '<textarea class="dc-ta" rows="4" maxlength="200" id="drill-a" placeholder="先直接回答，再補一句理由" aria-label="你的回答"' + (d.fb ? ' disabled' : '') + '>' + esc(d.a || '') + '</textarea>';
    if (d.fb) h += '<p class="drill-fb">' + I('quill') + '<span><b>教練回饋</b>' + esc(d.fb) + '</span></p>';
    h += '<div class="dc-row2"><button type="button" class="dc-btn" data-a="drill-next"' + (d.busy ? ' disabled' : '') + '>' + I('replay') + '換一題</button>' + (d.fb ? '<button type="button" class="dc-btn p" data-a="sheet-close">回到準備室</button>' : '<button type="button" class="dc-btn p" data-a="drill-send"' + (d.busy || !d.q ? ' disabled' : '') + '>' + I('next') + '送出回答</button>') + '</div></div></div>';
    return h;
  }
  function paintDrill() { const el = $('#dc-sheet .drill'); if (el && drill) el.outerHTML = drillHtml(DC.S); }
  async function drillAsk(i) {
    const s = DC.S;
    drill = { side: prepSide(s), i, q: '', a: '', fb: '', busy: true };
    paintDrill();
    try { drill.q = await R.drillQ(s, drill.side, i); } catch (e) { drill.q = ''; DC.toast('沒有問出來：' + ((e && e.message) || '')); }
    drill.busy = false; paintDrill();
  }
  A.ptool = (el) => {
    const v = el.dataset.v, s = DC.S;
    if (v === 'edit') { A.pedit(); return; }
    if (v === 'huddle') { const hd = $('#huddle'); if (hd) hd.scrollIntoView({ behavior: DC.reduced() ? 'auto' : 'smooth', block: 'start' }); setTimeout(() => { const i = $('#memo-in'); if (i) i.focus({ preventScroll: true }); }, 380); return; }
    if (v === 'desk') { DC.sheet(deskHtml(s, prepSide(s))); return; }
    if (v === 'drill') { drill = { side: prepSide(s), i: 0, q: '', a: '', fb: '', busy: true }; DC.sheet(drillHtml(s)); drillAsk((s.prep[prepSide(s)].drills || []).length); }
  };
  A['drill-next'] = () => { if (drill) drillAsk(drill.i + 1); };
  A['drill-send'] = async () => {
    const s = DC.S, ta = $('#drill-a'), a = ta ? ta.value.trim() : '';
    if (!drill || !drill.q) return;
    if (!a) { DC.toast('先寫下你的回答'); return; }
    drill.a = a; drill.busy = true; paintDrill();
    try { drill.fb = await R.drillFb(s, drill.side, drill.q, a); } catch (e) { drill.fb = '（這次沒有拿到回饋：' + ((e && e.message) || '') + '）'; }
    drill.busy = false;
    const P = s.prep[drill.side];
    P.drills = (P.drills || []).concat([{ q: drill.q, a: drill.a, fb: drill.fb, at: Date.now() }]).slice(-8);
    DC.saveS();
    paintDrill();
    DC.keepScroll(() => { const b = $('#prep-body'); if (b) b.innerHTML = prepBody(s, prepSide(s)); });
  };
  A['memo-send'] = () => {
    const s = DC.S, inp = $('#memo-in'), t = inp ? inp.value.trim() : '';
    if (!t) { DC.toast('寫一句話給隊友'); return; }
    const side = prepSide(s), P = s.prep[side];
    P.memo = (P.memo || []).concat([{ line: t.slice(0, 60), at: Date.now() }]).slice(-6);
    DC.saveS();
    V.prep.paint();
    const i = $('#memo-in'); if (i) i.focus({ preventScroll: true });
  };
  A.pside = (el) => { DC.ui.prepSide = el.dataset.v; DC.ui.prepEdit = false; DC.render(); };
  A.pedit = () => {
    DC.ui.prepEdit = !DC.ui.prepEdit;
    if (!DC.ui.prepEdit) { DC.S.prep[prepSide(DC.S)].edited = true; DC.saveS(); DC.toast(DC.S.demo ? '已存下你的修改。示範台詞是寫好的；修改會收進檔案冊，設定 AI 後辯手會照這份稿說。' : '已存下你修改的準備稿；這一方的辯手會照這份來說'); }
    V.prep.paint();
  };
  A.pmore = (el) => R.moreEvidence(DC.S, prepSide(DC.S), +el.dataset.i);
  A.pregen = (el) => { const s = DC.S, side = el.dataset.v; s.prep[side] = Object.assign({}, s.prep[side], { status: 'idle', ready: false }); R.genPrep(s, side); V.prep.paint(); };
  A.pkeep = (el) => {   // 重新準備沒成功：回到原本那一份
    const s = DC.S, side = el.dataset.v, P = s.prep[side];
    Object.assign(P, { status: 'ready', error: '', errFix: false, again: false });
    if (R.userSide(s) !== side) P.ready = true;
    DC.saveS(); V.prep.paint();
    DC.toast('沿用原本的準備稿');
  };
  A.pskip = (el) => {
    const s = DC.S, side = el.dataset.v, mine = R.userSide(s) === side;
    R.skipPrep(s, side);
    if (mine) { DC.ui.prepSide = side; DC.ui.prepEdit = true; }
    V.prep.paint();
    DC.toast(mine ? '改成自己寫：填好之後按「完成」' : SZ(side) + '不帶準備稿上場');
  };
  A.pready = () => {
    const s = DC.S, us = R.userSide(s);
    if (!us || s.prep[us].status !== 'ready') return;
    s.prep[us].ready = !s.prep[us].ready;
    DC.saveS(); V.prep.paint();
    if (s.prep[us].ready) DC.toast(s.prep[R.other(us)].status === 'ready' ? '準備完成，可以開庭了' : '準備完成，等對方準備好就能開庭');
  };
  A['enter-chamber'] = () => {
    const s = DC.S;
    if (!s || s.prep.aff.status !== 'ready' || s.prep.neg.status !== 'ready') return;
    const us = R.userSide(s);
    if (us && !s.prep[us].ready) { DC.toast('先按「' + SZ(us) + '準備完成」'); return; }
    ['aff', 'neg'].forEach((x) => { s.prep[x].ready = true; });
    R.start(s);
    R.E.paused = false;
    DC.go('chamber', { chTab: 'stage' });
  };
  const prevInput = DC.onInput;
  DC.onInput = function (k, t, e) {
    const s = DC.S;
    if (k === 'pnote' && s) { s.prep[t.dataset.side].notes = t.value; DC.saveS(); return; }
    if (k.indexOf('pa-') === 0 && s) {
      const P = s.prep[prepSide(s)];
      if (k === 'pa-stance') P.stance = t.value;
      else { const [, f, i] = k.split('-'); const a = P.args[+i]; if (a) a[{ t: 'title', r: 'reason', e: 'evidence' }[f]] = t.value; }
      P.edited = true; DC.saveS(); return;
    }
    if (k === 'notes' && s) { s.notes = t.value; DC.saveS(); const m = $('#notes-saved'); if (m) m.textContent = '已自動儲存 · ' + new Date().toTimeString().slice(0, 5); return; }
    if (k === 'compose' && s) { s.draft = t.value; DC.saveS(); return; }
    if (k === 'jr-note' && s && s.jrec) { const i = +t.dataset.i; s.jrec.segs[i] = Object.assign({}, s.jrec.segs[i], { note: t.value.slice(0, 60) }); DC.saveS(); return; }
    if (k === 'jr-final' && s && s.jrec) { s.jrec.note = t.value.slice(0, 120); DC.saveS(); return; }
    if (prevInput) prevInput(k, t, e);
  };
  document.addEventListener('keydown', (e) => { if (e.key === 'Enter' && e.target && e.target.id === 'memo-in') { e.preventDefault(); A['memo-send'](); } });

  // ================= 正式辯論場 =================
  const CH_TABS = [['stage', '舞台'], ['focus', '特寫'], ['split', '對照'], ['script', '逐字'], ['atlas', '地圖'], ['listen', '聆聽']];
  const ST_LABEL = { idle: '待機', listening: '聆聽', thinking: '思考', speaking: '發言', agree: '認同', doubt: '質疑', ready: '待質詢', reviewing: '查閱', noting: '記錄', done: '結束', verdict: '待裁決', away: '離場' };
  const ST_ICON = { listening: 'ear', thinking: 'dots', speaking: 'wave', agree: 'check', doubt: 'q', ready: 'hand', reviewing: 'book', noting: 'quill', done: 'check', verdict: 'gavel' };
  const ROLE_ZH = { host: '主持人', judge: '評審', recorder: '記錄員', coach_aff: '正方教練', coach_neg: '反方教練' };
  const live = () => !E.replay;
  const sess = () => R.active();
  const tabsOf = (s) => (live() && s.role === 'judge' ? CH_TABS.concat([['jrec', '評審']]) : CH_TABS);
  const spoken = (s) => s.entries.filter((e) => !e.skipped && e.text);
  function curSpeakerSeat(s) {
    if (E.cur) return E.cur.mseat || E.cur.seat;
    const st = R.step(s);
    if (st && (s.phase === 'gen' || s.phase === 'user' || s.phase === 'error')) return st.seat;
    return null;
  }
  function states(s) {
    const keys = R.debaterKeys(s), out = { host: 'listening' };
    keys.forEach((k) => { out[k] = 'idle'; });
    if (s.stage === 'judge' || s.stage === 'verdict' || (E.replay && s.done)) { keys.forEach((k) => { out[k] = 'verdict'; }); out.host = 'verdict'; return out; }
    const cur = curSpeakerSeat(s), n = s.entries.length;
    const curSide = cur && cur !== 'user' && cur !== 'host' ? cur.slice(0, 3) : null;
    const st = R.step(s);
    keys.forEach((k, i) => {
      const side = k.slice(0, 3), v = (n + i) % 3;
      if (!curSide) out[k] = s.phase === 'between' || s.phase === 'wait' ? (v ? 'idle' : 'reviewing') : s.phase === 'intro' ? 'listening' : 'idle';
      else if (side === curSide) out[k] = v === 0 ? 'agree' : v === 1 ? 'listening' : 'reviewing';
      else out[k] = v === 0 ? 'doubt' : 'noting';
    });
    if (cur === 'host') out.host = s.phase === 'gen' ? 'thinking' : 'speaking';
    else if (cur && out[cur] !== undefined) out[cur] = s.phase === 'gen' ? 'thinking' : 'speaking';
    if (cur && s.phase === 'gen') keys.forEach((k) => { if (k !== cur && k.slice(0, 3) === (cur || '').slice(0, 3)) out[k] = 'reviewing'; });
    if ((R.seg(s) || {}).key === 'end') keys.forEach((k) => { out[k] = 'done'; });
    const nx = st && s.phase === 'deliver' ? (s.steps[s.si + 1] || (s.plan[s.cursor + 1] && s.plan[s.cursor + 1].kind === 'cx' ? { seat: s.plan[s.cursor + 1].seat, kind: 'question' } : null)) : null;
    if (nx && nx.kind === 'question' && out[nx.seat] && nx.seat !== cur) out[nx.seat] = 'ready';
    if (s.queue && s.queue.length) out.host = 'noting';
    return out;
  }
  // 舞台：三排做成透視——後排小、往中間縮；前排大、靠外側。名牌兩行（名字／席位與狀態）
  const stageH = (s) => { const per = R.debaterKeys(s).length / 2; return per === 3 ? 300 : per === 2 ? 272 : 252; };
  function figPos(s) {
    const keys = R.debaterKeys(s), per = keys.length / 2;
    const L = per === 3 ? [[52, 40, 34], [114, 24, 40], [178, 10, 46]] : per === 2 ? [[72, 28, 40], [150, 12, 46]] : [[100, 14, 48]];
    const pos = { host: { y: 10, f: 30 } };
    keys.forEach((k) => { const r = L[+k.slice(3) - 1]; pos[k] = { side: k.slice(0, 3), y: r[0], x: r[1], f: r[2] }; });
    return pos;
  }
  function figHtml(s, k, pos, st) {
    const p = R.who(s, k), role = R.roleOf(s, k), side = k === 'host' ? 'host' : k.slice(0, 3);
    const style = k === 'host' ? 'left:50%;top:' + pos.y + 'px' : (side === 'aff' ? 'left:' : 'right:') + pos.x + 'px;top:' + pos.y + 'px';
    return '<div class="fig ' + side + '" data-fig="' + k + '" data-st="' + st + '" style="' + style + '"><span class="fig-face">' + DC.face(p, pos.f) + '<i class="fig-badge" title="' + ST_LABEL[st] + '">' + (ST_ICON[st] ? I(ST_ICON[st]) : '') + '</i></span>' +
      '<span class="fig-pl"><b>' + esc(p ? p.name : '—') + '</b><small>' + (k === 'host' ? '主持' : DC.mark(side) + role.short) + ' · <em>' + ST_LABEL[st] + '</em></small></span></div>';
  }
  function stageHtml(s) {
    const pos = figPos(s), sts = states(s), keys = R.debaterKeys(s), H = stageH(s), ven = DC.venueOf(s.venue).id;
    const d3 = d3Class(s);
    let h = '<div class="stage v-' + ven + (keys.length === 6 ? ' f3' : '') + d3 + '" id="stage" style="height:' + H + 'px" aria-label="議事廳舞台：' + DC.venueOf(ven).zh + '">';
    h += '<div class="st-bg">' + DC.venueSvg(ven, { h: H }) + '</div>';
    h += '<div class="st-cone" aria-hidden="true"></div><div class="st-fill" id="st-fill" aria-hidden="true"></div><div class="st-light" id="st-light"></div><div class="st-refl" aria-hidden="true"></div>';
    h += '<span class="st-side aff" aria-hidden="true">' + DC.mark('aff') + '正方</span><span class="st-side neg" aria-hidden="true">反方' + DC.mark('neg') + '</span>';
    h += figHtml(s, 'host', pos.host, sts.host);
    keys.forEach((k) => { h += figHtml(s, k, pos[k], sts[k]); });
    h += '<div class="st-pod" id="st-pod"><div class="pod-face" id="pod-face"></div><svg class="pod-desk" viewBox="0 0 110 70" aria-hidden="true"><path d="M6 8h98l-10 60H16z"/><path d="M0 2h110v8H0z"/><path class="pod-mic" d="M55 2V-14"/></svg><span class="pod-name" id="pod-name"></span></div>';
    h += '<div class="st-note" id="st-note" role="status"></div>';
    h += '<div class="st-cap" id="st-cap" aria-live="off"></div>';
    if (d3) h += d3Bits();
    return h + '</div>';
  }
  function railHtml(s) {
    const role = live() && ROLE_ZH[s.role];
    let right = '';
    if (!live()) right = '<div class="rail-speed" role="radiogroup" aria-label="重看速度">' + [1, 1.5, 2].map((x) => '<button type="button" role="radio" aria-checked="' + (E.speed === x) + '" data-a="rp-speed" data-v="' + x + '">' + x + '×</button>').join('') + '</div>';
    else if (s.role !== 'host') right = '<button type="button" class="rail-skip" data-a="ch-next" aria-label="略過，直接到下一位">略過' + I('skip') + '</button>';
    return '<div class="rail">' + (s.demo ? '<button type="button" class="rail-demo" data-a="demo-info" aria-label="示範模式：還沒設定 AI，說明">示範</button>' : '') + (role ? '<span class="rail-role">' + role + '</span>' : '') +
      '<ol class="rail-t" aria-label="流程">' + s.plan.map((p, i) => '<li class="' + (p.side || 'host') + (i < s.cursor ? ' done' : i === s.cursor ? ' cur' : '') + '" title="' + p.label + '"><i' + (i === s.cursor ? ' id="rail-cur"' : '') + '></i></li>').join('') + '</ol><span class="rail-n mono"><b id="rail-n">' + pad(Math.max(1, s.cursor + 1)) + '</b>/' + pad(s.plan.length) + '</span>' + right + '</div>';
  }
  V.chamber = {
    scene: () => { const s = sess(); const seg = s && R.seg(s); return seg ? seg.scene || 'speech' : 'speech'; },
    html() {
      const s = sess();
      if (!s) return DC.top({ back: '大廳' }) + '<p class="dc-empty">沒有正在進行的辯論。</p>';
      const tabs = tabsOf(s), tab = tabs.some((t) => t[0] === DC.ui.chTab) ? DC.ui.chTab : 'stage', rp = !live();
      DC.ui.chTab = tab;
      let h = DC.top({ back: rp ? '檔案冊' : '大廳', act: rp ? 'rp-exit' : 'home', kicker: (rp ? 'REPLAY' : 'LIVE SESSION') + ' / ' + pad(s.no, 3), title: '<span id="ch-title">' + esc((R.seg(s) || {}).label || '開場') + '</span>' });
      h += '<nav class="dc-tabs ch-tabs' + (tabs.length > 6 ? ' seven' : '') + '" role="tablist" aria-label="視角">' + tabs.map((t) => '<button type="button" role="tab" aria-selected="' + (tab === t[0]) + '" data-a="chtab" data-v="' + t[0] + '">' + t[1] + '</button>').join('') + '</nav>';
      h += railHtml(s);
      h += '<main class="ch-main" id="ch-main" data-tab="' + tab + '">' + mainHtml(s, tab) + '</main>';
      h += barHtml(s);
      return h;
    },
    mount() { R.run(); paintTickNow(); d3Sync(); },
    leave(to) { if (live()) { R.halt(); DC.saveNow(); } else { R.halt(); } d3Leave(to); },
    paintAll() { if (DC.ui.view === 'chamber') DC.keepScroll(() => DC.render()); },
    paintPanel() { if (DC.ui.view !== 'chamber') return; paintFrame(); },
    paintMain(force) { if (DC.ui.view !== 'chamber') return; paintFrame(force); },
    paintTick() { if (DC.ui.view === 'chamber') paintTickNow(); },
  };
  function mainHtml(s, tab) {
    if (tab === 'stage') return (DC.prefs.textOnly ? '' : stageHtml(s)) + '<div class="spk ' + spkSide(s) + '" id="spk">' + spkHtml(s) + '</div>';
    if (tab === 'focus') return focusHtml(s);
    if (tab === 'split') return '<div class="dc-scroll ch-pane">' + splitHtml(s, s.entries) + '</div>';
    if (tab === 'script') return '<div class="dc-scroll ch-pane" id="script">' + scriptHtml(s, s.entries, true, { rec: live() && s.role === 'recorder' }) + '</div>';
    if (tab === 'atlas') return '<div class="dc-scroll ch-pane atl-pane">' + DC.atlasHtml(s, s.entries) + '</div>';
    if (tab === 'listen') return listenHtml(s);
    if (tab === 'jrec') return '<div class="dc-scroll ch-pane jr-pane">' + jrecHtml(s) + '</div>';
    return '';
  }
  // 重畫目前視角（保留捲動位置）、更新舞台人物狀態
  function paintFrame() {
    const s = sess(), main = $('#ch-main');
    if (!s || !main) return;
    const tab = DC.ui.chTab || 'stage';
    $('#ch-title').textContent = (R.seg(s) || {}).label || '';
    const rail = $('.rail');
    if (rail) rail.outerHTML = railHtml(s);
    const bar = $('.ch-bar');
    if (bar) bar.outerHTML = barHtml(s);
    if (tab === 'stage') {
      const sp = $('#spk');
      if (sp) { sp.className = 'spk ' + spkSide(s); sp.innerHTML = spkHtml(s); }
      if (!DC.prefs.textOnly) {
        const stg = $('#stage');
        if (stg) {
          const sts = states(s);
          $$('.fig', stg).forEach((f) => {
            const k = f.dataset.fig, st = sts[k] || 'idle';
            if (f.dataset.st !== st) {
              f.dataset.st = st;
              const b = f.querySelector('.fig-badge'); if (b) { b.innerHTML = ST_ICON[st] ? I(ST_ICON[st]) : ''; b.title = ST_LABEL[st]; }
              const em = f.querySelector('.fig-pl em'); if (em) em.textContent = ST_LABEL[st];
            }
          });
          paintPodium(s);
        }
      }
      d3Sync();
    } else if (!(tab === 'jrec' && main.contains(document.activeElement) && document.activeElement.tagName === 'INPUT')) {
      const keep = $$('.ch-pane', main).map((x) => x.scrollTop);
      const stick = tab === 'script' && (() => { const p = $('#script'); return p && p.scrollHeight - p.scrollTop - p.clientHeight < 80; })();
      main.innerHTML = mainHtml(s, tab);
      $$('.ch-pane', main).forEach((x, i) => { if (keep[i] != null) x.scrollTop = keep[i]; });
      if (stick) { const p = $('#script'); if (p) p.scrollTop = p.scrollHeight; }
    }
    E.sIdx = -2;
    paintTickNow();
  }
  function spkSide(s) { const seat = curSpeakerSeat(s); if (!seat) return 'host'; if (seat === 'host') return 'host'; if (E.cur) return E.cur.side; return seat === 'user' ? 'aff' : seat.slice(0, 3); }
  function paintPodium(s) {
    const seat = curSpeakerSeat(s), pf = $('#pod-face'), pn = $('#pod-name'), lt = $('#st-light'), stg = $('#stage'), fill = $('#st-fill');
    if (!pf) return;
    const speaking = seat && (s.phase === 'deliver' || s.phase === 'user' || s.phase === 'gen' || (E.replay && s.phase === 'deliver'));
    if (!speaking) { pf.innerHTML = ''; pf.dataset.k = ''; pn.textContent = ''; lt.className = 'st-light'; fill.className = 'st-fill'; stg.classList.remove('live'); stg.removeAttribute('data-spk'); return; }
    const p = E.cur && E.cur.seat === 'user' ? DC.USER : R.who(s, seat), side = spkSide(s);
    const key = (p ? p.id : '') + side;
    if (pf.dataset.k !== key) { pf.dataset.k = key; pf.innerHTML = DC.face(p, 54); }
    pn.textContent = (p ? p.name : '') + (seat === 'host' ? ' · 主持' : '');
    lt.className = 'st-light on ' + side;
    fill.className = 'st-fill on ' + side;
    stg.classList.add('live');
    stg.setAttribute('data-spk', seat);
  }
  function kicker(s) {
    if (E.cur) {
      const e = E.cur, role = e.seat === 'user' || e.kind === 'host' || e.kind === 'free' || e.kind === 'poi-a' ? '' : (R.roleOf(s, e.mseat || e.seat) || {}).en || '';
      const k = { question: 'CROSS-EXAMINATION', answer: 'ANSWERING', free: 'OPEN FLOOR', poi: 'POINT OF INFORMATION', 'poi-a': 'ANSWERING', interject: 'FROM THE FLOOR' }[e.kind];
      return 'SPEAKING · ' + SEN(e.side) + (role ? ' / ' + role : '') + (k ? ' · ' + k : '');
    }
    return '';
  }
  function spkHtml(s) {
    const seg = R.seg(s), st = R.step(s);
    if (!seg) return '';
    const clock = clockHtml(s);
    if (s.phase === 'intro') {
      const who = st ? R.who(s, st.seat) : null;
      return '<div class="intro"><span class="mono">SEGMENT ' + pad(s.cursor + 1) + ' / ' + pad(s.plan.length) + '</span><b>' + seg.label + '</b><small>' + seg.en + '</small><p>' + (st && st.seat !== 'host' && who ? esc(who.name) + ' · ' + SZ(st.seat.slice(0, 3)) + R.roleOf(s, st.seat).short + ' · ' : '') + '限時 <span class="mono">' + mmss(seg.t) + '</span></p></div>';
    }
    if (s.phase === 'gen') {
      const p = R.who(s, st.seat), last = spoken(s).slice(-1)[0];
      return '<div class="spk-k"><span class="spk-dot think"></span>PREPARING · ' + SEN(st.side === 'host' ? 'host' : st.seat.slice(0, 3)) + '</div><div class="spk-h"><div><b>' + esc(p ? p.name : '') + '</b><small>正在整理論點…</small></div>' + clock + '</div>' +
        '<div class="spk-wait"><span class="quill-line" aria-hidden="true"><i></i></span><p>' + (s.demo ? '翻開示範稿…' : '正在想怎麼回應' + (last ? '上一段的「' + esc((last.text || '').slice(0, 14)) + '…」' : '這個辯題')) + '</p></div>';
    }
    if (s.phase === 'error') {
      const p = R.who(s, st.seat);
      return '<div class="spk-k err">● NOT DELIVERED</div><div class="spk-h"><div><b>' + esc(p ? p.name : '') + '</b><small>這段發言沒有生成成功</small></div>' + clock + '</div><div class="spk-err" role="alert"><p>' + esc(s.err) + '</p><div class="dc-row2"><button type="button" class="dc-btn" data-a="ch-next">略過這段</button><button type="button" class="dc-btn p" data-a="ch-retry">' + I('replay') + '再試一次</button></div>' + (s.errFix ? '<button type="button" class="dc-link" data-a="goai">調整 AI 設定</button>' : '') + '</div>';
    }
    if (s.phase === 'user') {
      const seat = st.seat, side = seat.slice(0, 3);
      return '<div class="spk-k ' + side + '">● YOUR TURN · ' + SEN(side) + ' / ' + R.roleOf(s, seat).en + '</div><div class="spk-h"><div><b>輪到你了</b><small>' + SZ(side) + R.roleOf(s, seat).short + ' · ' + R.kindZh({ kind: st.kind, seg: st.seg }) + '</small></div>' + clock + '</div>' +
        '<div class="compose"><p class="compose-task">' + esc(userTask(s, st)) + '</p><textarea id="ch-compose" data-in="compose" rows="4" maxlength="600" placeholder="在這裡寫下你的發言，時間到會自動送出">' + esc(s.draft || '') + '</textarea>' +
        '<div class="compose-row"><button type="button" class="dc-btn sm ghost" data-a="ch-uskip">放棄這次</button><button type="button" class="dc-btn sm" data-a="ch-ghost">' + I('wand') + (s.demo ? '帶入示範稿' : '請 AI 代我說') + '</button><button type="button" class="dc-btn sm p" data-a="ch-usend">送出' + I('next') + '</button></div></div>';
    }
    if (s.phase === 'wait' || s.phase === 'between') {
      const nx = s.plan[s.cursor + 1];
      if (E.replay && s.done) return '<div class="intro"><span class="mono">END OF RECORD</span><b>重看結束</b><small>THE RECORD IS CLOSED</small><p><button type="button" class="dc-btn" data-a="rp-exit">回到檔案冊</button></p></div>';
      return '<div class="intro"><span class="mono">' + pad(s.cursor + 1) + ' / ' + pad(s.plan.length) + ' · CONCLUDED</span><b>' + seg.label + ' 結束</b><small>' + (nx ? 'NEXT · ' + nx.label + ' ' + nx.en : '') + '</small>' + (s.phase === 'wait' ? '<p><button type="button" class="dc-btn p" data-a="ch-next">' + (s.role === 'host' ? '請下一段開始' : '下一段') + I('next') + '</button></p>' : '<p class="mono">…</p>') + '</div>';
    }
    const e = E.cur;
    if (!e) return '';
    const p = e.seat === 'user' ? DC.USER : e.kind === 'host' ? R.who(s, 'host') : s.cast[e.who] || DC.person(e.who);
    const role = e.kind === 'host' ? '主持' : e.seat === 'user' ? SZ(e.side) + ' · 你' : SZ(e.side) + (R.roleOf(s, e.mseat || e.seat) || {}).short;
    return '<div class="spk-k ' + e.side + '"><span class="spk-dot"></span><span>' + kicker(s) + '</span></div><div class="spk-h"><div><b>' + esc(p ? p.name : e.name) + '</b><small>' + role + ' · ' + R.kindZh(e) + (e.to && e.kind !== 'free' ? ' → ' + esc((e.to === 'user' ? DC.USER : R.who(s, e.to) || {}).name || '') : '') + '</small></div>' + clock + '</div>' +
      '<div class="spk-body dc-scroll" id="spk-body">' + E.sents.map((x, i) => '<span class="sn" data-i="' + i + '">' + esc(x) + '</span>').join('') + '</div>';
  }
  function userTask(s, st) {
    const to = st.to ? R.who(s, st.to) : null;
    return { question: '質詢：向' + (to ? to.name : '對方') + '提出 2 到 3 個問題，針對對方已經說過的內容。', answer: '答詢：回答' + (to ? to.name : '對方') + '剛才的問題，守住你方立場。', free: '自由辯論：一兩句話，直接回應對方最新的說法。' }[st.kind] ||
      (st.seg.indexOf('const') > 0 ? '立論：提出你方的核心立場與 2 到 3 個論點，每個論點附上理由或例子。' : st.seg.indexOf('close') > 0 ? '結辯：總結整場交鋒，指出對方沒回應的地方，重申你方最強的理由。' : '發言。');
  }
  function clockHtml(s) {
    const seg = R.seg(s);
    if (!seg) return '';
    if (seg.kind === 'free') {
      const st = R.step(s), on = E.cur ? E.cur.side : st ? st.seat.slice(0, 3) : '';
      return '<div class="spk-clock two" aria-label="自由辯論雙方剩餘時間"><span class="aff' + (on === 'aff' ? ' on' : '') + '">' + DC.mark('aff') + '<em class="mono" id="clk-aff">' + mmss(s.fclock.aff) + '</em></span><span class="neg' + (on === 'neg' ? ' on' : '') + '">' + DC.mark('neg') + '<em class="mono" id="clk-neg">' + mmss(s.fclock.neg) + '</em></span></div>';
    }
    if (seg.kind === 'host') return '<div class="spk-clock"><em class="mono" id="clk-one">' + mmss(s.clock) + '</em></div>';
    return '<div class="spk-clock"><em class="mono" id="clk-one">' + mmss(s.clock) + '</em><i class="clk-bar"><i id="clk-bar" style="--p:' + Math.min(1, Math.max(0, s.clock / seg.t)) + '"></i></i></div>';
  }
  function barHtml(s) {
    if (!live()) {
      return '<footer class="ch-bar rp"><button type="button" data-a="rp-prev">' + I('back') + '<span>上一段</span></button><button type="button" class="ch-play" data-a="ch-play" aria-label="' + (E.paused ? '繼續' : '暫停') + '">' + I(E.paused ? 'play' : 'pause') + '</button><button type="button" data-a="rp-seg">' + I('skip') + '<span>下一段</span></button><button type="button" data-a="ch-save">' + I('mark') + '<span>收藏論點</span></button></footer>';
    }
    const play = '<button type="button" class="ch-play' + (E.paused ? ' paused' : '') + '" data-a="ch-play" aria-label="' + (E.paused ? '繼續' : '暫停') + '">' + I(E.paused ? 'play' : 'pause') + '</button>';
    const notes = '<button type="button" data-a="ch-notes">' + I('note') + '<span>筆記</span>' + ((s.notes || '').trim() ? '<i class="ch-dot" aria-hidden="true"></i>' : '') + '</button>';
    const save = '<button type="button" data-a="ch-save">' + I('mark') + '<span>收藏論點</span></button>';
    const seg = R.seg(s), timed = seg && seg.kind !== 'host' && (s.phase === 'deliver' || s.phase === 'gen' || s.phase === 'user');
    if (s.role === 'host') {
      return '<footer class="ch-bar host"><button type="button" data-a="h-next">' + I('skip') + '<span>' + (s.phase === 'wait' ? '下一段' : '下一位') + '</span></button><button type="button" data-a="h-remind"' + (timed ? '' : ' disabled') + '>' + I('bell') + '<span>提醒時間</span></button>' + play +
        '<button type="button" data-a="h-ext"' + (timed ? '' : ' disabled') + '>' + I('clock') + '<span>延長 30 秒</span></button>' + notes + '</footer>';
    }
    if (s.role === 'judge') return '<footer class="ch-bar"><button type="button" data-a="chtab" data-v="jrec">' + I('gavel') + '<span>評審紀錄</span></button>' + save + play + '<button type="button" data-a="chtab" data-v="atlas">' + I('target') + '<span>論證地圖</span></button>' + notes + '</footer>';
    if (s.role === 'recorder') return '<footer class="ch-bar"><button type="button" data-a="chtab" data-v="script">' + I('quill') + '<span>整理逐字稿</span></button>' + save + play + '<button type="button" data-a="chtab" data-v="atlas">' + I('target') + '<span>論證地圖</span></button>' + notes + '</footer>';
    const us = R.userSeat(s);
    return '<footer class="ch-bar"><button type="button" data-a="ch-speak">' + I('quill') + '<span>' + (us ? '發言' : '加入發言') + '</span></button><button type="button" data-a="ch-poi"' + (s.phase !== 'user' ? '' : ' disabled') + '>' + I('hand') + '<span>申請質詢</span></button>' + play + save + notes + '</footer>';
  }
  // 每一格：計時、目前那一句、字幕
  function paintTickNow() {
    const s = sess();
    if (!s) return;
    d3Tick(s);
    const seg = R.seg(s);
    const one = $('#clk-one'); if (one) { one.textContent = mmss(s.clock); one.classList.toggle('low', s.clock <= 30 && seg && seg.t >= 90); }
    const ca = $('#clk-aff'); if (ca) ca.textContent = mmss(s.fclock.aff);
    const cn = $('#clk-neg'); if (cn) cn.textContent = mmss(s.fclock.neg);
    const bar = $('#clk-bar'); if (bar && seg) bar.style.setProperty('--p', Math.min(1, Math.max(0, s.clock / seg.t)));
    const rc = $('#rail-cur'); if (rc && seg) rc.style.setProperty('--p', segProgress(s));
    if (!E.cur || s.phase !== 'deliver' && !(E.replay && s.phase === 'deliver')) { if (s.phase !== 'deliver') { const cap = $('#st-cap'); if (cap && cap.textContent) { cap.textContent = ''; cap.classList.remove('on'); } } return; }
    const idx = shownIdx();
    if (idx === E.sIdx) return;
    E.sIdx = idx;
    const line = E.sents[idx] || '';
    $$('#spk-body .sn').forEach((el, i) => { el.className = 'sn' + (i < idx ? ' past' : i === idx ? ' now' : ''); });
    const now = $('#spk-body .sn.now');
    if (now) { const b = $('#spk-body'); const top = now.offsetTop - b.offsetTop; if (top + now.offsetHeight > b.scrollTop + b.clientHeight - 8 || top < b.scrollTop) b.scrollTo({ top: Math.max(0, top - 24), behavior: DC.reduced() ? 'auto' : 'smooth' }); }
    const cap = $('#st-cap'); if (cap) { cap.textContent = DC.prefs.subs ? line : ''; cap.classList.toggle('on', !!(DC.prefs.subs && line)); }
    const fq = $('#focus-q'); if (fq) fq.textContent = line;
    const ft = $('#focus-t'); if (ft) $$('.sn', ft).forEach((el, i) => { el.className = 'sn' + (i < idx ? ' past' : i === idx ? ' now' : ''); });
    const lq = $('#listen-q'); if (lq) lq.textContent = DC.prefs.subs ? line : '';
  }
  function shownIdx() { let idx = 0; for (let i = 0; i < E.cum.length; i++) { if (E.shown >= (i ? E.cum[i - 1] : 0)) idx = i; } return idx; }
  function segProgress(s) {
    const seg = R.seg(s);
    if (!seg) return 0;
    if (s.phase === 'between' || s.phase === 'wait') return 1;
    return Math.min(1, s.si / Math.max(1, s.steps.length) + (E.cum.length ? Math.min(1, E.shown / E.cum[E.cum.length - 1]) / Math.max(1, s.steps.length) : 0));
  }
  function focusHtml(s) {
    const e = E.cur || spoken(s).slice(-1)[0];
    const seg = R.seg(s) || s.plan[0] || { label: '開場', en: 'OPENING', t: 60 };
    if (!e) {
      // 還沒有人發言：開場卡（這一段、辯題、下一位）
      const st = R.step(s) || { seat: 'host' }, who = R.who(s, st.seat);
      const role = st.seat === 'host' ? '主持' : SZ(st.seat.slice(0, 3)) + (R.roleOf(s, st.seat) || {}).short;
      return '<div class="focus host empty"><div class="focus-por"><span class="fp-arch">' + I('gavel') + '</span></div><div class="focus-k">AWAITING THE FLOOR · ' + seg.en + '</div><b class="focus-n">' + seg.label + '</b><small>SEGMENT ' + pad(Math.max(1, s.cursor + 1)) + ' / ' + pad(s.plan.length) + '</small>' + clockHtml(s) +
        '<p class="focus-mot">「' + DC.tw(s.motion.title) + '」</p>' + (who ? '<div class="focus-next">' + DC.face(who, 36) + '<span><small>第一位發言</small><b>' + esc(who.name) + ' · ' + role + '</b></span></div>' : '') + '</div>';
    }
    const seat = e.mseat || e.seat;
    const p = e.seat === 'user' ? DC.USER : e.kind === 'host' ? R.who(s, 'host') : s.cast[e.who] || DC.person(e.who);
    const side = e.side;
    let h = '<div class="focus ' + side + '"><div class="focus-por">' + (p ? DC.face(p, 104) : '') + '</div><div class="focus-k">' + (E.cur ? '● SPEAKING · ' : 'LAST SPOKE · ') + SEN(side) + '</div><b class="focus-n">' + esc(p ? p.name : '') + '</b><small>' + (e.kind === 'host' ? '主持' : SZ(side) + (seat && seat !== 'user' ? (R.roleOf(s, seat) || {}).short : ' · 你')) + ' · ' + R.kindZh(e) + '</small>' + clockHtml(s);
    if (DC.prefs.subs) h += '<blockquote class="focus-q" id="focus-q">' + esc(E.cur ? E.sents[shownIdx()] || '' : DC.sentences(e.text).slice(-1)[0] || '') + '</blockquote>';
    else { const nx = s.plan[s.cursor + 1]; h += '<div class="focus-info"><span class="mono">SEGMENT ' + pad(s.cursor + 1) + ' / ' + pad(s.plan.length) + '</span><b>' + seg.label + '</b><small>' + (nx ? '下一段：' + nx.label : '最後一段') + '</small></div>'; }
    h += '<div class="focus-t dc-scroll" id="focus-t">' + (E.cur ? E.sents : DC.sentences(e.text)).filter((x) => x !== '\n').map((x) => '<span class="sn' + (E.cur ? '' : ' past') + '">' + esc(x) + '</span>').join('') + '</div></div>';
    return h;
  }
  function listenHtml(s) {
    const e = E.cur || spoken(s).slice(-1)[0];
    const p = !e ? null : e.seat === 'user' ? DC.USER : e.kind === 'host' ? R.who(s, 'host') : s.cast[e.who] || DC.person(e.who);
    return '<div class="listen ' + (e ? e.side : '') + '"><span class="mono listen-k">' + (DC.prefs.subs ? 'SUBTITLES' : 'AUDIO ONLY') + ' · ' + ((R.seg(s) || {}).en || '') + '</span><div class="listen-who">' + (p ? DC.face(p, 44) : '') + '<b>' + esc(p ? p.name : '還沒有人發言') + '</b><small>' + (e ? SZ(e.side) : '') + '</small></div>' +
      '<div class="listen-wave' + (E.cur && !E.paused ? ' on' : '') + '" aria-hidden="true">' + Array.from({ length: 21 }, (_, i) => '<i style="--d:' + ((i * 37) % 11) / 10 + 's"></i>').join('') + '</div>' +
      (DC.prefs.subs ? '<p class="listen-q" id="listen-q" aria-live="polite">' + esc(E.cur ? E.sents[shownIdx()] || '' : '') + '</p>' : '<p class="listen-tip">純語音模式：字幕已關。' + (s.rules.tts ? '' : '朗讀目前是關的，在右上角設定裡打開「朗讀發言」就能只聽不看。') + '</p>') +
      clockHtml(s) + '</div>';
  }

  // ---------- 對照、逐字、地圖（檔案館也用） ----------
  function splitHtml(s, entries) {
    const cs = R.claims(s, entries), hit = {};
    cs.forEach((c) => { if (c.type === 'rebuttal' && c.target) hit[c.target] = (hit[c.target] || 0) + 1; });
    const col = (side) => { const xs = cs.filter((c) => c.side === side); return '<div class="sp-col ' + side + '"><div class="sp-h">' + DC.mark(side) + SZ(side) + '<small>' + esc(side === 'aff' ? s.motion.affShort : s.motion.negShort) + '</small></div>' + (xs.length ? xs.map((c) => '<button type="button" class="sp-c t-' + c.type + '" data-a="node" data-id="' + c.id + '"><span class="mono">' + c.id + (c.target ? ' → ' + c.target : '') + '</span><b>' + esc(c.text) + '</b><small>' + esc(c.name) + (c.type === 'claim' && !hit[c.id] && cs.some((x) => x.side !== side) ? ' · <em>對方未回應</em>' : hit[c.id] ? ' · 被回應 ' + hit[c.id] + ' 次' : '') + '</small></button>').join('') : '<p class="dc-empty sm">還沒有主張</p>') + '</div>'; };
    return '<div class="split">' + col('aff') + col('neg') + '</div>';
  }
  DC.splitHtml = splitHtml;
  function scriptHtml(s, entries, isLive, opts) {
    opts = opts || {};
    if (!entries.length) return '<p class="dc-empty">逐字稿會在第一段發言後出現。</p>';
    let h = '<div class="script">', seg = -1;
    entries.forEach((e) => {
      if (e.segIx !== seg) {
        seg = e.segIx; const p = s.plan[seg] || {};
        h += '<div class="sc-seg"><span class="mono">' + pad(seg + 1) + '</span><b>' + (p.label || '') + '</b><small>' + (p.en || '') + '</small>' + (opts.replay ? '<button type="button" class="sc-rp" data-a="rp-from" data-seg="' + seg + '" aria-label="從「' + (p.label || '') + '」開始重看">' + I('replay') + '從這段重看</button>' : '') + '</div>';
      }
      if (e.skipped) { h += '<p class="sc-pass ' + e.side + '">' + DC.mark(e.side) + (e.seat === 'user' ? '你' : esc(e.name)) + (e.pass === 'timeout' ? '：時間到，沒有發言' : '放棄了這次發言') + '</p>'; return; }
      const cur = isLive && E.cur === e, debater = e.side === 'aff' || e.side === 'neg';
      const tools = !debater ? '' : opts.rec
        ? '<button type="button" class="sc-tool' + (e.hl ? ' on' : '') + '" data-a="rec-hl" data-id="' + e.id + '" aria-pressed="' + !!e.hl + '" aria-label="標記重點">' + I('star') + '</button><button type="button" class="sc-tool" data-a="rec-claim" data-id="' + e.id + '" aria-label="把這段整理成論點">' + I('plus') + '</button>'
        : '<button type="button" class="sc-mark" data-a="save-entry" data-id="' + e.id + '" aria-label="收藏這段的論點">' + I('mark') + '</button>';
      h += '<article class="sc-e ' + e.side + (cur ? ' cur' : '') + (e.hl ? ' hl' : '') + '"><header>' + (debater ? DC.mark(e.side) : '<span class="dc-mk host"></span>') + '<b>' + esc(R.label(s, e)) + '</b><small>' + R.kindZh(e) + (e.overtime ? ' · <em>超時</em>' : '') + (e.hl ? ' · <em>重點</em>' : '') + '</small>' + tools + '</header><p>' + esc(cur ? E.sents.slice(0, shownIdx() + 1).join('') : e.text) + '</p>' +
        ((e.claims || []).length ? '<div class="sc-cl">' + e.claims.map((c) => '<span class="mono">' + c.id + '</span>' + esc(c.text)).join('<i>·</i>') + '</div>' : '') + '</article>';
    });
    return h + '</div>';
  }
  DC.scriptHtml = scriptHtml;

  // 論證地圖：兩欄各自緊密排列；反駁盡量排在它反駁的目標旁邊；箭頭落點沿目標邊緣平均分配。
  // 預設只畫淡線，點一個節點才把它的來龍去脈加深。超過 10 個節點就依段落分組，跨段的關係改標「→ N1」。
  let atlSeq = 0;
  DC.atlFocus = null;
  DC.atlasHtml = function (s, entries, opts) {
    entries = entries || s.entries;
    const cs = R.claims(s, entries);
    const Wd = (opts && opts.w) || 358;
    if (!cs.length) return '<div class="atlas" data-w="' + Wd + '"><p class="dc-empty">論證地圖會隨著發言長出來：每個主張是一個節點，反駁與支持會連成線。</p></div>';
    const mg = 10, gap = Wd < 340 ? 34 : 46, colW = Math.floor((Wd - mg * 2 - gap) / 2), xA = mg, xN = Wd - mg - colW;
    const cpl = Math.max(6, Math.floor((colW - 23) / 13));
    const nh = (c) => 32 + Math.min(3, Math.max(1, Math.ceil(c.text.length / cpl))) * 18;
    // 分組依「階段」而不是單一段落：立論、質詢、自由辯論、結辯各一組，兩方同組並排，才不會一邊空著
    const grouped = cs.length > 10, segOf = {};
    entries.forEach((e) => { segOf[e.id] = e.segIx; });
    const phase = (c) => { const p = (s.plan || [])[segOf[c.eid]]; return p ? p.key.replace(/^(aff|neg)_/, '') : 'x'; };
    const groups = [];
    cs.forEach((c) => { const k = grouped ? phase(c) : 0; let g = groups[groups.length - 1]; if (!g || g.k !== k) { g = { k, items: [] }; groups.push(g); } g.items.push(c); });
    const pos = {}, bands = [];
    let y = 30;
    groups.forEach((g) => {
      if (grouped) { bands.push({ y, k: g.k }); y += 34; }
      const col = { aff: y, neg: y };
      g.items.forEach((c) => {
        const h = nh(c), t = c.target && pos[c.target];
        let want = col[c.side];
        if (t && t.g === g.k && t.c.side !== c.side) want = Math.max(want, t.y);
        pos[c.id] = { x: c.side === 'aff' ? xA : xN, y: want, h, c, g: g.k };
        col[c.side] = want + h + 10;
      });
      y = Math.max(col.aff, col.neg) + (grouped ? 8 : 0);
    });
    const H = y + 4, u = 'at' + (++atlSeq);
    // 聚焦：它反駁／支持的上游一路往上，以及回應它的下游一路往下
    const F = DC.atlFocus && pos[DC.atlFocus] ? DC.atlFocus : null, lit = {};
    if (F) {
      let k = F; while (k && pos[k] && !lit[k]) { lit[k] = 1; k = pos[k].c.target; }
      const q = [F];
      while (q.length) { const id = q.shift(); cs.forEach((c) => { if (c.target === id && !lit[c.id]) { lit[c.id] = 1; q.push(c.id); } }); }
    }
    const inc = {}, edges = [];
    cs.forEach((c) => {
      const a = pos[c.id], b = c.target && pos[c.target];
      if (!b || a.g !== b.g) return;
      edges.push(c);
      if (c.side !== b.c.side) (inc[c.target] = inc[c.target] || []).push(c.id);
    });
    let svg = '<svg class="atl-svg" width="' + Wd + '" height="' + H + '" viewBox="0 0 ' + Wd + ' ' + H + '" aria-hidden="true"><defs>' +
      ['aff', 'neg'].map((sd) => '<marker id="' + u + sd + '" viewBox="0 0 8 8" refX="7" refY="4" markerWidth="6" markerHeight="6" orient="auto"><path d="M0 0L8 4 0 8z" class="ar-' + sd + '"/></marker>').join('') + '</defs>' +
      '<path class="atl-spine" d="M' + Wd / 2 + ' 24V' + H + '"/>';
    const lanes = { aff: 0, neg: 0 };
    edges.forEach((c) => {
      const a = pos[c.id], b = pos[c.target], on = F && lit[c.id] && lit[c.target];
      const cls = 'ed ' + c.side + (c.side === b.c.side ? ' sup' : ' reb') + (on ? ' hl' : '');
      if (c.side === b.c.side) {
        const off = 4 + (lanes[c.side]++ % 3) * 3, ox = c.side === 'aff' ? xA : xN + colW, bx = c.side === 'aff' ? ox - off : ox + off;
        const y1 = b.y + b.h - 10, y2 = a.y + 12;
        svg += '<path class="' + cls + '" d="M' + ox + ' ' + y1 + 'C' + bx + ' ' + y1 + ' ' + bx + ' ' + y2 + ' ' + ox + ' ' + y2 + '"/><circle class="' + cls + ' dot" cx="' + ox + '" cy="' + y2 + '" r="1.8"/>';
      } else {
        const list = inc[c.target], j = list.indexOf(c.id), n = list.length;
        const x1 = c.side === 'aff' ? xA + colW : xN, x2 = c.side === 'aff' ? xN - 1 : xA + colW + 1;
        const y1 = a.y + Math.min(a.h / 2, 24), y2 = b.y + Math.round(b.h * (j + 1) / (n + 1)), mx = (x1 + x2) / 2;
        svg += '<path class="' + cls + '" marker-end="url(#' + u + c.side + ')" d="M' + x1 + ' ' + y1 + 'C' + mx + ' ' + y1 + ' ' + mx + ' ' + y2 + ' ' + x2 + ' ' + y2 + '"/>';
      }
    });
    svg += '</svg>';
    const TY = { claim: '主張', rebuttal: '反駁', support: '支持' };
    let h = '<div class="atlas' + (F ? ' focusing' : '') + '" data-w="' + Wd + '"><div class="atl-legend"><span>' + DC.mark('aff') + '正方</span><span>' + DC.mark('neg') + '反方</span><span><i class="lg-sup"></i>支持</span><span><i class="lg-reb"></i>反駁</span>' + (grouped ? '<span class="atl-g">依段落分組</span>' : '') + '</div>';
    h += F ? '<div class="atl-focus"><span><b class="mono">' + F + '</b> 的來龍去脈</span><button type="button" data-a="node" data-id="' + F + '">看原話</button><button type="button" data-a="atl-clear" aria-label="取消聚焦">' + I('close') + '</button></div>'
      : '<p class="atl-hint">點一個節點，看它的來龍去脈；再點一次看原話與回應。' + (grouped ? '跨段的關係標成「→ N1」。' : '') + '</p>';
    h += '<div class="atl-canvas" data-a="atl-clear" style="width:' + Wd + 'px;height:' + H + 'px"><div class="atl-cols"><span class="aff" style="left:' + xA + 'px;width:' + colW + 'px">AFFIRMATIVE</span><span class="neg" style="left:' + xN + 'px;width:' + colW + 'px">NEGATIVE</span></div>' + svg;
    const PH = { const: ['立論', 'CONSTRUCTIVE'], cx: ['質詢', 'CROSS-EXAMINATION'], free: ['自由辯論', 'OPEN FLOOR'], close: ['結辯', 'CLOSING'], swap: ['中場反轉', 'REVERSAL'], open: ['開場', 'OPENING'], end: ['閉幕', 'ADJOURNMENT'] };
    bands.forEach((b, i) => { const p = PH[b.k] || ['', '']; h += '<div class="atl-band" style="top:' + b.y + 'px"><span class="mono">' + ['I', 'II', 'III', 'IV', 'V', 'VI', 'VII'][i] + '</span><b>' + p[0] + '</b><small>' + p[1] + '</small><i></i></div>'; });
    cs.forEach((c) => {
      const p = pos[c.id], t = c.target ? pos[c.target] : null, cross = t && t.g !== p.g;
      const cls = 'an ' + c.side + ' t-' + c.type + (F ? (lit[c.id] ? ' hl' : ' dim') : '') + (F === c.id ? ' on' : '');
      h += '<button type="button" class="' + cls + '" style="left:' + p.x + 'px;top:' + p.y + 'px;width:' + colW + 'px;height:' + p.h + 'px" data-a="anode" data-id="' + c.id + '" aria-label="' + c.id + ' ' + TY[c.type] + (c.target ? '，回應 ' + c.target : '') + '：' + esc(c.text) + '"><span class="an-k"><b class="mono">' + c.id + '</b>' + TY[c.type] +
        (c.target ? (cross ? '<em class="an-x mono">→ ' + c.target + '</em>' : '<span class="mono an-t">→ ' + c.target + '</span>') : '') + (c.by === 'recorder' ? '<i class="an-by">記錄員</i>' : '') + '</span><b>' + esc(c.text) + '</b></button>';
    });
    return h + '</div></div>';
  };
  function atlasRepaint(el) {
    const box = el && el.closest('.atlas');
    const s = DC.ui.view === 'volume' ? DC.volS : sess();
    if (!box || !s) return;
    const pane = box.closest('.dc-scroll'), y = pane ? pane.scrollTop : 0;
    box.outerHTML = DC.atlasHtml(s, s.entries, { w: +box.dataset.w || 358 });
    if (pane) pane.scrollTop = y;
  }
  A.anode = (el) => {
    const id = el.dataset.id;
    if (DC.atlFocus === id) { A.node(el); return; }
    DC.atlFocus = id;
    atlasRepaint(el);
  };
  A['atl-clear'] = (el, ev) => { if (ev && ev.target.closest && ev.target.closest('.an')) return; if (!DC.atlFocus) return; DC.atlFocus = null; atlasRepaint(el); };
  A.node = (el) => {
    const s = DC.ui.view === 'volume' ? DC.volS : sess();
    if (!s) return;
    const cs = R.claims(s), c = cs.filter((x) => x.id === el.dataset.id)[0];
    if (!c) return;
    const tgt = c.target ? cs.filter((x) => x.id === c.target)[0] : null, resp = cs.filter((x) => x.target === c.id);
    const e = s.entries.filter((x) => x.id === c.eid)[0];
    const TY = { claim: '主張 CLAIM', rebuttal: '反駁 REBUTTAL', support: '支持 SUPPORT' };
    let h = DC.sheetHead(c.id + ' · ' + TY[c.type], esc(c.name) + '・' + SZ(c.side)) + '<div class="dc-sbody"><p class="node-t ' + c.side + '">' + DC.mark(c.side) + esc(c.text) + '</p>';
    if (tgt) h += '<p class="node-rel">' + (c.type === 'rebuttal' ? '反駁' : '支持') + '　<span class="mono">' + tgt.id + '</span> ' + esc(tgt.text) + '（' + esc(tgt.name) + '）</p>';
    if (resp.length) h += '<div class="node-resp"><small>其他人怎麼回應它</small>' + resp.map((r) => '<p>' + DC.mark(r.side) + '<span class="mono">' + r.id + '</span> ' + esc(r.text) + '（' + esc(r.name) + '）</p>').join('') + '</div>';
    if (e) h += '<blockquote class="node-src">' + esc(e.text.length > 220 ? e.text.slice(0, 220) + '…' : e.text) + '</blockquote>';
    h += '<div class="dc-row2"><button type="button" class="dc-btn" data-a="save-claim" data-id="' + c.id + '">' + I('mark') + '收藏論點</button><button type="button" class="dc-btn" data-a="branch" data-id="' + c.id + '">' + I('plus') + '以此開新辯題</button></div></div>';
    DC.sheet(h);
  };
  function saveItem(s, text, name, side) {
    const it = { id: DC.uid('k'), text: String(text).trim().slice(0, 200), name, side, motion: s.motion.title, sid: s.id, no: s.no, at: Date.now() };
    if (!it.text) return;
    DC.store.addSaved(it);
    if (!s.replay && s === DC.S) { s.saved = s.saved || []; s.saved.push(it); DC.saveS(); }
    DC.toast('已收藏論點：「' + it.text.slice(0, 18) + (it.text.length > 18 ? '…' : '') + '」');
  }
  A['save-claim'] = (el) => {
    const s = DC.ui.view === 'volume' ? DC.volS : sess();
    const c = R.claims(s).filter((x) => x.id === el.dataset.id)[0];
    if (c) saveItem(s, c.text, c.name, c.side);
    DC.closeSheet();
  };
  A['save-entry'] = (el) => {
    const s = DC.ui.view === 'volume' ? DC.volS : sess();
    const e = s.entries.filter((x) => x.id === el.dataset.id)[0];
    if (e) saveItem(s, (e.claims && e.claims[0] && e.claims[0].text) || DC.sentences(e.text)[0], e.name, e.side);
  };
  A.branch = (el) => {
    const s = DC.ui.view === 'volume' ? DC.volS : sess();
    const c = R.claims(s).filter((x) => x.id === el.dataset.id)[0];
    if (!c) return;
    const title = '「' + c.text.replace(/[。！？!?]$/, '') + '」這個說法成立嗎？';
    const list = DC.store.custom();
    list.unshift({ id: 'CUSTOM_' + Date.now().toString(36).toUpperCase(), custom: true, title, aff: '這個說法成立', neg: '這個說法不成立', affShort: '成立', negShort: '不成立', category: 'custom', difficulty: 3, estimatedMinutes: 15, recommendedPlayers: [2, 4, 6], from: { sid: s.id, claim: c.id }, at: Date.now() });
    DC.store.saveCustom(list.slice(0, 200));
    DC.closeSheet();
    DC.toast('已加入自訂辯題：' + (title.length > 18 ? title.slice(0, 17) + '…' : title) + '（題庫 → 自訂）');
  };

  // ---------- 評審紀錄（你的身分是評審時，辯論中的第七個視角） ----------
  function jrecHtml(s) {
    const J = s.jrec || (s.jrec = { segs: {}, pick: null, note: '' });
    const stage = s.plan.filter((p, i) => p.kind !== 'host' && i <= s.cursor).length;
    let h = '<div class="jrec"><div class="jr-head"><small class="mono">JUDGE’S NOTEBOOK</small><b>評審紀錄 · 第' + ZH(Math.max(1, stage)) + '階段</b><p>每段給雙方 1–5 分，寫一行評語。只有你看得到；賽後會和評審團的報告並列，但不計入評審團票數。</p></div>';
    s.plan.forEach((p, i) => {
      if (p.kind === 'host') return;
      const r = J.segs[i] || {}, st = i < s.cursor ? 'done' : i === s.cursor ? 'cur' : 'todo';
      h += '<section class="jr-seg ' + st + '"><header><span class="mono">' + pad(i + 1) + '</span><b>' + p.label + '</b><small>' + (st === 'cur' ? '● 進行中' : st === 'done' ? '已結束' : '尚未開始') + '</small></header>';
      if (st !== 'todo') {
        h += ['aff', 'neg'].map((side) => '<div class="jr-row ' + side + '"><span>' + DC.mark(side) + SZ(side) + '</span><div class="jr-dots" role="radiogroup" aria-label="' + p.label + '：' + SZ(side) + '分數">' + [1, 2, 3, 4, 5].map((n) => '<button type="button" role="radio" aria-checked="' + (r[side] === n) + '"' + ((r[side] || 0) >= n ? ' class="on"' : '') + ' data-a="jr-score" data-i="' + i + '" data-side="' + side + '" data-v="' + n + '" aria-label="' + n + ' 分"><i></i></button>').join('') + '</div><em class="mono">' + (r[side] || '–') + '</em></div>').join('') +
          '<input class="jr-note" type="text" maxlength="60" data-in="jr-note" data-i="' + i + '" value="' + esc(r.note || '') + '" placeholder="一行評語：這段哪一方更有說服力？" aria-label="' + p.label + '評語">';
      }
      h += '</section>';
    });
    return h + '</div>';
  }
  A['jr-score'] = (el) => {
    const s = DC.S;
    if (!s) return;
    if (!s.jrec) s.jrec = { segs: {}, pick: null, note: '' };
    const i = +el.dataset.i, side = el.dataset.side, v = +el.dataset.v;
    const r = (s.jrec.segs[i] = Object.assign({}, s.jrec.segs[i]));
    r[side] = r[side] === v ? 0 : v;
    DC.saveS();
    const row = el.closest('.jr-row');
    if (row) { $$('button', row).forEach((b) => { const n = +b.dataset.v; b.classList.toggle('on', n <= r[side]); b.setAttribute('aria-checked', n === r[side]); }); const em = row.querySelector('em'); if (em) em.textContent = r[side] || '–'; }
  };
  A['jr-pick'] = (el) => { const s = DC.S; if (!s || !s.jrec) return; s.jrec.pick = s.jrec.pick === el.dataset.v ? null : el.dataset.v; DC.saveS(); $$('[data-a="jr-pick"]').forEach((b) => b.setAttribute('aria-checked', b.dataset.v === s.jrec.pick)); };

  // ---------- 記錄員：標記重點、整理成論點 ----------
  let recE = null, recT = '';
  A['rec-hl'] = (el) => {
    const s = DC.S, on = R.toggleHl(s, el.dataset.id);
    el.classList.toggle('on', on); el.setAttribute('aria-pressed', on);
    const art = el.closest('.sc-e'); if (art) art.classList.toggle('hl', on);
    DC.toast(on ? '已標記為重點：匯出的逐字稿會加上 ★' : '已取消標記');
  };
  A['rec-claim'] = (el) => {
    const s = DC.S, e = s.entries.filter((x) => x.id === el.dataset.id)[0];
    if (!e) return;
    recE = e.id; recT = '';
    const used = (e.claims || []).map((c) => c.text.slice(0, 6));
    const ss = DC.sentences(e.text).filter((x) => x !== '\n' && x.length >= 6 && !/^謝謝/.test(x));
    const sug = ss.filter((x) => !used.some((u) => x.indexOf(u) >= 0))[0] || ss[0] || '';
    const opp = R.claims(s).filter((c) => c.side !== e.side).slice(-4);
    DC.sheet(DC.sheetHead('RECORDER · 整理論點', '把這段整理成一個論點') + '<div class="dc-sbody"><p class="dc-p">' + DC.sideTag(e.side) + esc(e.name) + ' · ' + R.kindZh(e) + '。改成一句 20 字左右的主張，就會出現在論證地圖上。</p><textarea class="dc-ta" rows="3" maxlength="40" id="rec-ta" aria-label="論點">' + esc(sug.replace(/[。！？!?；;]+$/, '').slice(0, 40)) + '</textarea>' +
      (opp.length ? '<div class="pg-secT rec-t"><span>它反駁對方哪一點？（可不選）</span><span class="mono">TARGET</span></div><div class="dc-chips">' + opp.map((c) => '<button type="button" role="radio" class="dc-chip ' + c.side + '" aria-checked="false" data-a="rec-tgt" data-v="' + c.id + '"><span class="mono">' + c.id + '</span>&nbsp;' + esc(c.text.length > 10 ? c.text.slice(0, 10) + '…' : c.text) + '</button>').join('') + '</div>' : '') +
      '<button type="button" class="dc-btn p wide" data-a="rec-claim-ok">' + I('plus') + '加進論證地圖</button></div>');
  };
  A['rec-tgt'] = (el) => { recT = recT === el.dataset.v ? '' : el.dataset.v; $$('[data-a="rec-tgt"]').forEach((b) => b.setAttribute('aria-checked', b.dataset.v === recT)); };
  A['rec-claim-ok'] = () => {
    const s = DC.S, ta = $('#rec-ta'), c = R.addClaim(s, recE, ta ? ta.value : '', recT);
    if (!c) { DC.toast('寫一句話當作論點'); return; }
    DC.closeSheet(); DC.toast('已加進論證地圖：' + c.id); paintFrame();
  };

  // ---------- 辯論場的按鈕 ----------
  A.chtab = (el) => {
    const s = sess(); if (!s) return;
    DC.ui.chTab = el.dataset.v; DC.store.write(DC.store.KEY.ui, DC.ui);
    $$('.ch-tabs [data-a="chtab"]').forEach((b) => b.setAttribute('aria-selected', b.dataset.v === DC.ui.chTab));
    const m = $('#ch-main'); if (m) { m.dataset.tab = DC.ui.chTab; m.innerHTML = mainHtml(s, DC.ui.chTab); }
    E.sIdx = -2; paintFrame(); d3Sync();
    if (DC.ui.chTab === 'script') { const p = $('#script'); if (p) p.scrollTop = p.scrollHeight; }
    if (DC.ui.chTab === 'jrec') { const c = $('.jr-seg.cur'); if (c) c.scrollIntoView({ block: 'center' }); }
  };
  A['ch-play'] = () => { R.pause(!E.paused); paintFrame(); if (!E.paused) DC.snd.unlock(); };
  // 略過：防連點；輪到你時先問一聲，草稿會留著
  let nextAt = 0;
  A['ch-next'] = () => {
    const s = DC.S; if (!s) return;
    const now = Date.now(); if (now - nextAt < 650) return; nextAt = now;
    if (s.phase === 'user') {
      DC.ask('SKIP YOUR TURN', '放棄這次發言？', '略過的話，這一段會記成「你放棄了這次發言」，不會進入評分' + ((s.draft || '').trim() ? '；你寫的內容會留在草稿裡' : '') + '。', '放棄這次發言', () => { R.passUser(s, false); paintFrame(); }, true);
      return;
    }
    R.next(s); paintFrame();
  };
  A['ch-retry'] = () => { R.retry(DC.S); paintFrame(); };
  A['ch-usend'] = () => { const s = DC.S, ta = $('#ch-compose'); if (!ta || !ta.value.trim()) { DC.toast('先寫幾句話再送出'); return; } R.submitUser(s, ta.value, false); s.draft = ''; DC.saveS(); };
  A['ch-uskip'] = () => { const s = DC.S; R.passUser(s, false); paintFrame(); DC.toast((s.draft || '').trim() ? '已放棄這次發言；草稿還留著' : '已放棄這次發言'); };
  A['ch-ghost'] = async (el) => {
    const s = DC.S, label = s.demo ? '帶入示範稿' : '請 AI 代我說';
    el.disabled = true; el.textContent = s.demo ? '翻稿中…' : '代筆中…';
    try { const t = await R.ghostUser(s); const ta = $('#ch-compose'); if (ta && t) { ta.value = t; s.draft = t; DC.saveS(); } }
    catch (e) { DC.toast('沒有寫出來：' + ((e && e.message) || '')); }
    el.disabled = false; el.innerHTML = I('wand') + label;
  };
  // 申請質詢只能問對方：目前發言的是你的隊友，就改問對方最近一位發言者
  function targetForPoi(s) {
    const us = R.userSide(s);
    const ok = (seat) => !!seat && seat !== 'host' && seat !== 'user' && !!s.seats[seat] && s.seats[seat] !== 'user' && (!us || seat.slice(0, 3) !== us);
    const cur = E.cur && E.cur.kind !== 'host' && E.cur.seat !== 'user' ? E.cur.mseat || E.cur.seat : null;
    if (ok(cur)) return cur;
    const st = R.step(s);
    if (st && s.phase === 'gen' && ok(st.seat)) return st.seat;
    for (let i = s.entries.length - 1; i >= 0; i--) { const e = s.entries[i]; if (e.kind !== 'host' && e.seat !== 'user' && ok(e.mseat)) return e.mseat; }
    return us ? R.debaterKeys(s).filter((k) => k.slice(0, 3) !== us)[0] || null : null;
  }
  A['ch-poi'] = () => {
    const s = DC.S;
    if (!s || s.stage !== 'chamber') return;
    const t = targetForPoi(s);
    if (!t) { DC.toast('現在還沒有辯手發言，等第一位辯手開口再申請'); return; }
    const p = R.who(s, t), cur = E.cur && (E.cur.mseat || E.cur.seat), mate = cur && cur !== t && cur !== 'host' && R.userSide(s) && cur.slice(0, 3) === R.userSide(s);
    DC.sheet(DC.sheetHead('POINT OF INFORMATION', '申請質詢') + '<div class="dc-sbody"><p class="dc-p">' + (mate ? '現在發言的是你的隊友；質詢只能問對方，所以這題會問' : '向') + ' ' + DC.sideTag(t.slice(0, 3)) + '<b>' + esc(p.name) + '</b>（' + R.roleOf(s, t).short + '）提問。目前這段說完之後，TA 會停下來回答你。</p><textarea class="dc-ta" rows="4" maxlength="200" id="poi-ta" placeholder="例如：您說熱水會把粉沖散，那碗底沉著的那層呢？"></textarea><button type="button" class="dc-btn p wide" data-a="poi-send" data-to="' + t + '">' + I('hand') + '送出質詢</button></div>');
    setTimeout(() => { const ta = $('#poi-ta'); if (ta) ta.focus(); }, 320);
  };
  A['poi-send'] = (el) => {
    const s = DC.S, ta = $('#poi-ta'), text = ta ? ta.value.trim() : '';
    if (!text) { DC.toast('寫下你的問題'); return; }
    R.enqueue(s, { type: 'poi', text, to: el.dataset.to, side: R.userSide(s) || 'audience' });
    DC.closeSheet();
    DC.toast('已登記質詢：' + R.who(s, el.dataset.to).name + '說完這段就回答你');
    paintFrame();
  };
  A['ch-speak'] = () => {
    const s = DC.S;
    if (!s || s.stage !== 'chamber') return;
    const seat = R.userSeat(s), us = R.userSide(s);
    if (s.phase === 'user') { const ta = $('#ch-compose'); if (ta) ta.focus(); return; }
    const pick = seat ? '<p class="dc-p">你是' + DC.sideTag(us) + R.roleOf(s, seat).short + '。這段話會排在目前發言之後，對方接下來的發言會回應你。</p>' :
      '<p class="dc-p">選一方加入，你的發言會進入逐字稿與論證地圖，接下來的辯手會回應你。</p><div class="dc-chips" role="radiogroup" aria-label="加入哪一方">' + ['aff', 'neg'].map((x) => '<button type="button" role="radio" class="dc-chip ' + x + '" aria-checked="' + ((DC.ui.joinSide || us || 'aff') === x) + '" data-a="join-side" data-v="' + x + '">' + DC.mark(x) + '加入' + SZ(x) + '</button>').join('') + '</div>';
    DC.sheet(DC.sheetHead('THE FLOOR', seat ? '我要發言' : '加入一方發言') + '<div class="dc-sbody">' + pick + '<textarea class="dc-ta" rows="5" maxlength="400" id="speak-ta" placeholder="寫下你的論點或回應"></textarea><button type="button" class="dc-btn p wide" data-a="speak-send">' + I('quill') + '送出發言</button></div>');
  };
  A['join-side'] = (el) => { DC.ui.joinSide = el.dataset.v; $$('[data-a="join-side"]').forEach((b) => b.setAttribute('aria-checked', b.dataset.v === el.dataset.v)); };
  A['speak-send'] = () => {
    const s = DC.S, ta = $('#speak-ta'), text = ta ? ta.value.trim() : '';
    if (!text) { DC.toast('寫幾句話再送出'); return; }
    const side = R.userSide(s) || DC.ui.joinSide || 'aff';
    R.enqueue(s, { type: 'interject', side, text });
    DC.closeSheet();
    DC.toast('已排進發言順序：目前這段說完就輪到你');
    paintFrame();
  };
  // 收藏論點：主持人說話時不收藏開場白，改收藏上一位辯手的主張
  A['ch-save'] = () => {
    const s = sess();
    if (!s) return;
    if (E.cur && E.cur.text && (E.cur.side === 'aff' || E.cur.side === 'neg')) { saveItem(s, E.sents[shownIdx()] || E.cur.text, E.cur.name, E.cur.side); return; }
    const e = spoken(s).filter((x) => x.side === 'aff' || x.side === 'neg').pop();
    if (e) saveItem(s, (e.claims && e.claims[0] && e.claims[0].text) || DC.sentences(e.text)[0], e.name, e.side); else DC.toast('還沒有可以收藏的論點');
  };
  A['ch-notes'] = () => {
    const s = DC.S;
    if (!s) return;
    const sv = (s.saved || []).slice(-6).reverse();
    DC.sheet(DC.sheetHead('NOTES · VOL. ' + pad(s.no, 3), '筆記') + '<div class="dc-sbody"><textarea class="dc-ta paper" rows="8" data-in="notes" placeholder="邊聽邊記：誰的哪一句值得反駁、哪個例子很好……">' + esc(s.notes || '') + '</textarea><small class="dc-saved" id="notes-saved">會自動儲存，切換畫面也不會不見</small>' +
      (sv.length ? '<div class="pg-secT"><span>這場收藏的論點</span><span class="mono">' + (s.saved || []).length + '</span></div><ul class="saved-l">' + sv.map((x) => '<li>' + DC.mark(x.side) + '<span>「' + esc(x.text) + '」<small>' + esc(x.name) + '</small></span></li>').join('') + '</ul>' : '') + '</div>');
  };
  A['demo-info'] = () => {
    DC.sheet(DC.sheetHead('DEMO MODE', '示範模式：還沒設定 AI') + '<div class="dc-sbody"><p class="dc-p">這一場是寫好的示範辯論：台詞依席位代入角色名字，計時、質詢、筆記、收藏、論證地圖都是真的在運作；評審用規則評分，會真的去數逐字稿裡的主張、回應與例證。</p><p class="dc-p">你自己寫的發言也會進入逐字稿與評分。設定 AI 之後，每一段發言、準備稿與評審報告都會由 AI 依角色個性即時生成。</p><div class="dc-row2"><button type="button" class="dc-btn" data-a="sheet-close">知道了</button><button type="button" class="dc-btn p" data-a="goai">去設定 AI</button></div></div>');
  };
  // 主持人：下一位、提醒時間、延長 30 秒
  let noteT = 0;
  function stageNote(t) {
    const n = $('#st-note');
    if (!n) { DC.toast(t); return; }
    n.textContent = t; n.classList.add('on');
    clearTimeout(noteT); noteT = setTimeout(() => n.classList.remove('on'), 2800);
  }
  A['h-next'] = () => A['ch-next']();
  A['h-remind'] = () => { const s = DC.S, left = s && R.remind(s); if (!left) return; stageNote('主持人提醒：還有 ' + left + '，請準備收尾'); };
  A['h-ext'] = () => { const s = DC.S; if (s && R.extend(s, 30)) { stageNote('主持人：這段延長 30 秒'); paintTickNow(); } };
  // 重看
  A['rp-exit'] = () => { R.stopReplay(); DC.go('volume'); };
  A['rp-speed'] = (el) => { R.setSpeed(+el.dataset.v); $$('[data-a="rp-speed"]').forEach((b) => b.setAttribute('aria-checked', +b.dataset.v === E.speed)); };
  A['rp-seg'] = () => {
    const RP = E.replay; if (!RP) return;
    const cur = RP.s.cursor;
    while (RP.i + 1 < RP.entries.length && RP.entries[RP.i + 1].segIx === cur) { RP.i++; RP.s.entries.push(RP.entries[RP.i]); }
    R.replayNext();
  };
  A['rp-prev'] = () => {
    const RP = E.replay; if (!RP) return;
    const target = Math.max(0, RP.s.cursor - 1);
    const first = RP.entries.findIndex((e) => e.segIx >= target);
    RP.s.entries = RP.entries.slice(0, Math.max(0, first));
    RP.i = first - 1; RP.s.cursor = -1; RP.s.done = false;
    R.replayNext();
  };
  A['rp-from'] = (el) => {
    const s = DC.store.volume(DC.ui.vol);
    if (!s) return;
    if (DC.S && DC.S.stage === 'chamber') { DC.toast('有一場辯論正在進行，先結束它再重看'); return; }
    R.replay(s, +el.dataset.seg);
    R.E.paused = false;
    DC.go('chamber', { chTab: 'stage' });
  };

  // ================= 評審席 =================
  const stamped = {};
  V.judge = {
    scene: () => 'judge',
    html() {
      const s = DC.S;
      if (!s || !s.judges.length) return DC.top({ back: '大廳' }) + '<p class="dc-empty">沒有正在評分的辯論。</p>';
      const done = s.judges.filter((j) => j.status === 'done').length, all = done === s.judges.length;
      let h = DC.top({ back: '大廳', kicker: 'DELIBERATION · VOL. ' + pad(s.no, 3), title: '評審席' });
      h += '<main class="dc-scroll jd"><div class="jd-head"><h1 class="dc-display dc-hero">Board of <i>Judges.</i></h1><p>評審只根據這場的逐字稿評分。' + (s.judges.length > 1 ? s.judges.length + ' 份報告' : '報告') + '都完成後一起公開，在那之前結果是密封的。</p>' + (s.demo ? '<p class="dc-hint">' + I('lock') + '示範模式：用規則評分——真的去數逐字稿裡的主張、回應、例證與結構，並引用原句。</p>' : '') + '</div>';
      h += d3Slot(s, 'jd-3d');
      h += '<div class="delib' + (all ? ' all' : '') + '" role="status"><span class="mono">' + (all ? 'THE PANEL HAS SEALED ITS VERDICT' : 'IN DELIBERATION · 合議中') + '</span><i class="delib-bar"><i style="--p:' + (done / s.judges.length).toFixed(2) + '"></i></i><b class="mono">' + done + ' / ' + s.judges.length + '</b></div>';
      h += '<div class="bench">' + s.judges.map((j, i) => {
        const J = R.JUDGES.filter((x) => x.id === j.id)[0];
        const fresh = j.status === 'done' && !stamped[s.id + j.id];
        if (j.status === 'done') stamped[s.id + j.id] = 1;
        const st = j.status === 'done' ? '評分完成 · 已密封' : j.status === 'error' ? '沒有完成：' + esc(j.error) : '審閱逐字稿…';
        return '<div class="judge st-' + j.status + '"><span class="j-arch"><span class="mono">' + J.mono + '</span></span><div class="j-t"><b>' + J.zh + '</b><small>' + J.role + ' · ' + J.en + '</small><em>' + (j.status === 'loading' || j.status === 'idle' ? '<span class="quill-line sm" aria-hidden="true"><i></i></span>' : j.status === 'done' ? I('lock', 'sm') : '') + st + '</em>' +
          (j.status === 'error' ? '<span class="j-act"><button type="button" class="dc-btn sm" data-a="j-retry" data-i="' + i + '">' + I('replay') + '重試</button><button type="button" class="dc-btn sm ghost" data-a="j-rule" data-i="' + i + '">改用規則評分</button></span>' : '') + '</div>' +
          (j.status === 'done' ? '<span class="j-stamp' + (fresh ? ' fresh' : '') + '" aria-hidden="true"><b>封</b><i>SEALED</i></span>' : '') + '</div>';
      }).join('') + '</div>';
      if (s.role === 'judge' && s.jrec) {
        const jr = R.jrecSum(s);
        h += '<section class="mybench"><div class="lg-h"><span class="mono">YOUR BENCH · 列席評審</span><b>你的裁決</b></div><p>' + (jr && jr.rows.length ? '你在評審紀錄裡給了 ' + jr.rows.length + ' 段分數：正方合計 <b class="mono">' + jr.aff + '</b>、反方 <b class="mono">' + jr.neg + '</b>。' : '你在辯論中沒有留下分數。') + '最後，你判哪一方贏？</p>' +
          '<div class="dc-chips" role="radiogroup" aria-label="你的裁決">' + [['aff', '正方'], ['draw', '平手'], ['neg', '反方']].map((x) => '<button type="button" role="radio" class="dc-chip ' + (x[0] === 'draw' ? '' : x[0]) + '" aria-checked="' + (s.jrec.pick === x[0]) + '" data-a="jr-pick" data-v="' + x[0] + '">' + (x[0] !== 'draw' ? DC.mark(x[0]) : '') + x[1] + '</button>').join('') + '</div>' +
          '<textarea class="dc-ta" rows="2" maxlength="120" data-in="jr-final" placeholder="總評：一兩句話，說說你的理由" aria-label="你的總評">' + esc(s.jrec.note || '') + '</textarea><small>你的裁決會和評審團並列公開，但不計入評審團票數。</small></section>';
      }
      h += '<section class="lounge"><div class="lg-h"><span class="mono">SPECTATOR LOUNGE</span><b>觀眾席</b></div><p>這場辯論，哪一方說服了你？</p><div class="dc-chips" role="radiogroup" aria-label="觀眾投票">' +
        [['aff', '正方'], ['neg', '反方'], ['undecided', '還沒決定']].map((x) => '<button type="button" role="radio" class="dc-chip ' + x[0] + '" aria-checked="' + (s.postVote === x[0]) + '" data-a="postvote" data-v="' + x[0] + '">' + (x[0] !== 'undecided' ? DC.mark(x[0]) : '') + x[1] + '</button>').join('') + '</div>' +
        '<small>' + (s.preVote ? '你賽前的立場：' + ({ aff: '正方', neg: '反方', undecided: '還沒想好' }[s.preVote]) + '。' : '') + '觀眾投票和評審分數分開計算，不會互相影響。</small></section>';
      h += '</main><footer class="jd-foot"><button type="button" class="dc-btn p wide" data-a="reveal"' + (all ? '' : ' disabled') + '>' + I('gavel') + (all ? '公布評審結果' : '評審合議中…') + '</button></footer>';
      return h;
    },
    paint() { if (DC.ui.view === 'judge') DC.keepScroll(() => DC.render()); },
    mount() { d3Sync(); },
    leave(to) { d3Leave(to); },
  };
  A['j-retry'] = (el) => R.runJudge(DC.S, +el.dataset.i);
  A['j-rule'] = (el) => R.runJudge(DC.S, +el.dataset.i, true);
  A.postvote = (el) => { DC.S.postVote = el.dataset.v; DC.saveS(); $$('[data-a="postvote"]').forEach((b) => b.setAttribute('aria-checked', b.dataset.v === el.dataset.v)); };
  A.reveal = () => { const s = DC.S; if (!s || !s.judges.every((j) => j.status === 'done')) return; R.reveal(s); };

  // ================= 裁決 =================
  DC.reportHtml = function (s, compact) {
    const v = s.verdict;
    if (!v) return '<p class="dc-empty">這一冊沒有評審報告。</p>';
    let h = '<div class="vd-table" role="table" aria-label="評審平均分數"><div class="vt-h" role="row"><span role="columnheader">' + DC.mark('aff') + '正方 <b class="mono">' + f1(v.totals.aff) + '</b></span><span role="columnheader"><small>六項總分</small></span><span role="columnheader"><b class="mono">' + f1(v.totals.neg) + '</b> 反方' + DC.mark('neg') + '</span></div>' +
      R.DIMS.map(([d, z], i) => '<div class="vt-r" role="row" style="--d:' + (1.5 + i * 0.09).toFixed(2) + 's"><span class="vt-a" role="cell"><em class="mono">' + f1(v.avg.aff[d]) + '</em><i style="--w:' + v.avg.aff[d] * 10 + '%"></i></span><span class="vt-l" role="rowheader"><b>' + z + '</b></span><span class="vt-n" role="cell"><i style="--w:' + v.avg.neg[d] * 10 + '%"></i><em class="mono">' + f1(v.avg.neg[d]) + '</em></span></div>').join('') + '<p class="vt-note">' + (compact || v.method === 'votes' || !v.method ? R.methodLine(v, s.judges.length) : '分數是' + (s.judges.length > 1 ? ' ' + s.judges.length + ' 位評審的平均' : '評審給的分數') + '，用來看強弱項；勝負的判法寫在上方。') + '</p></div>';
    h += '<div class="reports">' + s.judges.filter((j) => j.result).map((j) => {
      const J = R.JUDGES.filter((x) => x.id === j.id)[0], r = j.result;
      return '<article class="report"><header><span class="j-arch sm"><span class="mono">' + J.mono + '</span></span><div><b>' + J.zh + '<small>' + J.role + '</small></b><span class="rp-vote ' + r.winner + '">' + (r.winner === 'draw' ? '判平手' : DC.mark(r.winner) + '投給' + SZ(r.winner)) + (r.rule ? '<em>規則評分</em>' : '') + '</span></div></header><p class="rp-c">' + esc(r.comment) + '</p>' +
        (r.quotes || []).map((q) => '<blockquote class="rp-q ' + q.side + '">' + DC.mark(q.side) + '<span>「' + esc(q.text) + '」' + (q.note ? '<small>' + esc(q.note) + '</small>' : '') + '</span></blockquote>').join('') +
        (compact ? '' : r.advice.aff && r.advice.aff === r.advice.neg ? '<dl class="rp-adv"><div><dt>給雙方</dt><dd>' + esc(r.advice.aff) + '</dd></div></dl>' : '<dl class="rp-adv"><div><dt>' + DC.mark('aff') + '給正方</dt><dd>' + esc(r.advice.aff || '—') + '</dd></div><div><dt>' + DC.mark('neg') + '給反方</dt><dd>' + esc(r.advice.neg || '—') + '</dd></div></dl>') + '</article>';
    }).join('');
    const jr = R.jrecSum(s);
    if (jr) {
      const same = jr.pick && v.winner === jr.pick;
      h += '<article class="report mine"><header><span class="j-arch sm me"><span class="mono">你</span></span><div><b>列席評審<small>你的評審紀錄</small></b><span class="rp-vote ' + (jr.pick || '') + '">' + (!jr.pick ? '沒有判' : jr.pick === 'draw' ? '判平手' : DC.mark(jr.pick) + '判' + SZ(jr.pick)) + '<em>不計票</em></span></div></header>' +
        '<p class="rp-c">' + (jr.rows.length ? '各段合計：正方 <span class="mono">' + jr.aff + '</span>、反方 <span class="mono">' + jr.neg + '</span>。' : '') + (jr.note ? esc(jr.note) : '') + (jr.pick ? (same ? '你的判斷和評審團一致。' : '你的判斷和評審團不同——這很正常，評審看的面向也各不相同。') : '') + '</p>' +
        (jr.rows.filter((r) => r.note).length ? '<ul class="mine-l">' + jr.rows.filter((r) => r.note).map((r) => '<li><span class="mono">' + pad(r.i + 1) + '</span><b>' + r.label + '</b>' + esc(r.note) + '</li>').join('') + '</ul>' : '') + '</article>';
    }
    return h + '</div>';
  };
  DC.sealHtml = function (v) {
    const w = v ? v.winner : 'draw';
    const z = w === 'draw' ? '平手' : SZ(w) + '勝';
    const en = w === 'draw' ? 'A DRAWN MOTION' : (w === 'aff' ? 'THE AFFIRMATIVE' : 'THE NEGATIVE') + ' PREVAILS';
    return '<div class="seal ' + w + '" role="img" aria-label="' + z + '"><svg viewBox="0 0 160 160" aria-hidden="true"><defs><path id="sealc" d="M80 80m-58 0a58 58 0 1 1 116 0a58 58 0 1 1-116 0"/></defs><circle cx="80" cy="80" r="74" class="s-o"/><circle cx="80" cy="80" r="66" class="s-i"/><text class="s-t"><textPath href="#sealc" startOffset="0">' + en + ' · DEBATE CLUB · MMXXVI · </textPath></text></svg><span class="seal-z">' + (w !== 'draw' ? DC.mark(w) : '') + '<b>' + z + '</b></span></div>';
  };
  function verdictS() { return DC.S && DC.S.stage === 'verdict' ? DC.S : DC.ui.vol ? DC.store.volume(DC.ui.vol) : null; }
  // 揭曉順序：印章蓋下 → 逐票翻牌 → 票數 → 分數條由中線往外長 → 最佳辯手（減少動態時一次全顯示）
  V.verdict = {
    scene: () => 'verdict',
    html() {
      const s = verdictS();
      if (!s || !s.verdict) return DC.top({ back: '大廳' }) + '<p class="dc-empty">沒有可以顯示的裁決。</p>';
      const v = s.verdict, vz = (x) => ({ aff: '正方', neg: '反方', undecided: '未決定' }[x] || '沒有投票'), fresh = !!DC._revealFresh;
      const rs = s.judges.filter((j) => j.result), tEnd = 0.75 + rs.length * 0.28;
      let h = DC.top({ back: '大廳', kicker: 'FINAL VERDICT · VOL. ' + pad(s.no, 3), title: '裁決' });
      h += '<main class="dc-scroll vd' + (fresh ? ' fresh' : '') + '">' + d3Slot(s, 'vd-3d') + '<div class="vd-top"><small class="mono">THE PANEL HAS DECIDED</small>' + DC.sealHtml(v);
      h += '<div class="vd-ballots" aria-hidden="true">' + rs.map((j, i) => { const J = R.JUDGES.filter((x) => x.id === j.id)[0], w = j.result.winner; return '<span class="ballot ' + w + '" style="--d:' + (0.75 + i * 0.28).toFixed(2) + 's"><i class="mono">' + J.mono + '</i><b>' + (w === 'draw' ? '＝' : DC.mark(w)) + '</b><small>' + (w === 'draw' ? '平手' : SZ(w)) + '</small></span>'; }).join('') + '</div>';
      h += '<p class="vd-split" style="--d:' + tEnd.toFixed(2) + 's" aria-label="評審票數：正方 ' + v.votes.aff + '，反方 ' + v.votes.neg + (v.votes.draw ? '，平手 ' + v.votes.draw : '') + '"><span class="aff">' + DC.mark('aff') + '正方</span><b class="mono">' + v.votes.aff + '</b><i>:</i><b class="mono">' + v.votes.neg + '</b><span class="neg">反方' + DC.mark('neg') + '</span></p>' +
        '<p class="vd-panel" style="--d:' + tEnd.toFixed(2) + 's">評審團票數' + (v.votes.draw ? '・另有 ' + v.votes.draw + ' 位判平手' : '') + '</p>' +
        ((v.method || '') === 'total' || ((v.method || '') === 'draw' && v.votes.aff === v.votes.neg) ? '<p class="vd-method" style="--d:' + (tEnd + 0.2).toFixed(2) + 's">' + R.methodLine(v, s.judges.length) + '</p>' : '') +
        '<h2 class="vd-motion">' + DC.tw(s.motion.title) + '</h2>' + (v.best ? '<p class="vd-best" style="--d:' + (tEnd + 1.1).toFixed(2) + 's">最佳辯手 <b>' + esc(v.best) + '</b></p>' : '') + '</div>';
      h += '<div class="dc-rule" aria-hidden="true"><i></i><em>◆</em><i></i></div>';
      h += DC.reportHtml(s);
      h += '<section class="vd-aud"><div class="lg-h"><span class="mono">SPECTATOR LOUNGE</span><b>觀眾投票</b></div><div class="aud-row"><span><small>賽前</small><b class="' + (s.preVote || '') + '">' + vz(s.preVote) + '</b></span>' + I('next') + '<span><small>賽後（你）</small><b class="' + (s.postVote || '') + '">' + vz(s.postVote) + '</b></span></div>' +
        '<p>' + (s.preVote && s.postVote && s.preVote !== s.postVote && s.postVote !== 'undecided' ? '這場辯論改變了你的想法。' : s.postVote && s.postVote === s.preVote ? '你的立場沒有改變。' : '') + '觀眾投票與評審分數分開計算' + (s.postVote && s.postVote !== 'undecided' && v.winner !== 'draw' ? (s.postVote === v.winner ? '；這次你和評審團看法一致。' : '；這次你和評審團看法不同——這很正常。') : '。') + '</p></section>';
      h += '<div class="vd-act"><button type="button" class="dc-btn" data-a="open-vol" data-id="' + s.id + '">' + I('book') + '開啟檔案冊</button><button type="button" class="dc-btn" data-a="again" data-id="' + s.id + '">' + I('replay') + '再辯一場</button><button type="button" class="dc-btn p" data-a="home">回大廳</button></div></main>';
      return h;
    },
    mount() { d3Sync(!!DC._revealFresh); DC._revealFresh = false; },
    leave(to) { d3Leave(to); if (DC.S && DC.S.stage === 'verdict') { DC.S.stage = 'archived'; DC.dropS(); } },
  };
  A['open-vol'] = (el) => { DC.go('volume', { vol: el.dataset.id, page: 0 }); };
  A.again = (el) => {
    const old = DC.store.volume(el.dataset.id) || DC.S;
    if (!old) return;
    if (DC.S && DC.S.stage === 'verdict') { DC.S.stage = 'archived'; DC.dropS(); }
    DC.beginWith(DC.ai.mode !== 'ai' && !DC.Demo.has(old.motion.id) ? DC.topics.get(DC.Demo.MOTION) : old.motion, (s) => {
      ['format', 'style', 'venue', 'role', 'reverse'].forEach((k) => { s[k] = old[k]; });
      if (s.role === 'debater') s.role = 'audience';
      if (DC.ai.mode !== 'ai') s.reverse = false;
      s.seats = Object.assign({}, old.seats); s.rules = JSON.parse(JSON.stringify(old.rules));
    });
  };
  // ================= 立體議事廳（os/debate-3d.js，延遲載入） =================
  // 一個 3D 實例從辯論場一路用到評審席、裁決：辯論場放在舞台區塊，評審席與裁決頁放在頁首的一條橫幅裡；
  // 不在畫面上就停止算圖，離開這條流程就釋放。載不到、不支援、跑不動都維持原本的 2D 舞台，辯論照常進行。
  const D3 = { mod: null, loading: null, ctl: null, host: null, sid: null, ready: false, prog: 0, bad: false, failSid: null, calm: null, key: '', view: '', tagT: 0, tagR: 0, revealT: 0, hold: false, t0: 0, ms: 0, to: 0 };
  DC.d3 = D3;                                                     // 給測試與除錯看（D3.ctl.stats() 等）
  const d3Cam = () => (DC.prefs.d3cam === 'free' ? 'free' : 'auto');
  const d3Want = (s) => !!s && !DC.prefs.textOnly && DC.prefs.d3 !== false && !D3.bad && D3.failSid !== s.id;
  function d3Import() {
    if (D3.mod) return Promise.resolve(D3.mod);
    // 用 Function 包起來：不支援動態 import 的舊瀏覽器解析這支檔案時才不會整支失敗
    if (!D3.loading) D3.loading = (new Function('u', 'return import(u)'))('./debate-3d.js').then((m) => { D3.mod = (m && m.default) || window.DB3D; return D3.mod; }, (e) => { D3.loading = null; throw e; });
    return D3.loading;
  }
  // 準備室：先把模型抓下來（不建 WebGL、不佔顯示卡）
  function d3Preload(s) {
    if (!d3Want(s)) return;
    setTimeout(() => { d3Import().then((M) => { if (M && M.supported) return M.preload(DC.venueOf(s.venue).id); D3.bad = true; return null; }).catch(() => { /* 開庭時再試 */ }); }, 600);
  }
  function d3Cast(s) {
    const seats = {};
    ['host'].concat(R.debaterKeys(s)).forEach((k) => {
      const p = R.who(s, k);
      seats[k] = { name: p ? p.name : '—', avatar: (p && p.avatar) || '', role: k === 'host' ? '主持' : R.roleOf(s, k).short, you: s.seats[k] === 'user' };
    });
    const judges = (s.rules && s.rules.judges === 1 ? [R.JUDGES[0]] : R.JUDGES).map((J) => ({ id: J.id, name: J.zh, mono: J.mono, role: J.role }));
    return { format: s.format, seats, judges, motion: s.motion && s.motion.title };
  }
  const seatOf = (s, k) => (k === 'user' ? R.userSeat(s) : k) || null;
  function d3State(s) {
    const seg = R.seg(s), st = R.step(s), stage = s.stage;
    const spk = seatOf(s, curSpeakerSeat(s)), to = seatOf(s, E.cur ? E.cur.to : st && st.to);
    const free = seg && seg.kind === 'free';
    return {
      phase: stage === 'judge' ? 'judge' : stage === 'verdict' ? 'verdict' : s.phase,
      speaker: spk, to, kind: E.cur ? E.cur.kind : st ? st.kind : null, next: st ? seatOf(s, st.seat) : null,
      states: states(s),
      seg: seg ? { key: seg.key, label: seg.label, en: seg.en, kind: seg.kind, t: seg.t, side: seg.side || (spk && spk !== 'host' ? spk.slice(0, 3) : null), index: s.cursor, total: s.plan.length } : null,
      nextLabel: (s.plan[s.cursor + 1] || {}).label || '',
      clock: s.clock, fclock: s.fclock, freeOn: free ? (E.cur ? E.cur.side : st ? st.seat.slice(0, 3) : null) : null,
      paused: !!E.paused,
      judges: (s.judges || []).map((j) => ({ mono: (R.JUDGES.filter((x) => x.id === j.id)[0] || {}).mono, status: j.status })),
      verdict: s.verdict ? { winner: s.verdict.winner, votes: s.verdict.votes, best: s.verdict.best } : null,
      revealed: !!s.revealed && !D3.hold, motion: s.motion && s.motion.title,
    };
  }
  // 舞台上的 class：d3（這場有 3D）＋ d3-wait（載入中，2D 照常）／d3-on（3D 已經接手）
  function d3Class(s) { return D3.host && D3.sid === s.id ? ' d3' + (D3.ready ? ' d3-on' : ' d3-wait') : ''; }
  const d3CamBtn = () => { const f = d3Cam() === 'free'; return '<button type="button" class="d3-cam" id="d3-cam" data-a="d3cam" aria-label="鏡頭：' + (f ? '自由看' : '自動運鏡') + '，點一下切換">' + I(f ? 'orbit' : 'cam') + '<span>' + (f ? '自由看' : '自動運鏡') + '</span></button>'; };
  function d3Bits() { return '<div class="d3-load" id="d3-load" aria-hidden="true"><span>立體議事廳</span><i><i id="d3-bar" style="--p:' + D3.prog.toFixed(3) + '"></i></i></div>' + d3CamBtn(); }
  function d3Slot(s, cls) { return D3.host && D3.sid === s.id ? '<div class="d3-band ' + cls + (D3.ready ? ' on' : '') + '" id="d3-slot" aria-hidden="true"></div>' : ''; }
  // 依目前頁面決定：要不要 3D、放在哪、看哪裡
  function d3Sync(fresh) {
    const view = DC.ui.view;
    if (view !== 'chamber' && view !== 'judge' && view !== 'verdict') return;
    const s = view === 'chamber' ? sess() : DC.S;
    if (!d3Want(s) || (D3.host && (D3.sid !== s.id || D3.venue !== DC.venueOf(s.venue).id))) { if (D3.host) d3Dispose(); if (!d3Want(s) || view !== 'chamber') return; }
    const tab = DC.ui.chTab || 'stage';
    const slot = view === 'chamber' ? (tab === 'stage' ? $('#stage') : null) : $('#d3-slot');
    if (!D3.host) { if (view === 'chamber' && slot) d3Start(s, slot); return; }
    if (slot && D3.host.parentNode !== slot) slot.insertBefore(D3.host, slot.firstChild);
    if (slot && view === 'chamber') {
      const want = D3.ready ? 'd3-on' : 'd3-wait';
      if (!slot.classList.contains(want)) { slot.classList.remove('d3-on', 'd3-wait'); slot.classList.add('d3', want); }
      if (!$('#d3-cam', slot)) slot.insertAdjacentHTML('beforeend', d3Bits());
    }
    const v = !slot ? 'off' : view === 'chamber' ? 'stage' : view;
    if (view === 'verdict' && fresh && slot) {                         // 揭曉：先看評審席，等票數翻完才把鏡頭轉向勝方
      D3.hold = true; clearTimeout(D3.revealT);
      const n = (s.judges || []).filter((j) => j.result).length;
      D3.revealT = setTimeout(() => { D3.hold = false; if (D3.ctl && D3.sid === s.id) D3.ctl.state(d3State(s)); }, DC.reduced() ? 0 : (0.95 + n * 0.28) * 1000);
    }
    if (!D3.ctl) return;
    const calm = DC.reduced();
    if (calm !== D3.calm) { D3.calm = calm; D3.ctl.calm(calm); }
    if (v !== D3.view) { D3.view = v; D3.ctl.view(v); }
    D3.key = ''; d3Tick(s);
  }
  // 每 90 毫秒：結構有變（換段、換人、狀態）才整個推一次；不然只更新計時
  function d3Tick(s) {
    if (!D3.ctl || D3.sid !== s.id || D3.view === 'off') return;
    const k = [s.stage, s.phase, s.cursor, s.si, E.cur ? E.cur.id || E.cur.seat : '', E.paused, s.entries.length, (s.judges || []).map((j) => j.status).join(), s.revealed, D3.hold].join('|');
    if (k !== D3.key) { D3.key = k; D3.ctl.state(d3State(s)); } else D3.ctl.tick({ clock: s.clock, fclock: s.fclock });
  }
  function d3Start(s, slot) {
    const host = document.createElement('div'), venue = DC.venueOf(s.venue).id;
    host.className = 'd3-host';
    Object.assign(D3, { host, sid: s.id, venue, ready: false, prog: 0, ctl: null, view: '', key: '', calm: null, t0: performance.now(), ms: 0 });
    slot.insertBefore(host, slot.firstChild);
    slot.classList.add('d3', 'd3-wait');
    if (!$('#d3-cam', slot)) slot.insertAdjacentHTML('beforeend', d3Bits());
    clearTimeout(D3.to);
    D3.to = setTimeout(() => { if (D3.host === host && !D3.ready) d3Fail(s.id, '載入逾時'); }, 30000);
    d3Import().then((M) => {
      if (D3.host !== host) return null;
      if (!M || !M.supported) { D3.bad = true; throw new Error('這個裝置無法建立 WebGL2'); }
      const ctl = M.mount(host, {
        venue, cast: d3Cast(s), cam: d3Cam(), calm: DC.reduced(),
        onProgress: (p) => { D3.prog = p; const b = $('#d3-bar'); if (b) b.style.setProperty('--p', p.toFixed(3)); },
        onPick: d3Pick, onBoard: () => A['d3-flow'](), onSlow: d3Slow,
      });
      D3.ctl = ctl;
      d3Sync();
      return ctl.ready.then(() => {
        if (D3.ctl !== ctl) return;
        D3.ready = true; D3.ms = Math.round(performance.now() - D3.t0); clearTimeout(D3.to);
        const box = host.parentNode;
        if (box && box.id === 'stage') { box.classList.remove('d3-wait'); box.classList.add('d3-on'); }
        if (box && box.id === 'd3-slot') box.classList.add('on');
      });
    }).catch((e) => { if (D3.host === host) d3Fail(s.id, e && e.message); });
  }
  function d3Fail(sid, why) {
    if (why) console.info('[辯論社] 立體議事廳沒有開啟，維持平面舞台：' + why);
    D3.failSid = sid;
    d3Dispose();
  }
  function d3Slow() {
    D3.bad = true;
    d3Dispose();
    DC.toast('這台裝置跑立體議事廳有點吃力，先換回平面舞台');
  }
  function d3Dispose() {
    clearTimeout(D3.to); clearTimeout(D3.revealT); clearTimeout(D3.tagT); cancelAnimationFrame(D3.tagR);
    const ctl = D3.ctl, host = D3.host;
    Object.assign(D3, { ctl: null, host: null, sid: null, ready: false, prog: 0, view: '', key: '', hold: false });
    if (ctl) try { ctl.dispose(); } catch (e) { /* 略過 */ }
    if (host) host.remove();
    // 頁面可能剛重畫過（新的舞台已經帶著 d3 的 class），所以畫面上所有 3D 的痕跡都要清掉，2D 人物才會回來
    $$('.stage.d3, #d3-slot').forEach((box) => {
      box.classList.remove('d3', 'd3-on', 'd3-wait', 'on');
      $$('.d3-load, .d3-cam, .d3-tag', box).forEach((x) => x.remove());
      if (box.id === 'd3-slot') box.remove();
    });
  }
  // 離開頁面：辯論場 → 評審席 → 裁決這條路上留著（只停止算圖），其他就釋放
  function d3Leave(to) {
    if (!D3.host) return;
    const from = DC.ui.view;
    const keep = from === 'chamber' ? (to === 'chamber' || to === 'judge' || to === 'verdict') : from === 'judge' ? (to === 'judge' || to === 'verdict') : false;
    if (!keep) { d3Dispose(); return; }
    if (D3.ctl) D3.ctl.view('off');
    D3.view = 'off';
  }
  // 點到人：名牌浮在頭上，跟著鏡頭走 2.6 秒
  function d3Pick(p) {
    clearTimeout(D3.tagT); cancelAnimationFrame(D3.tagR);
    const box = D3.host && D3.host.parentNode;
    if (!box) return;
    let tag = $('.d3-tag', box);
    if (!p) { if (tag) tag.classList.remove('on'); return; }
    if (!tag) { tag = document.createElement('div'); tag.setAttribute('role', 'status'); box.appendChild(tag); }
    const s = DC.ui.view === 'chamber' ? sess() : DC.S, side = p.side === 'aff' || p.side === 'neg' ? p.side : 'host';
    const st = s && DC.ui.view === 'chamber' && (p.key === 'host' || /^(aff|neg)\d$/.test(p.key)) ? states(s)[p.key] : null;
    tag.className = 'd3-tag ' + side;
    tag.innerHTML = '<b>' + esc(p.name || '') + (p.you ? '<em>你</em>' : '') + '</b><small>' + (side !== 'host' ? DC.mark(side) + SZ(side) : '') + esc(p.role || '') + (st && ST_LABEL[st] ? ' · ' + ST_LABEL[st] : '') + '</small>';
    const follow = () => {
      const L = D3.ctl && D3.ctl.layout(), q = L && L.people.filter((x) => x.key === p.key)[0];
      if (!q || !tag.isConnected) return;
      const W = box.clientWidth, up = q.y - q.r - 8 > 46, x = Math.max(70, Math.min(W - 70, q.x)), y = up ? q.y - q.r - 8 : q.y + q.r + 8;
      tag.style.transform = 'translate(' + x.toFixed(1) + 'px,' + y.toFixed(1) + 'px) translate(-50%,' + (up ? '-100%' : '0') + ')';
      D3.tagR = requestAnimationFrame(follow);
    };
    follow();
    requestAnimationFrame(() => tag.classList.add('on'));
    D3.tagT = setTimeout(() => { tag.classList.remove('on'); setTimeout(() => cancelAnimationFrame(D3.tagR), 320); }, 2600);
  }
  A.d3cam = () => {
    if (!D3.ctl) return;
    const m = D3.ctl.cam(D3.ctl.cam() === 'free' ? 'auto' : 'free');
    DC.setPref('d3cam', m);
    const b = $('#d3-cam'); if (b) b.outerHTML = d3CamBtn();
    DC.toast(m === 'free' ? '自由看：拖曳轉動視角、雙指縮放' : '自動運鏡：鏡頭跟著發言的人走');
  };
  // 點計時看板：整場的流程（重看時可以直接跳到那一段）
  A['d3-flow'] = () => {
    const s = DC.ui.view === 'chamber' ? sess() : DC.S;
    if (!s || !s.plan) return;
    const rp = !live() && DC.ui.view === 'chamber', cur = DC.ui.view === 'chamber' ? s.cursor : s.plan.length;
    const h = DC.sheetHead('ORDER OF PROCEEDINGS', '辯論流程') + '<div class="dc-sbody dc-scroll"><ol class="d3-flow">' + s.plan.map((p, i) => {
      const who = p.seat ? R.who(s, p.seat) : p.kind === 'host' ? R.who(s, 'host') : null;
      const inner = '<span class="mono">' + pad(i + 1) + '</span><span class="fl-t"><b>' + (p.side ? DC.mark(p.side) : '') + p.label + '</b><small>' + p.en + (who ? ' · ' + esc(who.name) : '') + '</small></span><em class="mono">' + (i === cur && s.phase !== 'between' && s.phase !== 'wait' ? '進行中' : mmss(p.t)) + '</em>';
      return '<li class="' + (p.side || 'host') + (i < cur ? ' done' : i === cur ? ' cur' : '') + '">' + (rp ? '<button type="button" data-a="rp-from" data-seg="' + i + '">' + inner + '</button>' : '<div>' + inner + '</div>') + '</li>';
    }).join('') + '</ol>' + (rp ? '<p class="dc-hint">' + I('info') + '點任何一段，從那裡開始重看。</p>' : '') + '</div>';
    DC.sheet(h, 'd3-flow-sheet');
  };
  // 抽屜蓋住舞台時不算圖；關掉再接著畫
  document.addEventListener('dc:sheetopen', () => { if (D3.ctl && D3.view && D3.view !== 'off') D3.ctl.view('off'); });
  document.addEventListener('dc:sheetclose', () => { if (D3.ctl && D3.view && D3.view !== 'off') D3.ctl.view(D3.view); });
})();
