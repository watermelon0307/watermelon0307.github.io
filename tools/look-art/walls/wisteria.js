var sd = 11, R = function () { sd = (sd * 16807) % 2147483647; return sd / 2147483647; }, u = H / 1948, night = n > .5;
var PAL = night ? [['#4B3F8E', '#8F83DA', '#C9C2FA'], ['#5A3F92', '#A284DC', '#DDCBFB'], ['#3E3A84', '#7E7CD0', '#BFC2F6']] : [['#7A5FC0', '#B49AE6', '#EDE3FF'], ['#8D63BE', '#C6A0E4', '#F6E6FF'], ['#6B63C4', '#A5A2EA', '#E4E6FF']];
// 一朵：後面一片大的旗瓣、前面兩片翼瓣，中間一點黃
function flower(x, y, s, a, op, pi, open) {
  var P = PAL[pi]; c.save(); c.translate(x, y); c.rotate(a); c.scale(s, s); c.globalAlpha = op;
  if (!open) { var g0 = c.createLinearGradient(0, -5, 0, 7); g0.addColorStop(0, P[0]); g0.addColorStop(1, P[1]); c.fillStyle = g0; c.beginPath(); c.moveTo(0, -5); c.bezierCurveTo(5, -3, 4.5, 5, 0, 8); c.bezierCurveTo(-4.5, 5, -5, -3, 0, -5); c.fill(); c.restore(); return; }
  var g = c.createRadialGradient(0, 1, 1, 0, -2, 13); g.addColorStop(0, '#FFFBE6'); g.addColorStop(.22, P[2]); g.addColorStop(.72, P[1]); g.addColorStop(1, P[0]); c.fillStyle = g;
  c.beginPath(); c.moveTo(0, 5); c.bezierCurveTo(-15, 4, -14, -11, -4.5, -11.5); c.quadraticCurveTo(-1.4, -11.4, 0, -8.8); c.quadraticCurveTo(1.4, -11.4, 4.5, -11.5); c.bezierCurveTo(14, -11, 15, 4, 0, 5); c.fill();
  c.strokeStyle = P[0]; c.globalAlpha = op * .28; c.lineWidth = .5; c.beginPath(); for (var i = -2; i <= 2; i++) { c.moveTo(0, 3); c.quadraticCurveTo(i * 3, -3, i * 4, -9); } c.stroke(); c.globalAlpha = op;
  var w = c.createLinearGradient(0, 0, 0, 12); w.addColorStop(0, P[1]); w.addColorStop(1, P[0]); c.fillStyle = w; c.beginPath(); c.moveTo(0, 1); c.bezierCurveTo(-8, 1, -8, 10, -1, 12); c.bezierCurveTo(-.4, 9, 0, 6, 0, 1); c.fill(); c.beginPath(); c.moveTo(0, 1); c.bezierCurveTo(8, 1, 8, 10, 1, 12); c.bezierCurveTo(.4, 9, 0, 6, 0, 1); c.fill();
  c.fillStyle = night ? '#F0D58C' : '#F7DE8A'; c.beginPath(); c.ellipse(0, -.5, 1.7, 2.6, 0, 0, 7); c.fill(); c.restore();
}
function raceme(x, y, len, s, op, pi) {
  var bend = (R() - .5) * 26 * s, N0 = Math.round(len / (3.4 * s)); c.strokeStyle = night ? 'rgba(92,110,104,.8)' : 'rgba(128,150,96,.85)'; c.lineWidth = 1.7 * s; c.beginPath(); c.moveTo(x, y - 60 * s); c.quadraticCurveTo(x, y + len * .5, x + bend, y + len); c.stroke();
  for (var i = N0; i >= 0; i--) { var t = i / N0, wd = 34 * s * Math.pow(1 - t, .62) * Math.min(1, .45 + t * 4), an = i * 2.4, dx = Math.sin(an) * wd, z = Math.cos(an), cx = x + bend * t * t; var sc = s * (1.18 - .62 * t) * (.86 + .16 * z), yy = y + len * t + R() * 5 * s; flower(cx + dx, yy, sc, dx / wd * -.75 + (R() - .5) * .5, op * (.74 + .26 * (z * .5 + .5)), pi, t < .86 && R() > .06); }
}
function leaf(x, y, L, a, op) { c.save(); c.translate(x, y); c.rotate(a); c.globalAlpha = op; var g = c.createLinearGradient(0, 0, L, 0); night ? (g.addColorStop(0, '#16302A'), g.addColorStop(1, '#3E6A5C')) : (g.addColorStop(0, '#5E8E52'), g.addColorStop(1, '#A9CC84')); c.fillStyle = g; c.beginPath(); c.moveTo(0, 0); c.bezierCurveTo(L * .3, -L * .24, L * .75, -L * .18, L, 0); c.bezierCurveTo(L * .75, L * .14, L * .3, L * .2, 0, 0); c.fill(); c.strokeStyle = night ? 'rgba(160,200,180,.28)' : 'rgba(245,255,225,.6)'; c.lineWidth = .9 * u; c.beginPath(); c.moveTo(0, 0); c.lineTo(L * .95, 0); c.stroke(); c.restore(); }
function spray(x, y, a, s, op) { c.save(); c.strokeStyle = night ? '#24423A' : '#7C9C5E'; c.lineWidth = 1.6 * u * s; c.beginPath(); c.moveTo(x, y); var ex = x + Math.cos(a) * 170 * s * u, ey = y + Math.sin(a) * 170 * s * u + 24 * u * s; c.quadraticCurveTo((x + ex) / 2, (y + ey) / 2 - 16 * u * s, ex, ey); c.stroke(); c.restore(); for (var i = 1; i <= 6; i++) { var t = i / 6.4, px = x + (ex - x) * t, py = y + (ey - y) * t - 12 * u * s * Math.sin(t * 3.14); leaf(px, py, 62 * u * s * (1.1 - t * .35), a + 1.0, op); leaf(px, py, 62 * u * s * (1.1 - t * .35), a - 1.0, op); } leaf(ex, ey, 60 * u * s, a + .1, op); }
var i, main = c;
// 遠的花串先畫在另一張，再整張糊一次（一朵一朵糊會慢很多）
function layer(blur, fn) { var o = document.createElement('canvas'); o.width = W; o.height = H; c = o.getContext('2d'); fn(); c = main; c.save(); c.filter = 'blur(' + blur * u + 'px)'; c.drawImage(o, 0, 0); c.restore(); }
layer(9, function () { for (i = 0; i < (wide ? 13 : 8); i++) raceme(W * (i + .5 + (R() - .5) * .6) / (wide ? 13 : 8), -30 * u, (260 + R() * 330) * u * (wide ? 1.15 : 1), 1.45 * u, .55, i % 3); });
layer(3.2, function () { for (i = 0; i < (wide ? 9 : 6); i++) raceme(W * (i + .35 + R() * .4) / (wide ? 9 : 6), -30 * u, (200 + R() * 330) * u * (wide ? 1.2 : 1), 1.8 * u, .8, (i + 1) % 3); });
for (i = 0; i < (wide ? 7 : 4); i++) spray(W * (i + .2) / (wide ? 7 : 4), -20 * u, .5 + R() * 1.6, 1.25 + R() * .4, .95);
var xs = wide ? [[.03, 690], [.115, 520], [.20, 330], [.31, 215], [.45, 150], [.60, 170], [.72, 260], [.82, 430], [.905, 640], [.985, 520]] : [[.02, 760], [.155, 520], [.31, 300], [.48, 190], [.65, 235], [.82, 430], [.975, 700]];
xs.forEach(function (q, j) { raceme(W * q[0], -20 * u, q[1] * u * (wide ? 1.1 : 1), 2.5 * u, 1, j % 3); });
for (i = 0; i < (wide ? 5 : 3); i++) spray(W * ((i + .7) / (wide ? 5 : 3)), -34 * u, .3 + R() * 2.4, 1.5, 1);
// 飄下來的花瓣
for (i = 0; i < 16; i++) { var x = R() * W, y = H * (.45 + R() * .52), s = (3 + R() * 5) * u; c.save(); c.translate(x, y); c.rotate(R() * 6); c.globalAlpha = .55 + R() * .35; c.fillStyle = PAL[i % 3][1]; c.beginPath(); c.ellipse(0, 0, s * 1.5, s * .8, 0, 0, 7); c.fill(); c.restore(); }
