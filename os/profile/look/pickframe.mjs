// 「頭像框」分頁：我在工坊做的、框庫裡的五百多個。縮圖就是套在我自己頭像上的樣子。
import { h, avatar, chips, empty, explain, icon, okImg, waiting } from '../../social/kit.mjs';
import { engine, render, wornBy } from './frames.mjs';
import { cell, grid } from './bits.mjs';

/** 工坊的引擎要一張圖：沒有照片的人把那個字畫成圖 */
function portrait(me, box) {
  if (okImg(me.avatar)) return me.avatar; const probe = avatar({ ...me, avatar: null }, 160, { plain: true }); box.append(probe); const cs = getComputedStyle(probe), c = document.createElement('canvas'), g = c.getContext('2d'); c.width = c.height = 160;
  g.fillStyle = cs.backgroundColor; g.fillRect(0, 0, 160, 160); g.fillStyle = cs.color; g.font = '600 64px ' + cs.fontFamily; g.textAlign = 'center'; g.textBaseline = 'middle'; g.fillText(probe.textContent, 80, 84); probe.remove(); return c.toDataURL('image/png');
}
/** 整圈都很白的框（蕾絲、天使光環）：縮圖後面要墊一點顏色才看得到 */
function pale(c) { const w = c.width, d = c.getContext('2d', { willReadFrequently: true }).getImageData(0, 0, w, w).data; let sum = 0, n = 0; for (let y = 0; y < w; y += 3) for (let x = 0; x < w; x += 3) { const i = (y * w + x) * 4, a = d[i + 3]; if (a < 40 || Math.hypot(x - w / 2, y - w / 2) < w * .34) continue; sum += (d[i] * .3 + d[i + 1] * .59 + d[i + 2] * .11) * a; n += a; } return n > 0 && sum / n > 226; }
export function frameTab({ v, st, me, set, stage }) {
  let FK = null, error = null, going = null, series = '', limit = 48, busy = '', face = '', works = [], favs = [], worn = null, on = false; const first = st.look.frame || null, made = new Map(), urls = new Map(), line = [], cache = new Map(); let drawing = false; const shown = (el, u) => { el.src = u.src; el.classList.add('ok'); el.classList.toggle('pale', u.pale); };
  // 縮圖自己排隊：畫一張約 0.1 秒，正在看的先畫，捲過去的不畫
  const pump = async () => { if (drawing) return; drawing = true; while (line.length && v.alive) { const el = line.pop(), id = el.dataset.id; if (!el.isConnected || !on) continue; try { let u = urls.get(id); if (!u) { const P = await FK.prepare(el.__cfg, 168, { avatar: face, cache }), c = document.createElement('canvas'); c.width = c.height = 168; FK.draw(c.getContext('2d'), P, P.cfg.anim.L * .3, { still: true, auto: true, now: 0 }); if (cache.size > 48) cache.clear(); u = { src: URL.createObjectURL(await new Promise((ok) => c.toBlob(ok))), pale: pale(c) }; urls.set(id, u); } if (el.dataset.id === id) shown(el, u); } catch { /* 這一款畫不出來就留白 */ } await new Promise((ok) => setTimeout(ok)); } drawing = false; };
  const eye = new IntersectionObserver((es) => { for (const e of es) if (e.isIntersecting && !e.target.classList.contains('ok')) { eye.unobserve(e.target); line.push(e.target); } pump(); }, { root: v.body, rootMargin: '160px' });
  const more = new IntersectionObserver((es) => { if (es.some((e) => e.isIntersecting)) { limit += 48; v.redraw(); } }, { root: v.body, rootMargin: '300px' });
  v.on(() => { eye.disconnect(); more.disconnect(); for (const u of urls.values()) URL.revokeObjectURL(u.src); for (const m of made.values()) URL.revokeObjectURL(m.src); });
  const thumb = (id, cfg) => h('img', { key: id, alt: '', ref: (el) => { el.__cfg = cfg; if (el.dataset.id === id) return; el.dataset.id = id; el.classList.remove('ok', 'pale'); const u = urls.get(id); if (u) shown(el, u); else eye.observe(el); } });

  const load = () => (going ||= (async () => { try { error = null; FK = await engine(); face = portrait(me, v.el); await refresh(); } catch (e) { error = e; going = null; } if (v.alive) v.redraw(); })());
  async function refresh() { if (!FK) return; [works, favs] = await Promise.all(['designs', 'favs'].map((k) => FK.db.get(k).then((x) => (Array.isArray(x) ? x : []), () => []))); worn = FK.equipped().me || null; }
  const back = () => { if (document.visibilityState === 'visible' && on) refresh().then(() => v.alive && v.redraw()); }; for (const e of ['visibilitychange', 'wos:uncovered', 'wos:shown']) { document.addEventListener(e, back); v.on(() => document.removeEventListener(e, back)); }
  const wear = (id, cfg) => stage().run(async () => { busy = id; v.redraw(); try { let m = made.get(id); if (!m) { m = await render(cfg); m.src = URL.createObjectURL(m.blob); m.from = id; made.set(id, m); } if (v.alive) set('frame', { ...m, cfg }); } finally { busy = ''; if (v.alive) v.redraw(); } })();
  const item = (id, cfg, label) => cell({ key: id, name: label, on: st.look.frame?.from === id, busy: busy === id, onclick: () => wear(id, cfg) }, thumb(id, cfg));
  const said = (s) => String(s || '').replace(/[・·]/g, ' ');

  function body() {
    if (!FK) return error ? empty({ icon: 'cloud-off', title: '框庫沒有打開', text: explain(error), action: { label: '再試一次', onclick: load, kind: 'ghost' } }) : waiting('正在打開框庫…');
    const all = FK.library(), pick = series === 'fav' ? all.filter((c) => favs.includes(c.src || c.id || c.name)) : series ? all.filter((c) => c.series === series) : all, wearing = worn && !works.some((d) => JSON.stringify(FK.normalize(d.cfg)) === JSON.stringify(FK.normalize(worn))) && !all.some((c) => c.src && c.src === worn.src) ? worn : null;
    return [
      grid('我的頭像框', 'rail', cell({ key: 'none', name: '不戴', on: !st.look.frame, onclick: () => set('frame', null) }, avatar(me, 54, { plain: true })),
        first && cell({ key: 'first', name: said(first.n) || '現在戴的', on: st.look.frame && st.look.frame.m === first.m, onclick: () => set('frame', first) }, ring(me, first)),
        wearing && item('worn', wearing, said(wearing.name) || '工坊裡戴的'), works.slice().sort((a, b) => (b.updated || 0) - (a.updated || 0)).slice(0, 40).map((d) => item('d' + d.id, d.cfg, said(d.name) || '沒取名')),
        cell({ key: 'new', name: '去工坊做', class: 'add', onclick: () => window.WOS?.go?.('Frames.html') }, icon('brush', 24))),
      chips([['', '全部'], favs.length && ['fav', '收藏'], ...FK.SERIES.map((s) => [s.id, s.n])].filter(Boolean), series, (x) => { series = x; limit = 48; v.redraw(); }, { line: true, label: '系列', key: 'series' }),
      grid('框庫', 'frs', pick.slice(0, limit).map((c) => { const id = 'l' + (c.src || c.name); return item(id, c, said(c.name)); }), !pick.length && h('p.so-note', { key: 'none' }, '這裡還沒有。')),
      pick.length > limit && h('i.lo-more', { key: 'more' + limit, ref: (el) => more.observe(el) })
    ];
  }
  const ring = (who, f) => { const a = avatar(who, 54, { plain: true }); a.append(wornBy(who, f, 54, { src: f.src })); return a; };
  return { body, shown(x) { on = x; if (x) load(); },
    /** 存好之後，工坊和其他畫面戴的也換成同一個 */
    async equip(frame) { if (!frame) { const k = await engine().catch(() => null); k?.equip('me', null); worn = null; } else if (frame.cfg) { const k = await engine().catch(() => null); k?.equip('me', frame.cfg); worn = frame.cfg; } } };
}
