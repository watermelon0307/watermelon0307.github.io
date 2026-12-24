// 把一回合印成一張圖：兩色套印的海報，底下挑幾題像對談一樣排。可以存下來或傳到聊天。
import { h, btn, waiting, broken, time } from '../../social/kit.mjs';
import { rpc, uuid } from '../../social/net.mjs';
import { shrink, save } from '../../social/media.mjs';
import { SETS, shape } from './sets.mjs';
import { gap, PRINT } from './art.mjs';
import * as P from './play.mjs';

const W = 1080, H = 1440, PLUM = '#3A2A4E', M = 92;
/** 一行一行斷字，最多 max 行，最後一行放不下就收成刪節號 */
function lines(g, text, width, max) { const out = []; let cur = ''; for (const c of String(text)) { if (g.measureText(cur + c).width > width && cur) { out.push(cur); cur = c.trim(); } else cur += c; } if (cur) out.push(cur); if (out.length > max) { out.length = max; let l = out[max - 1]; while (l && g.measureText(l + '⋯').width > width) l = l.slice(0, -1); out[max - 1] = l + '⋯'; } return out; }
/** 挑最值得印的幾題：一樣的先放一題，再放答得有意思的（字多的、猜錯的） */
function choose(app, r, st) {
  const you = st.a.get(app.room.others[0]?.id), rows = r.data.qs.map((raw, i) => { const q = shape(raw), a = P.wording(app, q, st.mine?.data.a?.[i]), b = P.wording(app, q, you?.data.a?.[i]); return { i, q, a, b, same: P.alike(q, st.mine?.data.a?.[i], you?.data.a?.[i]) === true, w: (q.t === 'text' ? 30 : 0) + Math.min(24, a.length + b.length) }; }).filter((x) => x.a && x.b), hit = rows.filter((x) => x.same).sort((x, y) => y.w - x.w)[0], rest = rows.filter((x) => x !== hit).sort((x, y) => y.w - x.w); return [hit, ...rest].filter(Boolean).slice(0, 3).sort((x, y) => x.i - y.i);
}
async function draw(app, id) {
  const r = app.store.get(id), st = P.status(app, r), css = getComputedStyle(app.stage.root), serif = css.getPropertyValue('--serif') || 'serif', sans = css.getPropertyValue('--sans') || 'sans-serif', latin = css.getPropertyValue('--latin') || serif; await document.fonts?.ready;
  const c = document.createElement('canvas'); c.width = W; c.height = H; const g = c.getContext('2d'); g.fillStyle = PRINT.paper.cream; g.fillRect(0, 0, W, H);
  const duo = app.room.direct, k = duo ? P.overlap(app, r) : P.pairs(app, r)[0]?.k ?? null, R = 236, d = gap(k ?? .34) * R, y = 372, x0 = W / 2 - d / 2;
  g.save(); g.globalCompositeOperation = 'multiply'; for (const [x, ink] of [[x0, PRINT.RED], [x0 + d, PRINT.BLUE]]) { g.fillStyle = ink; g.beginPath(); g.arc(x, y, R, 0, 7); g.fill(); } g.restore();
  g.fillStyle = PRINT.paper.cream; g.globalAlpha = .3; for (let i = 0; i < W / 11; i++) for (let j = 0; j < 60; j++) { g.beginPath(); g.arc(i * 11 + (j % 2) * 5.5, 120 + j * 9.5, 1.5, 0, 7); g.fill(); } g.globalAlpha = 1;
  g.textAlign = 'center'; if (k != null) { const t = duo && r.data.mode === 'guess' ? Math.round(k * 100) + '%' : String(duo ? P.together(r, st.mine, st.a.get(app.room.others[0]?.id)).hit : P.pairs(app, r)[0].hit); g.fillStyle = k > .16 ? PRINT.paper.cream : PLUM; g.font = `500 ${t.length > 2 ? 104 : 168}px ${latin}`; g.fillText(t, W / 2, k > .16 ? y + 52 : y + R + 130); }
  g.textAlign = 'left'; g.fillStyle = PLUM; g.font = `700 64px ${serif}`; let at = 742; for (const l of lines(g, r.data.day ? shape(r.data.qs[0]).q : r.title, W - M * 2, 2)) { g.fillText(l, M, at); at += 82; }
  const who = duo ? '我和' + app.room.title : app.room.title; g.font = `400 30px ${sans}`; g.globalAlpha = .72; g.fillText(who + '　' + time.fullDate(r.made), M, at - 22); g.globalAlpha = 1; at += 40;
  const pen = (label, ink, text, x, w, max) => { g.fillStyle = ink; g.font = `600 27px ${sans}`; g.fillText(label, x, at); g.fillStyle = PLUM; g.font = `400 35px ${serif}`; return lines(g, text, w, max).map((l, i) => { g.fillText(l, x, at + 50 + i * 48); return 1; }).length; }, col = (W - M * 2 - 40) / 2;
  if (duo) for (const x of choose(app, r, st)) { if (at > H - 190) break; g.fillStyle = PLUM; g.fillRect(M, at - 26, W - M * 2, 2); at += 34; if (!r.data.day) { g.font = `700 34px ${serif}`; for (const l of lines(g, SETS[r.data.set]?.about ? P.neutral(app, r, x.i) : x.q.q, W - M * 2, 1)) g.fillText(l, M, at); at += 50; } const n = x.same ? pen('都說', PLUM, x.a, M, W - M * 2, 1) : Math.max(pen('我', PRINT.RED, x.a, M, col, 2), pen(app.room.title.slice(0, 10), PRINT.BLUE, x.b, M + col + 40, col, 2)); at += 50 + n * 48 + 22; } else {
    const l = r.data.mode === 'star' ? null : P.pairs(app, r).slice(0, 3); g.fillStyle = PLUM; g.fillRect(M, at - 26, W - M * 2, 2); at += 40; g.font = `400 36px ${serif}`; const nm = (p) => (p === app.me ? '我' : app.room.nameOf(p));
    if (l) for (const x of l) { g.fillText(lines(g, nm(x.a) + '和' + nm(x.b) + '，' + x.of + ' 題一樣 ' + x.hit + ' 題', W - M * 2, 1)[0], M, at); at += 62; } else { const own = st.a.get(r.data.who); for (const x of [...st.a.values()].filter((y2) => y2.author !== r.data.who && own).map((y2) => ({ p: y2.author, ...P.knows(r, y2, own) })).sort((a, b) => b.hit - a.hit).slice(0, 5)) { g.fillText(lines(g, nm(x.p) + '猜中' + nm(r.data.who) + ' ' + x.hit + ' 題', W - M * 2, 1)[0], M, at); at += 62; } }
  }
  const blob = await new Promise((ok) => c.toBlob(ok, 'image/png')); if (!blob) throw new Error('這張圖沒有做出來，關掉其他分頁再試一次。'); return { blob, url: URL.createObjectURL(blob) };
}
export function posterSheet(app, id) {
  let shot = null, error = null; const title = app.store.get(id).title, l = app.stage.sheet({ title: '做成圖片', full: true, onClose: () => shot && URL.revokeObjectURL(shot.url), body: () => (error ? broken(error) : shot ? h('img.tacit-poster', { src: shot.url, alt: '這一回合的圖片' }) : waiting('正在印⋯⋯')) });
  draw(app, id).then((x) => { shot = x; l.redraw(); l.foot(btn('存下來', app.run(() => save(shot.blob, title + '-' + time.dayKey() + '.png', 'image/png')), { icon: 'download' }), btn('傳到聊天', app.run(async () => { const p = await shrink(shot.url, { side: 1440, bytes: 420000 }); await rpc('send', { p_room: app.host.at, p_kind: 'image', p_body: '', p_meta: { img: p.data, w: p.w, h: p.h }, p_client_id: uuid() }); app.host.chat?.sent?.(); l.close(); app.toast('傳到聊天了'); }), { kind: 'main', icon: 'send' })); }, (e) => { error = e; l.redraw(); });
}
