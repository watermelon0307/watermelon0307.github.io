// 個人主頁：openHome(stage, { user })。user 是好友系統裡的編號，不給就是自己的。
//
// 內容一次拿齊（rpc home）：誰、版面、每個模組給我看的內容。看不到的模組伺服器不會提。
// 沒布置過的人也有一頁：天空、名字、有公開內容的模組。音樂只有按了才播。
import { h, btn, iconBtn, icon, empty, waiting, broken, name, nameOf } from '../social/kit.mjs';
import { rpc, pid, me, minor, cache, watch } from '../social/net.mjs';
import { faces, vault } from '../social/media.mjs';
import { go } from '../social/go.mjs';
import { moodText, apply, befriended, chat } from '../social/person.mjs';
import { applyCSS, settle } from './safecss.mjs';
import { sheetOf, cover, face, title, tall, hush, PARTS, INNER } from './homekit.mjs';

export const SEE = { all: '公開', friends: '好友', me: '僅自己可見' };
const wide = (v) => Math.min(620, (v.body.clientWidth || innerWidth) - 48);
/** 封面伸到頂列後面，往上捲過封面才出現底色與名字 */
export function dress(v) {
  v.el.classList.add('hm-view'); const turn = () => { const n = v.inner.querySelector('.hm-name'), y = n ? n.getBoundingClientRect().bottom - v.el.getBoundingClientRect().top : 999; v.el.classList.toggle('stuck', y < 64); };
  v.body.addEventListener('scroll', turn, { passive: true }); const ro = new ResizeObserver(() => v.redraw()); ro.observe(v.body); v.on(() => ro.disconnect()); let was = document.documentElement.className; const mo = new MutationObserver(() => { const now = document.documentElement.className; if (now !== was) { was = now; v.redraw(); } }); mo.observe(document.documentElement, { attributes: true, attributeFilter: ['class'] }); v.on(() => mo.disconnect()); return turn;
}
/** 拿一頁回來，頭像補上 */
export async function fetchHome(args) { const r = await rpc('home', args); if (r.who) { await faces.fill([r.who]); if (r.who.avatar) vault.set('face', r.who.id, { u: r.who.avatar, at: Date.now() }).catch(() => {}); } for (const m of r.doc?.mods || []) if (m.t === 'board' && m.x?.l?.length) await faces.fill(m.x.l.map((g) => g.who)); return r; }

/** 選一種人，看那個人會看到的樣子（用草稿） */
export async function previewAs(stage) {
  let tags = []; try { tags = (await rpc('contacts', { p_known: await faces.known() })).tags || []; } catch { /* 沒有標籤也能看 */ }
  const k = await stage.choose({ title: '別人眼中的我', items: [{ id: 'other', title: '不是好友的人' }, { id: 'friend', title: '好友' }, ...tags.map((t) => ({ id: t.id, title: name(t.name), sub: '標籤' }))] });
  if (k) openHome(stage, { as: k, asName: k === 'other' ? '不是好友的人' : k === 'friend' ? '好友' : tags.find((t) => t.id === k)?.name });
}
export function openHome(stage, { user, as, asName } = {}) {
  const id = user && user !== pid() ? user : null, mine = !id, preview = !!as, store = cache('home.' + (id || 'me'), 400000);
  return stage.push((v) => {
    let r = preview ? null : store.get(), err = null, old = !!r, hut = false, css = [];
    const turn = dress(v);
    const load = async () => {
      try { r = await fetchHome({ p_user: id, p_as: as || null, p_draft: !!as }); err = null; old = false; if (!preview) store.set({ ...r, who: { ...r.who, avatar: '' } }); }
      catch (e) { err = e; if (e.code !== 'NET') { r = null; store.drop(); } }
      if (v.alive) v.redraw();
    };
    if (id) import('../den/room.mjs').then((m) => m.open(id)).then((x) => { hut = x; if (hut && v.alive) v.redraw(); }, () => {});
    v.on(watch('home', () => load()).stop); v.on(hush); v.onHide(hush); v.onShow(() => load());
    if (old) vault.get('face', r.who.id).then((f) => { if (f?.u && r?.who && !r.who.avatar) { r.who.avatar = f.u; if (v.alive) v.redraw(); } }, () => {});
    const p = () => r.who;
    const add = stage.run(async () => { const x = await apply(stage, p()); if (!x) return; if (x.state === 'not_found') return stage.toast('對方暫不接受申請'); if (x.state === 'friend') befriended(stage, x.room); else stage.toast('申請已送出'); await load(); });
    const talk = stage.run(async () => chat((await rpc('direct', { p_friend: p().id })).room));
    const acts = () => {
      const s = p().state, a = []; if (mine) return a;
      if (s === 'friend') a.push({ k: 'talk', n: '傳訊息', g: 'message', main: true, run: talk }); else if (s === 'pending_out') a.push({ k: 'wait', n: '等待通過', g: 'hourglass', off: true }); else if (s === 'pending_in') a.push({ k: 'in', n: '回應申請', g: 'user-plus', main: true, run: () => go(stage, 'requests') }); else a.push({ k: 'add', n: '加好友', g: 'user-plus', main: true, run: add });
      if (hut) a.push({ k: 'nest', n: '小窩', g: 'door-open', run: () => go(stage, 'nest', { user: { id: p().id, nickname: nameOf(p()) } }) }); return a;
    };
    const who = async () => { const k = await stage.choose({ title: '誰可以看主頁', value: r.see, items: Object.entries(SEE).filter(([x]) => x !== 'all' || !minor()).map(([x, n]) => ({ id: x, title: n, sub: x === 'all' ? '認識你的人與查到你的人' : '' })) }); if (!k || k === r.see) return; await rpc('home_see', { p_see: k }); await load(); stage.toast('已設為' + SEE[k]); };
    const menu = (e) => stage.menu(e.currentTarget, mine ? [
      { icon: 'eye', label: '別人眼中的我', run: () => previewAs(stage) }, { icon: 'lock', label: '誰可以看', sub: SEE[minor() && r.see === 'all' ? 'friends' : r.see], run: () => who().catch((x) => stage.fail(x)) }, '-',
      { icon: 'palette', label: '我的作品', run: () => import('./works.mjs').then((m) => m.openWorks(stage, { user: p(), mine: true })) }, { icon: 'award', label: '我的徽章', run: () => import('./badges.mjs').then((m) => m.openBadges(stage)) }
    ] : [{ icon: 'id-card', label: '名片', run: () => go(stage, 'person', { id: p().id, person: p().state === 'friend' ? undefined : p() }) }, { icon: 'flag', label: '檢舉主頁', run: () => go(stage, 'report', { user: p().id, kind: r.set ? 'home' : 'account', ref: r.set ? p().id : null, name: nameOf(p()) }) }]);
    v.draw(() => {
      v.right(null);
      if (!r) { v.title(mine ? '我的主頁' : '個人主頁'); v.el.classList.add('plain'); if (err?.code === 'LINK_NOT_FOUND') return empty({ icon: 'door-open', title: '找不到這個主頁', text: '可能已停用，或你們還不認識' }); return err ? broken(err, load) : waiting(); }
      v.el.classList.remove('plain'); const w = r.who; v.title(name(nameOf(w))); v.el.dataset.lay = r.doc?.lay || 'mist'; requestAnimationFrame(turn);
      if (!preview) v.right(mine && !r.shut && iconBtn('brush', '佈置主頁', () => go(stage, 'homeedit')), iconBtn('more', '更多', menu));
      const ctx = { stage, who: mine ? { ...w, avatar: w.avatar || me()?.avatar } : w, mine: mine && !preview, live: !preview, w: wide(v), mood: moodText(w.mood), acts: preview ? [] : acts(), reload: load };
      const eye = preview && h('p.hm-eye', { key: 'eye', role: 'status' }, icon('eye', 15), name(asName || '好友'), '看到的樣子');
      if (r.shut) return [eye, h('div.hm.lay-mist', { key: 'shut', class: tall(nameOf(r.who)) && 'vn' }, h('header.hm-top', cover({ k: 'sky' }), title(ctx), h('div.hm-me', face(ctx, 84), h('div.hm-say', h('p.hm-sign', preview ? '主頁沒有對這些人公開' : '主頁沒有對你公開'), ctx.acts.length > 0 && h('div.hm-acts', ctx.acts.map((a) => h('button', { key: a.k, class: a.main && 'main', disabled: !!a.off, onclick: a.run }, icon(a.g, 17), a.n)))))))];
      const bare = !(r.doc.mods || []).some((m) => m.x); if (mine && !preview && !r.set) ctx.end = h('div.hm-start', { key: 'st' }, h('p', bare ? '這裡還很空' : '這是預設的樣子'), btn('佈置主頁', () => go(stage, 'homeedit'), { kind: 'main' }));
      if (r.held) ctx.end = h('p.hm-held', { key: 'held', role: 'status' }, '主頁因檢舉暫時只有你看得到');
      const el = sheetOf(r.doc, ctx); requestAnimationFrame(() => { if (!r?.doc) return; const at = v.inner.querySelector('.hm'); if (at) css = settle(at, r.doc.css, applyCSS(at, r.doc.css, css, PARTS), PARTS, INNER(r.doc)); });
      return [eye, err && h('p.hm-off', { key: 'off', role: 'status' }, '離線內容'), el];
    });
    load();
  });
}
