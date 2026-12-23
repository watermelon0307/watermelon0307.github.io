var sd = 7, R = function () { sd = (sd * 16807) % 2147483647; return sd / 2147483647; }, u = H / 1948, night = n > .5;
function fruit(x, y, r, a, blush) {
  c.save(); c.translate(x, y); c.save(); c.globalAlpha = night ? .5 : .30; c.filter = 'blur(' + r * .22 + 'px)'; c.fillStyle = night ? '#120806' : '#7A3E22'; c.beginPath(); c.ellipse(r * .42, r * .55, r * .95, r * .8, .5, 0, 7); c.fill(); c.restore(); c.rotate(a);
  c.beginPath(); c.moveTo(0, -r * .88); c.bezierCurveTo(r * .75, -r * 1.12, r * 1.1, -r * .2, r * .98, r * .25); c.bezierCurveTo(r * .82, r * .92, r * .2, r * 1.04, 0, r * .98); c.bezierCurveTo(-r * .3, r * 1.06, -r * .9, r * .86, -r, r * .2); c.bezierCurveTo(-r * 1.08, -r * .4, -r * .7, -r * 1.1, 0, -r * .88); c.closePath(); c.save(); c.clip();
  // 平塗：底色、背光的一彎、一條縫，三筆就好
  c.fillStyle = '#F0A254'; c.fillRect(-r * 1.3, -r * 1.3, r * 2.6, r * 2.6); c.save(); c.rotate(-a); c.fillStyle = '#DD7C3E'; c.beginPath(); c.rect(-r * 1.5, -r * 1.5, r * 3, r * 3); c.ellipse(-r * .30, -r * .26, r * 1.06, r * 1.0, .5, 0, 7, true); c.fill('evenodd'); c.restore();
  for (var i = 0; i < 26; i++) { c.fillStyle = 'rgba(186,78,40,' + (.18 + R() * .22) + ')'; c.beginPath(); c.arc(r * (blush + (R() - .5) * .9), r * (R() - .35), (1 + R() * 1.8) * u, 0, 7); c.fill(); }
  c.strokeStyle = '#B9602F'; c.lineWidth = r * .045; c.beginPath(); c.moveTo(r * .02, -r * .9); c.bezierCurveTo(r * .34, -r * .4, r * .36, r * .4, r * .05, r * .9); c.stroke(); c.restore();
  c.fillStyle = '#6B4326'; c.beginPath(); c.ellipse(0, -r * .86, r * .10, r * .05, 0, 0, 7); c.fill(); c.restore();
}
function leaf(x, y, L, a, dk) {
  function path() { c.beginPath(); c.moveTo(0, 0); c.bezierCurveTo(L * .14, -L * .40, L * .62, -L * .40, L, -L * .02); c.bezierCurveTo(L * .66, L * .30, L * .18, L * .36, 0, 0); c.closePath(); }
  c.save(); c.translate(x + 9 * u, y + 13 * u); c.rotate(a); c.globalAlpha = night ? .42 : .22; c.filter = 'blur(' + 7 * u + 'px)'; c.fillStyle = night ? '#0B0705' : '#6B3A1E'; path(); c.fill(); c.restore();
  c.save(); c.translate(x, y); c.rotate(a); path(); c.clip(); c.fillStyle = dk ? '#7C9455' : '#93A964'; c.fillRect(-L, -L, L * 2.2, L * 2); c.fillStyle = 'rgba(44,66,34,.34)'; c.beginPath(); c.moveTo(0, 0); c.quadraticCurveTo(L * .5, -L * .05, L, -L * .02); c.lineTo(L, L); c.lineTo(0, L); c.fill();
  c.strokeStyle = 'rgba(236,240,190,.62)'; c.lineWidth = 1.8 * u; c.beginPath(); c.moveTo(0, 0); c.quadraticCurveTo(L * .5, -L * .05, L, -L * .02); c.stroke(); c.lineWidth = .9 * u; c.globalAlpha = .6; for (var i = 1; i < 8; i++) { var t = i / 8; c.beginPath(); c.moveTo(L * t, -L * .04 * Math.sin(t * 3)); c.quadraticCurveTo(L * (t + .10), -L * .14, L * (t + .17), -L * .34); c.moveTo(L * t, -L * .04 * Math.sin(t * 3)); c.quadraticCurveTo(L * (t + .10), L * .10, L * (t + .17), L * .30); c.stroke(); } c.restore();
}
function at(B, t) { var a = (1 - t) * (1 - t), b = 2 * t * (1 - t), d = t * t; return [a * B[0] + b * B[2] + d * B[4], a * B[1] + b * B[3] + d * B[5]]; }
// 枝：從畫面外伸進來，越前面越細；葉子長在節上，左右輪流
function branch(B, w) { for (var i = 0; i <= 400; i++) { var t = i / 400, p = at(B, t), r = w * (1 - t * .78) * (1 + .10 * Math.sin(i * .21) + .05 * Math.sin(i * .9)); c.fillStyle = '#5B3A26'; c.beginPath(); c.arc(p[0], p[1], r, 0, 7); c.fill(); } }
function leaves(B, L, list) { list.forEach(function (q, i) { var p = at(B, q[0]), n = at(B, q[0] + .02), dir = Math.atan2(n[1] - p[1], n[0] - p[0]); c.strokeStyle = '#7C8A4A'; c.lineWidth = 3.4 * u; var a = dir + q[1], sx = p[0] + Math.cos(a) * 16 * u, sy = p[1] + Math.sin(a) * 16 * u; c.beginPath(); c.moveTo(p[0], p[1]); c.lineTo(sx, sy); c.stroke(); leaf(sx, sy, L * q[2] * u, a, i % 2); }); }
if (night) c.filter = 'brightness(.66) saturate(1.25)';
var X = function (v) { return W - v * u; }, Y = function (v) { return H - v * u; }, k = wide ? .98 : .8;
var B = [X(-20), Y(470 * k), X(210 * k), Y(410 * k), X(560 * k), Y(150 * k)];
branch(B, 11 * u * k);
leaves(B, 168 * k, [[.16, .9, .95], [.26, -.95, 1.1], [.40, .85, .85], [.52, -.9, 1.15], [.66, .8, 1], [.78, -.8, 1.05], [.93, .55, .85], [.96, -.35, 1]]);
fruit(X(345 * k), Y(185 * k), 84 * u * k, .3, .5); fruit(X(150 * k), Y(230 * k), 100 * u * k, -.35, -.45); fruit(X(232 * k), Y(70 * k), 90 * u * k, .8, .4);
leaves(B, 150 * k, [[.33, .5, 1]]);
