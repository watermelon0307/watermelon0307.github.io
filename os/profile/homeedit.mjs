// 佈置主頁：看到的就是發布後的樣子。按住模組拿起來拖，點一下開設定；草稿自動存（這台和伺服器各一份），按「發布」別人才看得到。
//
// 草稿只有本人拿得到（伺服器擋）。兩台裝置同時改：後存的那台會先問要用哪一份，不默默蓋掉。
import { h, btn, icon, iconBtn, textBtn, list, row, field, input, area, chips, segmented, stepper, range, switchRow, waiting, broken, empty, name, pic, css } from '../social/kit.mjs';
import { rpc, me, minor, cache } from '../social/net.mjs';
import { mediaURL, putMedia, pickPhotos, faces } from '../social/media.mjs';
import { go } from '../social/go.mjs';
import { moodText } from '../social/person.mjs';
import { dress, fetchHome, previewAs, SEE } from './home.mjs';
import { applyCSS, settle } from './safecss.mjs';
import { sheetOf, MODS, LAYS, PARTS, INNER, headOf, still } from './homekit.mjs';
await css(import.meta.url, './homeedit.css');

const WAYS = [['h', '半欄'], ['f', '一欄'], ['b', '整版']], rid = () => Math.random().toString(36).slice(2, 8);
const bareOf = (doc) => ({ ...doc, mods: doc.mods.map(({ x, ...m }) => (void x, m)) });
const ASK = new Set(['works', 'lists', 'oshi', 'badges', 'recent', 'vault', 'about', 'board', 'pix', 'likes']);   // 內容要伺服器帶出來的
const seeName = (m, tags) => (m.see === 'tags' ? (m.ids || []).map((i) => tags.find((t) => t.id === i)?.name).filter(Boolean).join('、') || '標籤' : SEE[minor() && m.see === 'all' ? 'friends' : m.see]);

export function openHomeEdit(stage) {
  return stage.push((v) => {
    const store = cache('homedraft', 200000); let r = null, doc = null, err = null, rev = 0, dirty = false, set = false, tags = [], timer = 0, saving = null, pend = false, css2 = [], held = null, off = false;
    const turn = dress(v); v.title('佈置主頁'); v.el.classList.add('he-view');
    const load = async () => {
      try {
        const [x, c] = await Promise.all([fetchHome({ p_draft: true }), rpc('contacts', { p_known: await faces.known() }).catch(() => null)]); r = x; tags = c?.tags || []; rev = x.rev; dirty = x.dirty; set = x.set; doc = x.doc; err = null;
        const had = store.get(); if (had && had.rev === rev) { doc = { ...had.doc, mods: had.doc.mods.map((m) => ({ ...m, x: x.doc.mods.find((y) => y.i === m.i)?.x })) }; pend = true; save(); } else if (had) store.drop();
      } catch (e) { err = e; } if (v.alive) { v.redraw(); bar(); }
    };
    // ---------- 存草稿 ----------
    const touch = (now) => { pend = true; dirty = true; store.set({ rev, doc: bareOf(doc) }); clearTimeout(timer); timer = setTimeout(save, now ? 60 : 900); v.redraw(); bar(); };
    const save = async (publish = false) => {
      clearTimeout(timer); if (saving) { await saving.catch(() => {}); if (!publish && !pend) return true; }
      const run = async () => {
        pend = false; const sent = bareOf(doc); let x;
        try { x = await rpc('home_save', { p_doc: sent, p_publish: publish, p_rev: rev }); } catch (e) { pend = true; off = e.code === 'NET'; if (publish) throw e; if (e.code === 'NET') { timer = setTimeout(save, 8000); bar(); v.redraw(); return false; } stage.fail(e); return false; }
        if (off) { off = false; v.redraw(); } if (x.newer) return clash(x.rev, publish);
        rev = x.rev; set = x.set; if (publish && !pend) dirty = false; if (pend) store.set({ rev, doc: bareOf(doc) }); else store.drop(); bar();
        if (!publish && doc.mods.some((m) => ASK.has(m.t) && (m.x === undefined || m.stale))) fresh().catch(() => {});
        return true;
      };
      saving = run(); try { return await saving; } finally { saving = null; }
    };
    const fresh = async () => { const x = await fetchHome({ p_draft: true }); if (!v.alive || pend) return; for (const m of doc.mods) { const y = x.doc.mods.find((z) => z.i === m.i); m.x = y ? y.x : null; delete m.stale; } v.redraw(); };
    const clash = async (n, publish) => {
      const k = await stage.choose({ title: '另一台裝置也改過', text: '兩邊只能留一份', items: [{ id: 'mine', title: '用這台的' }, { id: 'theirs', title: '用另一台的' }] });
      if (k === 'theirs') { store.drop(); pend = false; await load(); return false; } if (k === 'mine') { rev = n; pend = true; store.set({ rev, doc: bareOf(doc) }); return runAgain(publish); } pend = true; return false;
    };
    const runAgain = async (publish) => { const x = await rpc('home_save', { p_doc: bareOf(doc), p_publish: publish, p_rev: rev }); if (x.newer) return false; rev = x.rev; set = x.set; pend = false; dirty = !publish; store.drop(); bar(); return true; };
    const publish = stage.run(async () => { if (await save(true)) { stage.toast('已發布'); v.close(true); } });
    const see = stage.run(async () => { if (pend) await save(); if (!off) await previewAs(stage); else stage.toast('連上網路後才能預覽'); });
    v.on(() => { clearTimeout(timer); if (pend && doc) save(); }); v.onShow(() => { if (doc && !pend) fresh().catch(() => {}); });

    // ---------- 模組 ----------
    const at = (i) => doc.mods.findIndex((m) => m.i === i);
    const shift = (m, d) => { const a = at(m.i), b = a + d; if (b < 0 || b >= doc.mods.length) return; doc.mods.splice(b, 0, doc.mods.splice(a, 1)[0]); glide(() => touch()); };
    const drop = (m) => { const a = at(m.i); doc.mods.splice(a, 1); touch(); stage.toast('已移除' + (headOf(m) || MODS[m.t].n), { action: { label: '復原', run: () => { doc.mods.splice(Math.min(a, doc.mods.length), 0, m); touch(); } } }); };
    const add = () => {
      const have = new Set(doc.mods.map((m) => m.t)); if (doc.mods.length >= 24) return stage.toast('主頁最多放 24 個模組');
      const s = stage.sheet({ title: '加入模組', body: h('div.he-add', Object.entries(MODS).filter(([k, d]) => !(d.one && have.has(k))).map(([k, d]) => h('button', { key: k, onclick: () => { s.close(); const m = { i: rid(), t: k, w: d.w, see: 'all', d: k === 'board' ? { who: 'friends' } : {} }; doc.mods.push(m); touch(true); setTimeout(() => { v.inner.querySelector(`[data-i="${m.i}"]`)?.scrollIntoView({ block: 'center', behavior: still() ? 'auto' : 'smooth' }); if (OPEN.has(k)) setup(m); }, 240); } }, icon(d.g, 22), h('b', d.n)))) });
    };
    const setup = (m) => openMod({ stage, m, tags, at: () => at(m.i), many: () => doc.mods.length, change: (stale) => { if (stale) m.stale = true; touch(); }, shift: (d) => shift(m, d), drop: () => drop(m), fresh: () => { m.stale = true; touch(true); } });

    // ---------- 拿起來拖 ----------
    const glide = (fn) => { const was = new Map([...v.inner.querySelectorAll('.hm-m')].map((e) => [e.dataset.i, e.getBoundingClientRect()])); fn(); v.redraw.now(); if (still()) return; for (const e of v.inner.querySelectorAll('.hm-m')) { const a = was.get(e.dataset.i), b = e.getBoundingClientRect(); if (a && (Math.abs(a.top - b.top) > 1 || Math.abs(a.left - b.left) > 1)) e.animate([{ translate: `${a.left - b.left}px ${a.top - b.top}px` }, { translate: '0 0' }], { duration: 240, easing: 'cubic-bezier(.2,.8,.2,1)' }); } };
    const lift = (e, m, el) => {
      const R = v.el.getBoundingClientRect(), k = R.width / v.el.offsetWidth || 1, b = el.getBoundingClientRect(), z = Math.min(1, 200 / (b.width / k), 220 / (b.height / k)), g = el.cloneNode(true); g.querySelectorAll('.he-hit,.he-no').forEach((x) => x.remove());
      const hm = v.inner.querySelector('.hm'), wrap = h('div.he-ghost', { key: 'g' }); wrap.className = 'he-ghost ' + hm.className; g.style.cssText = `width:${b.width / k}px;margin:0`; wrap.append(g); v.el.append(wrap); navigator.vibrate?.(8);
      held = { m, wrap, z, k, R, x: e.clientX, y: e.clientY, was: doc.mods.map((x) => x.i).join(), t: 0 }; v.redraw.now(); place(); const tick = () => { if (!held) return; const y = (held.y - R.top) / k, H = v.el.offsetHeight, d = y < 110 ? y - 110 : y > H - 130 ? y - H + 130 : 0; if (d) { v.body.scrollTop += Math.max(-14, Math.min(14, d / 6)); aim(); } held.t = requestAnimationFrame(tick); }; tick();
    };
    const place = () => { const { wrap, x, y, R, k, z } = held; wrap.style.transform = `translate3d(${(x - R.left) / k}px, ${(y - R.top) / k}px, 0) translate(-50%, -30px) scale(${z}) rotate(1.500deg)`; };
    const aim = () => {
      const { m, x, y } = held, flat = v.inner.querySelector('.hm').classList.contains('lay-crate'); let best = null, far = 1e9;
      for (const e of v.inner.querySelectorAll('.hm-m')) { const b = e.getBoundingClientRect(), dx = Math.max(b.left - x, 0, x - b.right), dy = Math.max(b.top - y, 0, y - b.bottom), d = dx + dy; if (d < far) { far = d; best = [e.dataset.i, b, e.classList.contains('w-h')]; } } if (!best || best[0] === m.i) return;
      const side = flat || best[2], after = side ? x > (best[1].left + best[1].right) / 2 : y > (best[1].top + best[1].bottom) / 2, l = doc.mods.filter((q) => q.i !== m.i), n = l.findIndex((q) => q.i === best[0]) + (after ? 1 : 0); l.splice(n, 0, m); if (l.map((q) => q.i).join() === doc.mods.map((q) => q.i).join()) return; doc.mods = l; glide(() => {});
    };
    const land = (ok) => { const q = held; if (!q) return; held = null; cancelAnimationFrame(q.t); q.wrap.remove(); if (ok && q.was !== doc.mods.map((x) => x.i).join()) touch(); else v.redraw(); };
    const grab = (m) => (e) => {
      if (e.button || held) return; const el = e.currentTarget.closest('.hm-m'), t = e.currentTarget, id = e.pointerId, x0 = e.clientX, y0 = e.clientY, grip = !!e.target.closest('.grip'); let go2 = false;
      const up2 = () => { go2 = true; try { t.setPointerCapture(id); } catch { /* 合成事件 */ } lift({ clientX: x0, clientY: y0 }, m, el); }, wait = grip ? (up2(), 0) : setTimeout(up2, 280);
      const mv = (q) => { if (q.pointerId !== id) return; if (go2) { held.x = q.clientX; held.y = q.clientY; place(); aim(); } else if (Math.hypot(q.clientX - x0, q.clientY - y0) > 9) { if (q.pointerType === 'mouse') { clearTimeout(wait); up2(); } else end(q); } };
      const end = (q) => { if (q.pointerId !== id) return; clearTimeout(wait); removeEventListener('pointermove', mv); removeEventListener('pointerup', end); removeEventListener('pointercancel', end); if (go2) { t.__held = Date.now(); land(q.type === 'pointerup'); } };
      addEventListener('pointermove', mv); addEventListener('pointerup', end); addEventListener('pointercancel', end);
    };
    v.body.addEventListener('touchmove', (e) => { if (held) e.preventDefault(); }, { passive: false }); v.body.addEventListener('contextmenu', (e) => { if (e.target.closest('.he-hit')) e.preventDefault(); });
    const wrap = (el, m) => {
      const lock = m.see !== 'all', nm = headOf(m) || MODS[m.t].n; if (held?.m.i === m.i) el.classList.add('he-slot'), el.__p.cls += ' he-slot';
      el.append(h('button.he-hit', { key: 'hit', 'aria-label': '設定' + nm, onpointerdown: grab(m), onclick: (e) => { if (Date.now() - (e.currentTarget.__held || 0) > 400) setup(m); }, onkeydown: (e) => { const d = { ArrowUp: -1, ArrowDown: 1 }[e.key]; if (d && e.altKey) { e.preventDefault(); shift(m, d); } } },
        h('span.grip', { 'aria-hidden': 'true' }, icon('grip-vertical', 17)), lock && h('span.lock', icon(m.see === 'me' ? 'lock' : 'users', 12), seeName(m, tags))));
      return el;
    };
    const blank = (m) => h('p.he-no', { key: 'no' }, ASK.has(m.t) && m.x === undefined ? '載入中' : MODS[m.t].blank || '點一下設定');

    // ---------- 整頁：版型、封面、樣式、名字 ----------
    const layouts = () => { const c = ctx(), few = doc.mods.slice(0, 3); const s = stage.sheet({ title: '版型', body: () => h('div.he-lay', Object.entries(LAYS).map(([k, x]) => h('div', { key: k, class: (doc.lay || 'mist') === k && 'on' }, h('span.th', { 'aria-hidden': 'true', keep: true }, h('div', { inert: true }, sheetOf({ ...doc, lay: k, mods: few }, { ...c, edit: false, w: 342 }))), h('button', { 'aria-pressed': (doc.lay || 'mist') === k, onclick: () => { doc.lay = k; touch(); s.redraw(); } }, h('b', x.n), h('small', x.s))))) }); };
    const cover = () => {
      const c = () => doc.cover || {}, put = (o) => { doc.cover = { ...c(), ...o }; touch(); s.redraw(); }; let up = false;
      const take = stage.run(async () => { const [f] = await pickPhotos({ multi: false, side: 1600 }); if (!f) return; up = true; s.redraw(); try { put({ k: 'img', img: await putMedia(f.data, { name: '', w: f.w, h: f.h }), y: 50 }); } finally { up = false; s.redraw(); } });
      const s = stage.sheet({ title: '封面', body: () => [segmented([['sky', '天空'], ['drift', '漸層'], ['img', '圖片']], c().k || 'sky', (k) => (k === 'img' && !c().img ? take() : put({ k, ...(k === 'drift' && !c().a ? { a: '#8FA9C9', b: '#D9C6CF' } : {}) })), { name: 'cvk', label: '封面' }),
        (c().k || 'sky') === 'sky' && h('p.so-note', { key: 'n' }, '隨時間變化的天空'),
        c().k === 'drift' && h('div.he-duo', { key: 'd' }, [['#8FA9C9', '#D9C6CF'], ['#2F3E63', '#7E6A98'], ['#7FA59B', '#E3DCC2'], ['#C58F88', '#EAD3B4'], ['#1C2438', '#4F7A8C']].map(([a, b]) => h('button', { key: a, 'aria-label': '漸層', 'aria-pressed': c().a === a && c().b === b, style: { background: `linear-gradient(150deg, ${a}, ${b})` }, onclick: () => put({ a, b }) })), h('input', { type: 'color', value: c().a, 'aria-label': '顏色一', onchange: (e) => put({ a: e.currentTarget.value }) }), h('input', { type: 'color', value: c().b, 'aria-label': '顏色二', onchange: (e) => put({ b: e.currentTarget.value }) })),
        c().k === 'img' && [h('div.he-img', { key: 't' }, btn(up ? '上傳中' : '更換圖片', take, { icon: 'image', disabled: up })), field('上下位置', range(c().y ?? 50, (y) => put({ y }), { label: '上下位置' }), { key: 'y' }), field('壓暗', range(c().dim || 0, (dim) => put({ dim }), { max: 60, label: '壓暗' }), { key: 'dim' }), list(switchRow({ key: 'mv', title: '緩慢移動', on: !!c().mv, onchange: (mv) => put({ mv }) }))]] });
    };
    const styles = () => { const s = stage.sheet({ title: '樣式', body: () => [h('div.he-duo', { key: 'c' }, ['#5F7FB0', '#A2606C', '#5E8A7C', '#A98B45', '#7D6FA8', '#C07A58'].map((a) => h('button', { key: a, 'aria-label': '主題色', 'aria-pressed': doc.acc === a, style: { background: a }, onclick: () => { doc.acc = a; touch(); s.redraw(); } })), h('input', { type: 'color', value: doc.acc || '#5f7fb0', 'aria-label': '自選顏色', onchange: (e) => { doc.acc = e.currentTarget.value; touch(); s.redraw(); } }), doc.acc && h('button.txt', { key: 'x', onclick: () => { delete doc.acc; touch(); s.redraw(); } }, '用預設')),
      list(row({ key: 'css', title: '自訂樣式', value: doc.css?.length ? doc.css.length + ' 項' : '未設定', onclick: () => { s.close(); import('./looks.mjs').then((m) => m.openCSS(stage, { v: doc.css, parts: PARTS, set: (x) => { if (x) doc.css = x; else delete doc.css; touch(); } }), (e) => stage.fail(e)); } }))] }); };
    const person = async () => {
      const k = await stage.choose({ title: '名字與頭像', items: [{ id: 'face', title: '頭像', icon: 'image' }, { id: 'sign', title: '簽名', icon: 'pencil' }, { id: 'nick', title: '暱稱', icon: 'user' }, { id: 'frame', title: '頭像框', icon: 'sparkles' }, { id: 'mood', title: '狀態', icon: 'smile' }] }); if (!k) return;
      if (k === 'frame') return go(stage, 'outfit', { tab: 'frame' }); if (k === 'mood') return go(stage, 'mood');
      if (k === 'face') { const p = await (await import('../social/add.mjs')).changeFace(stage); if (p) { r.who = { ...r.who, avatar: p.avatar }; v.redraw(); } return; }
      const t = await stage.ask(k === 'sign' ? { title: '簽名', value: r.who.sign, max: 60 } : { title: '暱稱', value: r.who.nickname, max: 24, allowEmpty: false }); if (t == null) return;
      if (k === 'nick') await window.WarmthLink.setProfile(t, null); else await rpc('profile_set', { p_sign: t }); r.who = { ...r.who, ...(k === 'nick' ? { nickname: t } : { sign: t }) }; v.redraw();
    };
    const menu = (e) => stage.menu(e.currentTarget, [{ icon: 'user', label: '名字與頭像', run: () => person().catch((x) => stage.fail(x)) }, { icon: 'eye', label: '別人眼中的我', run: () => see({}) }, '-',
      dirty && set && { icon: 'undo', label: '回到發布的版本', run: async () => { if (!(await stage.confirm({ title: '放棄草稿？', text: '還沒發布的修改都會刪除，無法復原。', ok: '放棄', danger: true }))) return; try { await rpc('home_save', { p_doc: null }); store.drop(); pend = false; clearTimeout(timer); await load(); } catch (x) { stage.fail(x); } } },
      { icon: 'trash', label: '清空模組', bad: true, run: () => { const old = doc.mods; doc.mods = []; touch(); stage.toast('已清空', { action: { label: '復原', run: () => { doc.mods = old; touch(); } } }); } }]);

    const ctx = () => ({ stage, who: { ...r.who, avatar: r.who.avatar || me()?.avatar }, mine: true, live: false, edit: true, w: Math.min(620, (v.body.clientWidth || innerWidth) - 48), mood: moodText(r.who.mood) });
    const bar = () => { if (!doc) return; v.right(iconBtn('more', '更多', menu), textBtn(set && !dirty ? '已發布' : '發布', publish, { disabled: set && !dirty })); v.foot(h('nav.he-bar', { key: 'bar', 'aria-label': '佈置' }, [['plus', '加入', add], ['layout-grid', '版型', layouts], ['image', '封面', cover], ['palette', '樣式', styles], ['eye', '預覽', see]].map(([g, t, f]) => h('button', { key: t, onclick: f }, icon(g, 21), h('span', t))))); };
    v.draw(() => {
      if (!doc) { v.el.classList.add('plain'); return err ? broken(err, load) : waiting(); } v.el.classList.remove('plain'); v.el.dataset.lay = doc.lay || 'mist'; requestAnimationFrame(turn);
      const el = sheetOf(doc, ctx(), { wrap, body: blank }); requestAnimationFrame(() => { const x = v.inner.querySelector('.hm'); if (x) css2 = settle(x, doc.css, applyCSS(x, doc.css, css2, PARTS), PARTS, INNER(doc)); });
      return [off && h('p.hm-off', { key: 'off', role: 'status' }, '離線中，草稿已保留'), el, h('button.he-who', { key: 'who', 'aria-label': '名字與頭像', onclick: () => person().catch((x) => stage.fail(x)) }), !doc.mods.length && empty({ icon: 'layout-grid', title: '還沒有模組', action: { label: '加入', onclick: add } })];
    }); load();
  });
}

// ---------- 一個模組的設定 ----------
const OPEN = new Set(['song', 'notice', 'quote', 'text', 'photo', 'count', 'chars', 'games', 'likes']);
const LEN = (t, max) => [...String(t || '')].slice(0, max).join('');
function openMod({ stage, m, tags, at, many, change, shift, drop, fresh }) {
  m.d ||= {}; const d = m.d, D = MODS[m.t], put = (k, x) => { if (x === '' || x == null || x === false) delete d[k]; else d[k] = x; change(); };
  const text = (k, label, max, o = {}) => field(label, (o.multi ? area : input)({ value: d[k] || '', max, placeholder: o.placeholder, rows: o.rows, tall: 260, oninput: (t) => put(k, LEN(t, max)) }), { key: k });
  const img = (k, label) => { const take = stage.run(async () => { const [f] = await pickPhotos({ multi: false, side: 1400 }); if (!f) return; put(k, await putMedia(f.data, { w: f.w, h: f.h })); s.redraw(); }); return h('div.he-img', { key: k + (d[k] || '') }, d[k] && pic(() => mediaURL(d[k]), { key: d[k], keep: true }), btn(d[k] ? '更換' + label : '選擇' + label, take, { icon: 'image' }), d[k] && btn('移除', () => { put(k, null); s.redraw(); }, { kind: 'text' })); };
  const out = (label, value, run) => list(row({ key: 'go', title: label, value, onclick: () => { s.close(); Promise.resolve(run()).catch((e) => stage.fail(e)); } }));
  const how = (label, min, max, def) => h('div.he-line', { key: 'n' }, h('span', label), stepper(d.n || def, (n) => { d.n = n; change(true); s.redraw(); }, { min, max, label }));
  const pickOf = (o) => many2({ stage, d, s: () => s, change, ...o });
  const kinds = {
    about: () => out('我的名片', '', () => go(stage, 'cards')), works: () => [how('顯示幾件', 1, 12, 6), out('管理作品', '', () => import('./works.mjs').then((k) => k.openWorks(stage, { mine: true })))], oshi: () => [how('顯示幾位', 1, 8, 8), out('推角圖鑑', '', () => go(stage, 'oshi'))], recent: () => how('顯示幾則', 1, 5, 3),
    lists: () => [pickOf({ key: 'l', max: 6, empty: '還沒有坑單', load: async () => { const { den } = await import('../den/store.mjs'); await den.ready(); return den.lists().filter((l) => !['oshi', 'vault', 'goods', 'nest', 'oc', 'ocpast'].includes(l.kind)).map((l) => ({ id: l.id, t: l.title, s: { me: '僅自己可見', friends: '好友', public: '公開', picked: '部分好友' }[l.see] || '' })); }, note: '不選就全部顯示。誰看得到依坑單自己的設定。' })],
    vault: () => [pickOf({ key: 'l', max: 6, empty: '還沒有收藏', load: async () => { const [{ pieces }, { den }] = await Promise.all([import('../den/made.mjs'), import('../den/store.mjs')]); await den.ready(); return pieces().filter((p) => p.raw ? !p.raw.hide : true).map((p) => ({ id: p.id, t: p.title, s: '' })); }, note: '只有設成「放到主頁」的收藏會出現。' }), out('虛擬收藏', '', () => go(stage, 'vault'))],
    badges: () => [badgePick({ stage, d, s: () => s, change })], likes: () => likeEdit(d, () => s, change), notice: () => text('x', '內容', 200, { multi: true, rows: 3 }), quote: () => [text('x', '一句話', 120, { multi: true, rows: 2 }), text('by', '出處', 40, { placeholder: '選填' })],
    board: () => h('div.he-line', { key: 'w' }, h('span', '誰可以留言'), segmented([['friends', '好友'], ['met', '看得到的人']], d.who || 'friends', (w) => { d.who = w; change(true); s.redraw(); }, { name: 'bw', label: '誰可以留言' })),
    song: () => [text('t', '曲名', 40), text('by', '歌手', 40, { placeholder: '選填' }), text('x', '想說的', 80, { placeholder: '選填' }), list(row({ key: 'snd', title: '音樂檔案', value: d.snd ? '已上傳' : '未上傳', onclick: () => import('./looks.mjs').then((k) => k.openMusic(stage, { v: d.snd ? d : { t: d.t, by: d.by }, set: (x) => { for (const y of ['snd', 'secs', 'ok']) delete d[y]; if (x) Object.assign(d, x); change(); s.redraw(); } }), (e) => stage.fail(e)) })), img('img', '封面圖')],
    count: () => [text('x', '名稱', 30), field('日期', input({ type: 'date', value: d.d || '', onchange: (t) => put('d', t) }), { key: 'd' }), list(switchRow({ key: 'y', title: '每年重複', on: !!d.y, onchange: (y) => put('y', y) }))],
    photo: () => [img('img', '照片'), text('x', '說明', 60, { placeholder: '選填' })], text: () => [text('h', '標題', 30, { placeholder: '選填' }), text('x', '內容', 1200, { multi: true, rows: 5 })],
    chars: () => rowEdit({ stage, d, s: () => s, change, max: 12, add: '加入角色', parts: [['n', '名字', 24], ['x', '一句話', 60]], pic: true, from: async () => { const l = (await window.WOS.api('/api/characters')).filter((c) => c?.id && c.name && c.kind !== 'npc' && !c.data?.sandbox); if (!l.length) return stage.toast('還沒有角色'); const k = await stage.choose({ title: '選擇角色', text: '只帶入名字，不含圖片與設定', items: l.map((c) => ({ id: String(c.id), title: name(c.name) })) }); return k && { n: LEN(l.find((c) => String(c.id) === k).name, 24) }; } }),
    games: () => rowEdit({ stage, d, s: () => s, change, max: 8, add: '加入遊戲', parts: [['g', '遊戲', 30], ['n', '遊戲暱稱', 30], ['s', '伺服器', 20], ['h', '常在時段', 30]] }),
    pix: () => [text('x', '說明', 30, { placeholder: '選填' }), out('像素形象', '', () => go(stage, 'outfit', { tab: 'pixel' }))]
  };
  const who = async () => {
    const k = await stage.choose({ title: '誰可以看', value: m.see, items: [...Object.entries(SEE).filter(([x]) => x !== 'all' || !minor()).slice(0, -1).map(([x, t]) => ({ id: x, title: t })), tags.length > 0 && { id: 'tags', title: '指定標籤' }, { id: 'me', title: SEE.me }] }); if (!k) return;
    if (k === 'tags') { let ids = [...(m.ids || [])]; const q = stage.sheet({ title: '指定標籤', body: () => chips(tags.map((t) => [t.id, t.name]), ids, (x) => { ids = x; q.redraw(); q.foot(btn('完成', () => q.close(true), { kind: 'main', disabled: !ids.length })); }, { multi: true, label: '標籤' }), foot: btn('完成', () => q.close(true), { kind: 'main', disabled: !ids.length }) }); if (!(await q.done) || !ids.length) return; m.ids = ids; } else delete m.ids;
    m.see = k; change(); s.redraw();
  };
  const bad = MODS[m.t].to; const s = stage.sheet({ title: D.n, body: () => [
    bad && ASK.has(m.t) && m.x === null && h('div.he-none', { key: 'none' }, h('p', D.blank), btn(bad[0], () => { s.close(); bad[1](stage); }, { small: true })),
    kinds[m.t]?.(),
    h('div.he-line', { key: 'w' }, h('span', '大小'), segmented(WAYS, m.w || 'f', (w) => { m.w = w; change(); s.redraw(); }, { name: 'mw', label: '大小' })),
    list(row({ key: 'see', title: '誰可以看', value: seeName(m, tags), onclick: () => who().catch((e) => stage.fail(e)) }), m.t !== 'text' && row({ key: 'n', title: '標題', value: name(m.n || D.n), onclick: async () => { const t = await stage.ask({ title: '標題', value: m.n || '', placeholder: D.n, max: 8 }); if (t == null) return; if (t) m.n = t; else delete m.n; change(); s.redraw(); } })),
    h('div.he-mv', { key: 'mv' }, btn('往前', () => { shift(-1); s.redraw(); }, { icon: 'arrow-up', disabled: at() <= 0, small: true }), btn('往後', () => { shift(1); s.redraw(); }, { icon: 'arrow-down', disabled: at() >= many() - 1, small: true }), btn('移除', () => { s.close(); drop(); }, { icon: 'trash', kind: 'bad', small: true }))
  ], onClose: () => { if (m.stale) fresh(); } });
}
/** 從一份清單挑幾個，照點的順序排 */
const kept = new WeakMap();
function many2({ stage, d, s, change, max, load, note, empty: none }) {
  let q = kept.get(d); if (!q) { q = { l: null }; kept.set(d, q); load().then((l) => { q.l = l; s()?.redraw(); }, (e) => { q.l = []; stage.fail(e); }); }
  if (!q.l) return h('p.so-note', { key: 'w' }, '載入中'); if (!q.l.length) return h('p.so-note', { key: 'w' }, none); const on = d.l || [];
  return h('div', { key: 'many' }, h('div.he-many', { key: 'l' }, q.l.map((x) => { const n = on.indexOf(x.id); return h('button', { key: x.id, 'aria-pressed': n >= 0, onclick: () => { const l = n >= 0 ? on.filter((y) => y !== x.id) : [...on, x.id]; if (l.length > max) return stage.toast('最多選 ' + max + ' 個'); if (l.length) d.l = l; else delete d.l; change(true); s().redraw(); } }, h('i', n >= 0 ? String(n + 1) : ''), h('b.so-clip', { 'data-no-hans': '' }, x.t), x.s && h('small', x.s)); })), h('p.so-note', { key: 'note' }, note));
}
function badgePick({ stage, d, s, change }) {
  let q = kept.get(d); if (!q) { q = { l: null }; kept.set(d, q); import('./badges.mjs').then(async (m) => { q.m = m; q.l = await m.myBadges(); s()?.redraw(); }).catch((e) => { q.l = []; stage.fail(e); }); }
  if (!q.l) return h('p.so-note', { key: 'w' }, '載入中'); const on = d.l || [];
  return h('div', { key: 'bp' }, h('div.bd-grid.he-bd', q.l.map((b) => { const n = on.indexOf(b.id); return h('button', { key: b.id, 'aria-pressed': n >= 0, onclick: () => { const l = n >= 0 ? on.filter((y) => y !== b.id) : [...on, b.id]; if (l.length > 6) return stage.toast('最多選 6 枚'); if (l.length) d.l = l; else delete d.l; change(true); s().redraw(); } }, q.m.badgeArt(b.id), h('b', b.name), n >= 0 && h('i', String(n + 1))); })), h('p.so-note', '最多 6 枚，不選就顯示最近得到的'));
}
function likeEdit(d, s, change) {
  const l = d.l || []; let t = ''; const put = (x) => { if (x.length) d.l = x; else delete d.l; change(true); s().redraw(); }, add = () => { const x = LEN(t.trim(), 16); if (!x || l.some((y) => y.t === x) || l.length >= 16) return; put([...l, { t: x, v: 3 }]); requestAnimationFrame(() => { const i = s().body.querySelector('.he-new input'); if (i) { i.value = ''; i.focus(); } }); };
  return h('div', { key: 'lk' }, h('div.he-new', { key: 'n' }, input({ value: '', max: 16, placeholder: '新增一個', label: '新增興趣', oninput: (x) => { t = x; }, onenter: add }), btn('加入', add, { small: true })),
    l.length > 0 ? h('ul.he-likes', { key: 'l' }, l.map((x, i) => h('li', { key: x.t }, h('b.so-clip', { 'data-no-hans': '' }, x.t), range(x.v || 3, (v) => { l[i] = { ...x, v }; d.l = l; change(); }, { min: 1, max: 5, label: x.t + '的喜歡程度' }), h('button.so-ib', { 'aria-label': '移除' + x.t, onclick: () => put(l.filter((y) => y !== x)) }, icon('x', 17))))) : h('p.so-note', { key: 'e' }, '沒填就顯示名片上的標籤'));
}
/** 一筆一筆的小表：AI 角色、遊戲 */
function rowEdit({ stage, d, s, change, max, add, parts, pic: hasPic, from }) {
  const l = d.l || (d.l = []), done = () => { change(); s().redraw(); }; if (!l.length) delete d.l;
  const one = async (x, i) => {
    const o = { ...x }; const q = stage.sheet({ title: i < 0 ? add : '編輯', body: () => [parts.map(([k, t, n], j) => field(t, input({ value: o[k] || '', max: n, placeholder: j ? '選填' : '', oninput: (y) => { o[k] = y; ok(); } }), { key: k })), hasPic && h('div.he-img', { key: 'i' + (o.img || '') }, o.img && pic(() => mediaURL(o.img), { key: o.img, keep: true }), btn(o.img ? '更換圖片' : '上傳圖片', stage.run(async () => { const [f] = await pickPhotos({ multi: false, square: true, side: 400 }); if (!f) return; o.img = await putMedia(f.data, { w: f.w, h: f.h }); q.redraw(); }), { icon: 'image' }), o.img && btn('移除', () => { delete o.img; q.redraw(); }, { kind: 'text' }))] });
    const ok = () => q.foot(i >= 0 && btn('刪除', () => q.close('drop'), { kind: 'bad' }), btn('完成', () => q.close('ok'), { kind: 'main', disabled: !String(o[parts[0][0]] || '').trim() })); ok();
    const r = await q.done; const cur = d.l || []; if (r === 'drop') { cur.splice(i, 1); d.l = cur; } else if (r === 'ok') { const y = Object.fromEntries(Object.entries(o).map(([k, z]) => [k, String(z).trim()]).filter(([, z]) => z)); if (i < 0) cur.push(y); else cur[i] = y; d.l = cur; } else return; if (!d.l.length) delete d.l; done();
  };
  const rows = d.l || [];
  return h('div', { key: 'rows' }, rows.length > 0 && list(rows.map((x, i) => row({ key: i, title: name(x[parts[0][0]]), sub: x[parts[1][0]] ? name(x[parts[1][0]]) : '', onclick: () => one(x, i) }))), rows.length < max && h('div.he-mv', { key: 'a' }, btn(add, () => one({}, -1), { small: true, icon: 'plus' }), from && btn('從角色選', stage.run(async () => { const o = await from(); if (o) one(o, -1); }), { small: true })));
}
