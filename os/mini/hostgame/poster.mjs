// 演完做成一張節目單：上面是那座戲台，下面是劇名、湯面或故事，和工作人員表。可以存下來或傳到聊天。
import { h, btn, switchRow, list, waiting, broken, time } from '../../social/kit.mjs';
import { rpc, uuid } from '../../social/net.mjs';
import { shrink, save } from '../../social/media.mjs';
import { toText } from '../nest/tree.mjs';
import { marks } from '../store.mjs';
import { LOOK, SCENE, drape, valance, boards, lamps } from './art.mjs';
import * as P from './plays.mjs';
import { credits, titleOf } from './desk.mjs';

const W = 1080, M = 92, PAPER = '#FBF5E6', INK = '#2A2430', SOFT = '#7A6F72';
const lines = (g, text, width, max) => { const out = []; for (const para of String(text).split('\n')) { let cur = ''; for (const c of para) { if (g.measureText(cur + c).width > width && cur && !'，。、？！」）'.includes(c)) { out.push(cur); cur = c.trim(); } else cur += c; } out.push(cur); } if (out.length > max) { out.length = max; let l = out[max - 1]; while (l && g.measureText(l + '⋯').width > width) l = l.slice(0, -1); out[max - 1] = l + '⋯'; } return out; };
/** 整座戲台，一張 390×268 的圖 */
const house = (play, now) => { const o = LOOK[play], k = 234 / 230; return `<svg xmlns="http://www.w3.org/2000/svg" width="${W}" height="742" viewBox="0 0 390 268" font-family="serif"><rect width="390" height="268" fill="${o.sky}"/><g transform="translate(${195 - 195 * k} 0) scale(${k})">${toText(SCENE[play](now))}</g><g transform="translate(0 224) scale(1 .7333)">${toText(boards(o))}</g><g transform="scale(1.023)">${toText(drape(o))}</g><g transform="translate(390 0) scale(-1.023 1.023)">${toText(drape(o))}</g><g transform="translate(195 0)">${toText(valance(o, 3))}</g><g transform="translate(195 250)">${toText(lamps(o, 5))}</g></svg>`; };
/** 劇名下面要印的字：湯面、故事、接了哪些詞、只有誰做過的事 */
function story(app, g, open, call) {
  const d = g.data; if (d.play === 'soup') return [g.body, open && g.vault?.truth ? '湯底\n' + g.vault.truth : ''];
  if (d.play === 'chain') { const s = P.chain(app, g); return [s.story ? d.first + s.good.map((t) => t.body).join('') : [d.first, ...s.good.map((t) => P.bare(t.body))].join('　'), '']; }
  if (d.play === 'have') { const l = P.have(app, g).l.map((t) => [t, marks(t, 'have')]).filter(([, m]) => m.length && !m.some((x) => x.v === 'y')).slice(-4); return [l.map(([t]) => '只有' + call(t.author) + t.body).join('\n'), '']; }
  if (d.play === 'taboo') return [P.turns(app, g.id).filter((t) => t.data.k === 'hit').map((t) => t.data.w).join('　'), ''];
  if (d.play === 'spy') return [P.turns(app, g.id).filter((t) => t.data.k === 'line' && t.data.r === 1).slice(0, 6).map((t) => call(t.author) + '說，' + t.body).join('\n'), ''];
  return ['', ''];
}
async function draw(app, id, open) {
  const g = app.store.get(id), css = getComputedStyle(app.stage.root), serif = css.getPropertyValue('--serif') || 'serif', sans = css.getPropertyValue('--sans') || 'sans-serif', call = (p) => app.room.nameOf(p); await document.fonts?.ready;
  const now = g.data.play === 'have' ? P.have(app, g) : null, scene = now ? now.who.slice(0, 8).map((p) => Math.min(5, now.up(p))) : g.data.play === 'spy' ? P.crew(app, g).map((p) => ({ out: g.data.alive.includes(p) ? 0 : 1, band: g.vault?.spy?.includes(p) ? 1 : 0 })) : g.data.play === 'chain' ? (g.data.mode === 's' ? '一人一句話' : [...g.data.first, ...P.chain(app, g).good.flatMap((t) => [...P.bare(t.body)].slice(1))].slice(-5).join('')) : undefined;
  const src = URL.createObjectURL(new Blob([house(g.data.play, scene)], { type: 'image/svg+xml' })), img = new Image(); img.src = src; await img.decode();
  const c = document.createElement('canvas'), x = c.getContext('2d'), wide = W - M * 2, long = g.data.play === 'chain' && g.data.mode === 's', [body, truth] = story(app, g, open, call), type = { title: `700 76px ${serif}`, body: `400 ${long ? 38 : 40}px ${serif}`, row: `400 34px ${sans}`, name: `600 34px ${serif}` };
  x.font = type.title; const head = lines(x, titleOf(g), wide, 2); x.font = type.body; const text = body ? lines(x, body, wide, long ? 60 : 7) : [], tail = truth ? lines(x, truth, wide, 40) : [], rows = credits(app, g).map(([a, b]) => [a, Array.isArray(b) ? b.map((v, i) => (/^\S{8}-\S{4}-/.test(v) ? (i ? '、' : '') + call(v) : ' ' + v)).join('') : String(b)]);
  const H = 742 + 130 + head.length * 94 + (text.length ? text.length * 64 + 34 : 0) + (tail.length ? tail.length * 64 + 60 : 0) + rows.length * 62 + 150; c.width = W; c.height = H;
  x.fillStyle = PAPER; x.fillRect(0, 0, W, H); x.drawImage(img, 0, 0, W, 742); URL.revokeObjectURL(src); let y = 742 + 118; x.fillStyle = SOFT; x.font = type.row; if (titleOf(g) !== P.PLAYS[g.data.play].name) x.fillText(P.PLAYS[g.data.play].name, M, y - 28); y += 62; x.fillStyle = INK; x.font = type.title; for (const l of head) { x.fillText(l, M, y); y += 94; }
  x.font = type.body; y -= 6; for (const l of text) { x.fillText(l, M, y); y += 64; } if (tail.length) { y += 22; x.fillStyle = LOOK[g.data.play].c[1]; for (const l of tail) { x.fillText(l, M, y); y += 64; } x.fillStyle = INK; y += 4; } if (text.length) y += 26;
  for (const [a, b] of rows) { x.font = type.name; x.fillStyle = INK; x.fillText(a, M, y); const from = M + x.measureText(a).width + 22; x.font = type.row; const t = lines(x, b, wide * .62, 1)[0], to = W - M - x.measureText(t).width; x.fillText(t, to, y); x.fillStyle = '#C9BCA8'; for (let i = from; i < to - 20; i += 15) { x.beginPath(); x.arc(i, y - 9, 2.2, 0, 7); x.fill(); } y += 62; }
  x.fillStyle = SOFT; x.font = `400 28px ${sans}`; x.fillText(lines(x, app.room.direct ? app.room.nameOf(app.me) + '和' + app.room.title : app.room.title, wide * .6, 1)[0], M, H - 64); x.textAlign = 'right'; x.fillText(time.fullDate(g.data.end?.at ? Date.parse(g.data.end.at) : g.changed), W - M, H - 64);
  const blob = await new Promise((ok) => c.toBlob(ok, 'image/png')); if (!blob) throw new Error('這張圖沒有做出來，關掉其他分頁再試一次。'); return { blob, url: URL.createObjectURL(blob) };
}
export function posterSheet(app, id) {
  let shot = null, error = null, open = false, turn = 0; const g = app.store.get(id), keep = () => save(shot.blob, titleOf(g) + '-' + time.dayKey() + '.png', 'image/png');
  const l = app.stage.sheet({ title: '節目單', full: true, onClose: () => { turn = -1; if (shot) URL.revokeObjectURL(shot.url); }, body: () => [error ? broken(error, make) : shot ? h('img.host-poster', { src: shot.url, alt: '這一局的節目單' }) : waiting('正在印'), g.data.play === 'soup' && g.vault?.truth && list(switchRow({ title: '把湯底也印上去', on: open, onchange: (x) => { open = x; make(); } }))] });
  const foot = () => l.foot(btn('存下來', app.run(keep), { icon: 'download', disabled: !shot }), btn('傳到聊天', app.run(async () => { const p = await shrink(shot.url, { side: 1440, bytes: 420000 }); await rpc('send', { p_room: app.host.at, p_kind: 'image', p_body: '', p_meta: { img: p.data, w: p.w, h: p.h }, p_client_id: uuid() }); app.host.chat?.sent?.(); l.close(); app.toast('傳到聊天了'); }), { kind: 'main', icon: 'send', disabled: !shot }));
  function make() { const mine = ++turn; draw(app, id, open).then((x) => { if (mine !== turn) { URL.revokeObjectURL(x.url); return; } if (shot) URL.revokeObjectURL(shot.url); shot = x; error = null; l.redraw(); foot(); }, (e) => { if (mine !== turn) return; error = e; l.redraw(); }); }
  foot(); make();
}
