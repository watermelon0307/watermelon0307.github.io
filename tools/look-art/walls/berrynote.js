// 一枝草莓，像凸版印上去的：只有莓紅、葉綠兩個平塗色加一種粗細的線，套色故意差一點點
// 位置照主畫面空著的地方：直的在信件小工具右邊、橫的在右半邊圖示下面；放角落會被底下的 Dock 蓋掉一半
var u = H / 1948, night = n > .5, k = (wide ? .95 : .82) * u, red = night ? '#C9505E' : '#D94A5C', grn = night ? '#7E9A72' : '#6F9A6C', ink = night ? '#F3D3C4' : '#7A2636', pale = night ? '#F0D9CC' : '#FFFDF8';
c.lineJoin = c.lineCap = 'round';
function fill(d, col, dx, dy) { c.save(); c.translate(dx || 0, dy || 0); c.fillStyle = col; c.fill(new Path2D(d)); c.restore(); }
function line(d, w) { c.strokeStyle = ink; c.lineWidth = w || 3.2; c.stroke(new Path2D(d)); }
function put(x, y, a, s, f) { c.save(); c.translate(x, y); c.rotate(a); c.scale(s, s); f(); c.restore(); }
function berry() {
  var b = 'M-2 -34C24 -42 45 -25 42 2C39 30 18 53 3 58C-14 52 -39 27 -41 0C-42 -24 -24 -40 -2 -34Z'; fill(b, red, 3, 3); line(b);
  [[-20, -6], [2, -12], [22, -4], [-10, 14], [12, 13], [-1, 34], [-26, 11]].forEach(function (p, i) { c.save(); c.translate(p[0], p[1]); c.rotate((p[0] / 60) * -1); c.fillStyle = pale; c.beginPath(); c.ellipse(0, 0, 2.3, 4.6, 0, 0, 7); c.fill(); c.restore(); });
  var s = 'M0 -34C-12 -28 -24 -20 -36 -24C-28 -34 -18 -40 -7 -40C-14 -47 -18 -53 -17 -60C-7 -57 -2 -50 0 -43C5 -52 13 -57 22 -56C20 -48 14 -42 7 -39C18 -38 28 -32 34 -22C22 -20 10 -26 0 -34Z'; fill(s, grn, 2, 1); line(s, 2.8); }
function leaf(L) { var d = 'M0 0C6 -10 16 -20 28 -22L33 -28L42 -26L50 -31L58 -26L68 -28L74 -21L84 -19L88 -10L98 -4L90 4L88 13L78 15L72 22L62 20L54 26L45 21L35 23L29 17C17 16 6 9 0 0Z'; c.save(); c.scale(L, L); fill(d, grn, 3, 2); line(d, 3 / L); line('M2 0C30 -4 60 -5 86 -4M24 -3L38 -17M46 -5L60 -19M34 -3L46 14M58 -5L70 12', 2.2 / L); c.restore(); }
function flower() { for (var i = 0; i < 5; i++) { c.save(); c.rotate(i * 1.2566 + .2); var d = 'M0 -7C-15 -12 -17 -30 -4 -34C10 -36 18 -20 0 -7Z'; fill(d, pale); line(d, 2.8); c.restore(); } c.fillStyle = night ? '#D8A94E' : '#E9B54A'; c.beginPath(); c.arc(0, 0, 8.5, 0, 7); c.fill(); c.strokeStyle = ink; c.lineWidth = 2.8; c.stroke(); }
c.save(); c.globalAlpha = night ? .92 : 1; c.translate(W - (wide ? 1044 : 322) * u, H - (wide ? 680 : 928) * u); c.rotate(-.06); c.scale(k, k);
line('M150 128C128 72 92 34 40 14C12 3 -18 4 -44 18M92 48C104 30 122 20 142 20M40 14C34 -10 22 -28 4 -38M64 27C62 48 54 60 42 70');
put(142, 20, -.35, .92, function () { leaf(1); }); put(92, 48, 2.0, 1, function () { leaf(.66); }); put(4, -38, -.35, .95, flower);
put(-58, 66, .16, .98, berry); put(42, 122, -.12, .84, berry); line('M-44 18C-50 22 -52 26 -52 31', 3.2);
c.restore();
