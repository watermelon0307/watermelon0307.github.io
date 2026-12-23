// 朋友圈頂部的封面和個人主頁是同一張：讀 home_brief 來畫，在朋友圈換封面就寫回 home_cover。
// 主頁沒設定過、離線、伺服器還沒更新：照朋友圈原本那一張，換封面照舊只存這台。
import { rpc, cache, pid } from '../social/net.mjs';
import { mediaURL, putMedia, shrink } from '../social/media.mjs';

const PAIRS = [['#1C2C5E', '#8C7A78'], ['#241B4A', '#6B5AA8'], ['#12305A', '#3E7FA6'], ['#2B3A66', '#A58A8E']];   // 朋友圈那四張底圖對到主頁的漸層
const pair = (c) => PAIRS.findIndex(([a, b]) => c?.k === 'drift' && c.a?.toUpperCase() === a && c.b?.toUpperCase() === b);
export function moments(inst, redraw) {
  const store = cache('homecover', 4000), got = new Map(), urls = new Map(), had = store.get(); if (had) got.set(pid(), had); let sky = null, skyAt = -1;
  const load = async (id) => { if (got.has('?' + id)) return; got.set('?' + id, 1); try { const r = await rpc('home_brief', { p_user: id }); got.set(id, r?.set ? r.cover || { k: 'sky' } : null); if (id === pid()) { if (r?.set) store.set(got.get(id)); else store.drop(); } redraw(); } catch { /* 照原本那一張 */ } };
  const art = (c) => {
    if (!c) return ''; if (c.k === 'img') { if (!urls.has(c.img)) { urls.set(c.img, ''); mediaURL(c.img).then((u) => { urls.set(c.img, u); redraw(); }, () => {}); } const u = urls.get(c.img), d = (c.dim || 0) / 100; return u && `linear-gradient(rgba(12,18,32,${d}), rgba(12,18,32,${d})), url("${u}") center ${c.y ?? 50}% / cover no-repeat`; }
    const i = pair(c); if (i >= 0) return inst.COVERS[i]; if (c.k === 'drift') return `linear-gradient(150deg, ${c.a}, ${c.b})`;
    const hr = new Date().getHours(); if (skyAt !== hr) { skyAt = hr; import('./homesky.mjs').then((m) => { const x = m.skyOf(Date.now(), true); x.setAttribute('xmlns', 'http://www.w3.org/2000/svg'); x.setAttribute('width', 390); x.setAttribute('height', 400); sky = 'url("data:image/svg+xml,' + encodeURIComponent(new XMLSerializer().serializeToString(x)) + '") center 90% / cover no-repeat'; redraw(); }, () => {}); } return sky || '';
  };
  const write = async (c) => { const was = got.get(pid()); got.set(pid(), c); redraw(); try { await rpc('home_cover', { p_cover: c }); store.set(c); return true; } catch (e) { got.set(pid(), was || null); redraw(); if (e.code !== 'MISSING') inst.flash(e.message || '封面沒有存到主頁'); return false; } };
  const vals = inst.renderVals.bind(inst), pickFile = inst.onCover.bind(inst);
  inst.onCover = async (e) => {
    const f = e?.target?.files?.[0]; if (!f) return; if (!navigator.onLine) return pickFile(e); try { const x = await shrink(f, { side: 1600 }), id = await putMedia(x.data, { w: x.w, h: x.h }); inst.setState({ sheet: '' }); if (await write({ k: 'img', img: id, y: 50 })) inst.flash('封面已更換，主頁也是這一張'); } catch (x) { inst.flash(x.message || '這張圖片讀不出來'); } finally { try { e.target.value = ''; } catch { /* 選單已關 */ } }
  };
  inst.renderVals = () => {
    const out = vals(), s = inst.state, mine = art(got.get(pid())), who = /^u_/.test(s.filter || '') ? s.filter.slice(2) : ''; load(pid());
    if (mine && out.pc) out.pc.cover = mine; if (mine && out.pg) out.pg.cover = mine;
    if (who) { load(who); const c = art(got.get(who)); if (c && out.pc?.f) out.pc.f.cover = c; }
    if (out.sh?.covers) { const now = got.get(pid()), at = now ? pair(now) : -2; out.sh.covers = out.sh.covers.map((x, i) => ({ ...x, on: at > -2 ? String(at === i) : x.on, go: () => { x.go(); write({ k: 'drift', a: PAIRS[i][0], b: PAIRS[i][1] }); } })); if (now) out.sh.hasImg = false; }
    return out;
  };
  document.addEventListener('wos:shown', () => { got.delete('?' + pid()); redraw(); });
}
