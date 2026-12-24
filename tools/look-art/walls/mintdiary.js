// 一枝壓平的薄荷：兩個平塗的綠（半片深、半片淺），葉緣有鋸齒，乾掉以後葉脈比較淺；只有一層貼著紙的淡影
var u = H / 1948, night = n > .5, k = (wide ? 1.3 : 1.05) * u, A = night ? '#5E8C74' : '#7FB79A', B = night ? '#4A7762' : '#639F83', V = night ? '#8FB9A2' : '#CFE6D6', ST = night ? '#6D8B72' : '#6E8F70';
c.lineCap = c.lineJoin = 'round';
function leaf(L, w, bend) {
  var N = 9, t = [], b = [], i; for (i = 0; i <= N; i++) { var x = i / N, h = w * Math.pow(Math.sin(Math.PI * Math.pow(x * .985 + .008, .74)), .86); t.push([x * L, -h + bend * x * x * L]); b.push([x * L, h * .92 + bend * x * x * L]); }
  function side(p) { c.beginPath(); c.moveTo(0, 0); for (var i = 1; i <= N; i++) { var q = p[i - 1], r = p[i], s = p === t ? -1 : 1; c.quadraticCurveTo(q[0] + (r[0] - q[0]) * .75, (q[1] + r[1]) / 2 + s * w * .16, r[0], r[1]); } for (i = N; i >= 0; i--) { var x = i / N; c.lineTo(x * L, bend * x * x * L); } c.closePath(); }
  c.save(); c.shadowColor = night ? 'rgba(0,0,0,.45)' : 'rgba(40,80,60,.28)'; c.shadowBlur = 7 * u; c.shadowOffsetX = 2 * u; c.shadowOffsetY = 5 * u; c.fillStyle = B; side(b); c.fill(); c.restore(); c.fillStyle = A; side(t); c.fill();
  c.strokeStyle = V; c.lineWidth = L * .013; c.beginPath(); c.moveTo(0, 0); c.quadraticCurveTo(L * .5, bend * L * .1, L * .95, bend * L * .9); c.stroke(); c.lineWidth = L * .008; c.globalAlpha = .75; c.beginPath(); for (i = 1; i < 6; i++) { var x = i / 6.6, y = bend * x * x * L; c.moveTo(x * L, y); c.quadraticCurveTo((x + .08) * L, y - w * .32, (x + .15) * L, y - w * .66); c.moveTo((x + .03) * L, y); c.quadraticCurveTo((x + .11) * L, y + w * .32, (x + .18) * L, y + w * .6); } c.stroke(); c.globalAlpha = 1; }
c.save(); if (wide) c.translate(W - 250 * k, H - 160 * k); else c.translate(W - 150 * k, H - 330 * k); c.scale(k, k); c.rotate(wide ? -.95 : -.72);
c.strokeStyle = ST; c.lineWidth = 6; c.beginPath(); c.moveTo(-150, 26); c.quadraticCurveTo(0, -16, 190, 4); c.stroke();
[[-78, 8, -2.25, 118, 40, .10], [-70, 6, .95, 126, 43, -.06], [4, -5, -.95, 132, 45, .05], [8, -5, .86, 116, 40, -.10], [84, -5, -.74, 100, 35, .06], [88, -5, .66, 104, 36, -.04], [146, -1, -.55, 70, 25, 0], [148, 0, .52, 74, 26, 0], [184, 4, .02, 82, 28, .03]].forEach(function (q) { c.save(); c.translate(q[0], q[1]); c.rotate(q[0] < -60 && q[2] < -2 ? -.98 : q[2]); leaf(q[3], q[4], q[5]); c.restore(); });
c.restore();
