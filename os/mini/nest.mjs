// 共享空間：一間大家一起佈置的房間。看的時候是一間會跟著白天晚上變的房間，按「佈置」才開始搬東西。
//
// 資料：room 一間（slot 空的那筆是住著的，slot 'look' 是收著的樣子；data 見 nest-room.mjs），visit 腳印（slot step，一人一筆，一直更新）和小紙條（slot note）。
// 每搬一件就存一件（只送那一件的鍵），另一個人同時搬別的不會互相蓋掉；手上正在搬的位置走 here 標記，對方看得到它在動。
import { h, area as text, avatar, btn, chips, css, empty, icon, iconBtn, list, row, segmented, switchRow, time } from '../social/kit.mjs';
import { cache, pid } from '../social/net.mjs';
import { here } from './here.mjs';
import { lockBar, locked, oops } from './parts.mjs';
import { pickPhotos, photo } from './album-photos.mjs';
import { beside, farmOf, pixel, seasonNow } from './pet-kit.mjs';
import { petBust } from './pet-draw.mjs';
import { petMood, petSpec } from './pet-state.mjs';
import { hex, seeded, step } from './pix.mjs';
import { GOODS, SETS, goodPix } from './nest-goods.mjs';
import { FLOORS, LIGHTS, PATS, PH, PW, S, SKIES, arrange, compose, flat, mini, pieces, settle, skyPix, spot, toneOf } from './nest-room.mjs';
import { LOOKS, LOOK_KEYS, change, fromTheme } from './nest-looks.mjs';
import { cell, nestScene } from './nest-scene.mjs';

await css(import.meta.url, './pet.css'); await css(import.meta.url, './nest.css');
const TINT = ['#9DB3C8', '#7F9FB8', '#6E8F7A', '#8FB07F', '#C9C58E', '#E6CDA4', '#D9A06B', '#B07A4C', '#D9A58B', '#C4574E', '#E98B9E', '#B9A3CF', '#5F6C86', '#F5EFE4', '#4B4F5C'];
const WALLS = ['#F4F1EA', '#E4EAF0', '#DCEAF0', '#DDE8DF', '#E6E7D4', '#EFE5D0', '#F1DFC2', '#F3DDD6', '#EADFEB', '#D6DCE8', '#B9C7D6', '#8FA0B5'], WOODS = ['#F0E6D6', '#EADCC2', '#DEC19A', '#C39A6F', '#A67C57', '#7F5F49', '#D9DDE2', '#C5CEC6', '#CDC68F', '#DDB7A8', '#A9B9CB', '#6D7687'];
const FOOTS = ['#5E86B0', '#C98A6B', '#7C9A6E', '#A584B8', '#C0A04E', '#6BA3A0'], DAY = 864e5;
const uid = () => 'f_' + Math.random().toString(36).slice(2, 8);
const layout = (d) => Object.fromEntries(Object.entries(d).filter(([k, x]) => x != null && (k.startsWith('f_') || LOOK_KEYS.includes(k))));

export default {
  open(app) {
    const s = app.store, me = pid(), roomOf = () => s.list('room', { where: (x) => x.slot !== 'look', sort: (a, b) => a.made - b.made })[0] || null, near = beside(app, 'pet', () => v?.redraw()), field = beside(app, 'farm', () => v?.redraw());
    let v = null, edit = false, sel = null, tab = 'goods', set = 'nordic', tint = false, pickLook = 0, undo = [], live = null, liveOf = null, held = null; const fail = oops(app, () => v.redraw()), prev = cache('nest.prev.' + app.room.id);
    const data = () => roomOf()?.data || LOOKS[pickLook].data, own = () => farmOf(field.store)?.data.own || {}, count = (k) => pieces(data()).filter(([, p]) => p.k === k).length;
    const put = (patch, quiet) => { const r = roomOf(); if (!r) return; if (!quiet) { const inv = {}; for (const k in patch) inv[k] = r.data[k] ?? null; undo.push(inv); if (undo.length > 60) undo.shift(); } return s.save(r.id, { data: patch }, { force: true }).catch((e) => { undo.pop(); fail(e); }).finally(() => scene.reset()); };
    const petOf = () => { const p = near.store.list('pet')[0], m = p && petMood(p.data, s.now()); return p && { id: p.id, spec: petSpec(p), mood: m.face, asleep: m.face === 'sleep' }; };
    const steps = () => s.list('visit', { where: (x) => x.slot === 'step' && s.now() - x.changed < 3 * DAY }).flatMap((x) => { const n = Math.max(0, app.room.people.findIndex((p) => p.id === x.author)); return (x.data.p || []).map((q, i) => ({ id: x.id + i, x: q[0], y: q[1], a: q[2], c: hex(FOOTS[n % 6]), k: Math.max(0, 1 - (s.now() - q[3]) / (3 * DAY)) })); }).filter((x) => x.k > 0);
    const people = () => (live ? live.people() : []);
    const scene = nestScene({
      label: '我們的房間', now: () => s.now(), get: () => { const h1 = people().find((p) => p.v.f); return { data: data(), season: seasonNow(s.now()), pet: petOf(), steps: steps(), edit: edit && !locked(app), sel, drag: h1 ? { k: h1.v.f, p: h1.v.p } : null }; },
      onpick: (k) => { sel = k; tint = false; v.redraw(); }, onput: (k, p) => { sel = k; put(k === 'win' ? { win: p } : { [k]: p }); v.redraw(); },
      onhold: (k, p) => { v.el.classList.toggle('busy', k !== false); if (typeof k === 'string' && live) { held = k; live.say(k === 'win' ? {} : { f: k, p: { x: p.x, y: p.y, r: p.r } }); } else if (k === false && held) { held = null; setTimeout(() => live?.say(null), 900); } },
      onpet: () => app.open('pet'), onphoto: (k) => { const all = pieces(data()).filter(([, p]) => p.b), i = all.findIndex(([x]) => x === k); app.stage.viewer(all.map(([, p]) => ({ src: () => photo(p.b), text: '' })), i); },
      onfloor: ([x, y]) => { mine = [Math.round(x), Math.round(y)]; live?.say({ at: mine }); faces(); }
    });
    let mine = null; const crowd = h('div.mnt-crowd', { 'aria-hidden': 'true' }); let was = {};
    function faces() {   // 現在也在的人：站在房間裡的一顆頭像
      const l = people(), put1 = (p, at, i) => { const [x, y] = cell(...(at || [84 - i * 12, 86])), c = scene.css(); return h('span', { key: p, style: { transform: `translate(${x * c - 15}px, ${y * c - 34}px)` } }, avatar(app.room.person(p), 30)); };
      for (const p of l) { const k = p.v.at?.join(); if (k && was[p.id] !== k) { was[p.id] = k; scene.ping(...p.v.at); } }
      const key = JSON.stringify([l.map((p) => [p.id, p.v.at]), scene.css()]); if (crowd.__k === key) return; crowd.__k = key; import('../social/dom.mjs').then((m) => m.paint(crowd, l.map((p, i) => put1(p.id, p.v.at, i))));
    }
    const stamp = () => {   // 腳印：一個人一筆，留最近三次；半小時內回來不重複踩
      const r = roomOf(); if (!r || locked(app)) return; const x = s.list('visit', { where: (q) => q.slot === 'step' && q.author === me })[0], now = Math.round(s.now()), last = x?.data.p || []; if (last[0] && now - last[0][3] < 18e5) return;
      const g = seeded(me + now), p = settle(r.data, { k: 'petbowl', x: 12 + g() * 64, y: 52 + g() * 32, r: 0 }), one = [Math.round(p.x + 6), Math.round(p.y + 4), +(g() * 6.2).toFixed(2), now], next = { p: [one, ...last].slice(0, 3) };
      (x ? s.save(x.id, { data: next }, { force: true }) : s.add('visit', { slot: 'step', data: next })).catch(() => {});
    };

    app.page((view) => {
      v = view; v.el.classList.add('mpt', 'mnt'); scene.box.append(crowd); v.on(() => { scene.stop(); live?.stop(); }); let stamped = false;
      v.body.addEventListener('scroll', () => v.el.classList.toggle('stuck', v.body.scrollTop > 60 && !edit), { passive: true });
      const beat = setInterval(() => { if (!document.hidden) v.redraw(); }, 60000); v.on(() => clearInterval(beat));
      v.draw(() => {
        const r = roomOf(), lk = locked(app), n = s.now(); if (lk) edit = false; if (r && liveOf !== r.id) { live?.stop(); liveOf = r.id; live = here(app, r.id); } if (r && !stamped) { stamped = true; setTimeout(stamp, 1200); } if (sel && sel !== 'win' && !data()[sel]) sel = null;
        const night = toneOf(data(), n) === 'night'; v.el.classList.toggle('edit', edit); v.el.classList.toggle('dark', night); setTimeout(() => { scene.draw(); faces(); });
        if (!r) {
          v.title('共享空間'); v.right(app.more([], { share: null, home: true })); v.foot(!lk && btn('住進這一間', app.run(async () => { await s.add('room', { title: LOOKS[pickLook].name, data: LOOKS[pickLook].data }); }), { kind: 'main', block: true }));
          return [scene.el, h('div.mnt-pane', { key: 'first' }, lockBar(app), lk ? h('div.mpt-now', h('h2', '還沒有人住進來')) : [h('div.mpt-now', h('h2', '選一間當起點'), h('p', '家具之後都能搬')), h('div.mnt-looks', LOOKS.map((l, i) => lookCard(l.name, l.data, () => { pickLook = i; scene.reset(); v.redraw(); }, i === pickLook)))])];
        }
        if (edit) { v.title(r.title || '共享空間', {}); v.right([iconBtn('undo', '復原', () => { const p = undo.pop(); if (p) { put(p, true); sel = null; v.redraw(); } }, { disabled: !undo.length }), btn('完成', () => { edit = false; sel = null; tint = false; undo = []; live?.say(null); v.redraw(); }, { small: true, kind: 'soft' })]); v.foot(null); return [scene.el, h('div.mnt-tray', { key: 'tray' }, tray())]; }
        const l = people(), seen = s.list('visit', { where: (x) => x.slot === 'step' && x.author !== me, sort: (a, b) => b.changed - a.changed })[0], notes = s.list('visit', { where: (x) => x.slot === 'note', sort: (a, b) => b.made - a.made });
        v.title(r.title || '共享空間', { sub: l.length ? l.map((p) => app.room.nameOf(p.id)).slice(0, 2).join('、') + '也在' : seen ? app.room.nameOf(seen.author) + (/^\d/.test(time.ago(seen.changed)) ? ' ' : '') + time.ago(seen.changed) + '來過' : '' });
        v.right(app.more(() => [!lk && { icon: 'pencil', label: '改名字', run: rename }, !lk && prev.get() && { icon: 'undo', label: '還原上一個樣子', run: back }, { icon: 'footprints', label: '誰來過', run: visitors }], { share: () => r }));
        v.foot(!lk && h('div.mnt-foot', btn('留紙條', () => note(), { icon: 'sticky-note' }), btn('佈置', () => { edit = true; undo = []; v.body.scrollTop = 0; v.redraw(); }, { kind: 'main', icon: 'sofa' })));
        return [scene.el, h('div.mnt-pane', { key: 'pane' }, lockBar(app),
          notes.length > 0 && h('div.mnt-notes', { key: 'notes' }, notes.slice(0, 40).map(paper)),
          h('div.so-list', { key: 'rows' },
            row({ key: 'looks', lead: h('span.mnt-mini', { key: r.id }, thumbOf(data(), 'mine')), title: '換個樣子', value: pieces(data()).length + ' 件家具', onclick: () => looks() }),
            petOf() ? row({ key: 'pet', lead: pixel(petBust(petOf().spec), 40, { max: 1.5 }), title: near.store.list('pet')[0].title, value: petOf().asleep ? '睡著了' : '在房間裡', onclick: () => app.open('pet') }) : row({ key: 'pet', lead: pixel(goodPix('petbed'), 34, { key: 'petbed' }), title: '共同寵物', value: '還沒領養', onclick: () => app.open('pet') })))];
      });
      const paper = (x) => { const n = Math.max(0, app.room.people.findIndex((p) => p.id === x.author)); return h('button.mnt-paper', { key: x.id, class: 'c' + n % 5, onclick: (e) => app.stage.menu(e.currentTarget, [{ icon: 'heart', label: x.marks.some((m) => m.k === 'like' && m.p === me) ? '收回喜歡' : '喜歡', run: () => s.mark(x.id, 'like', !x.marks.some((m) => m.k === 'like' && m.p === me)).catch(fail) }, !locked(app) && x.author === me && { icon: 'pencil', label: '重寫', run: () => note(x) }, !locked(app) && (x.author === me || app.lead) && { icon: 'trash', label: '撕掉', danger: true, run: () => { s.drop(x.id).catch(fail); app.toast('撕掉了', { action: { label: '復原', run: () => s.restore(x.id).catch(fail) } }); } }]) }, h('p', x.body), h('small', h('span', { 'data-no-hans': '' }, x.author === me ? '你' : app.room.nameOf(x.author)), ' ', time.ago(x.made), x.marks.some((m) => m.k === 'like') && icon('heart'))); };
      const note = (x) => { let t = x?.body || ''; const l = app.stage.sheet({ title: x ? '重寫紙條' : '留一張紙條', body: () => text({ value: t, placeholder: '寫給下一個進門的人', max: 200, rows: 4, label: '紙條', oninput: (z) => { t = typeof z === 'string' ? z : z.target.value; } }), foot: () => btn('貼上', app.run(async () => { if (!t.trim()) throw new Error('先寫一點什麼。'); await (x ? s.save(x.id, { body: t.trim() }) : s.add('visit', { slot: 'note', body: t.trim() })); l.close(); }), { kind: 'main', block: true }) }); };
      const rename = async () => { const r = roomOf(), t = await app.stage.ask({ title: '房間的名字', value: r.title, max: 12, placeholder: '我們的房間' }); if (t != null) s.save(r.id, { title: t.trim() }).catch(fail); };
      const visitors = () => app.stage.sheet({ title: '誰來過', body: () => list(app.room.people.map((p) => { const x = s.list('visit', { where: (q) => q.slot === 'step' && q.author === p.id })[0]; return row({ key: p.id, person: true, lead: avatar(p, 40), title: h('bdi', { 'data-no-hans': '' }, p.id === me ? '你' : app.room.nameOf(p.id)), value: people().some((q) => q.id === p.id) || p.id === me ? '現在也在' : x ? time.ago(x.changed) : '還沒來過' }); })) });
      const looks = () => looksPage({ app, data, own, apply, fail, name: () => roomOf()?.title });
      const back = () => { const p = prev.get(); if (p) apply(p.data, p.name, true, true); };
      async function apply(next, name, full = true, undoing = false) {
        const r = roomOf(), old = { data: layout(r.data), name: r.title }; let d = next;
        if (full && !undoing) { d = { ...next }; const held = new Set(pieces(d).map(([, p]) => p.b)), pics = pieces(r.data).filter(([, p]) => p.b && !held.has(p.b)); if (pics.length) { for (const [k, p] of pieces(d)) if (GOODS[p.k].photo && !p.b) delete d[k]; for (const [k, p] of pics) d[k] = { ...spot(d, p.k), b: p.b, ...(p.c ? { c: p.c } : {}) }; } const left = { ...own() }; for (const [k, p] of pieces(d)) if (GOODS[p.k].farm) { left[p.k] = (left[p.k] || 0) - 1; if (left[p.k] < 0) delete d[k]; } }
        await s.save(r.id, { ...(name && full ? { title: name.slice(0, 12) } : {}), data: change(layout(r.data), d, full) }, { force: true }); prev.set(old); undo = []; scene.reset(); app.toast(undoing ? '已還原' : '換好了', undoing ? {} : { ms: 7000, action: { label: '還原', run: () => apply(old.data, old.name, true, true).catch(fail) } });
      }

      // ---------- 佈置 ----------
      const T = [['goods', '家具'], ['wall', '牆面'], ['floor', '地板'], ['sky', '窗外']];
      function tray() {
        const p = sel === 'win' ? { k: 'win' } : sel && data()[sel];
        if (p && sel !== 'win') return [tools(p), tint ? swatches(TINT, p.c || GOODS[p.k].c, (c) => put({ [sel]: { ...p, c } }), '家具顏色', GOODS[p.k].c) : goods()];
        return [h('div.mnt-tabs', { key: 'tabs' }, segmented(T, tab, (k) => { tab = k; sel = null; v.redraw(); }, { label: '佈置什麼' })), tab === 'goods' ? goods() : tab === 'sky' ? sky() : surface(tab)];
      }
      const name = (p) => GOODS[p.k].name;
      function tools(p) {
        const g = GOODS[p.k], b = (ic, label, fn, o = {}) => h('button.mnt-tool', { key: ic, onclick: fn, 'aria-pressed': o.on, disabled: o.disabled }, icon(ic), h('span', label)), free = g.wall || g.rug;
        const layer = (q) => { if (free) { const same = pieces(data()).filter(([, x]) => !!GOODS[x.k].wall === !!g.wall && !!GOODS[x.k].rug === !!g.rug).map(([, x]) => x.o || 0); put({ [sel]: { ...p, o: q > 0 ? Math.max(0, ...same) + 1 : Math.min(0, ...same) - 1 } }); } else put({ [sel]: settle(data(), { ...p, x: p.x + q * 4, y: p.y + q * 4 }, sel) }); };
        return h('div.mnt-tools', { key: 'tools', role: 'toolbar', 'aria-label': name(p) },
          g.photo ? b('image', p.b ? '換照片' : '放照片', () => hangPhoto(sel, p)) : b('rotate-ccw', g.wall ? '換一面' : '旋轉', () => put({ [sel]: g.wall ? settle(data(), { ...p, r: p.r ? 0 : 3 }, sel) : turned(p) })),
          b('arrow-up', '往後', () => layer(-1)), b('arrow-down', '往前', () => layer(1)), b('palette', '顏色', () => { tint = !tint; v.redraw(); }, { on: tint }), b('archive', '收起', () => { const k = sel; sel = null; put({ [k]: null }); v.redraw(); }));
      }
      const turned = (p) => { const [w, d] = GOODS[p.k].size, r = ((p.r || 0) + 1) % 4, [a, b] = p.r % 2 ? [d, w] : [w, d]; return settle(data(), { ...p, r, x: p.x + (a - b) / 2, y: p.y + (b - a) / 2 }, sel); };
      const hangPhoto = async (k, p) => { const l = await pickPhotos(app, { title: '掛哪一張', max: 1, ok: '掛上去' }); if (l?.[0]) put({ [k]: { ...p, b: l[0].id } }); };
      const add = (k) => { const g = GOODS[k]; if (g.farm && count(k) >= (own()[k] || 0)) { app.toast(own()[k] ? '換到的都擺出來了' : '用農場的收成換', { action: { label: '去農場', run: () => app.open('farm') } }); return; } if (pieces(data()).length >= 90) { app.toast('房間滿了，先收起幾件'); return; } const id = uid(), p = spot(data(), k); sel = id; put({ [id]: p }); v.redraw(); if (g.photo) hangPhoto(id, p); };
      const goods = () => [h('div.mnt-chips', { key: 'sets' }, chips(SETS, set, (k) => { set = k; v.redraw(); }, { line: true, label: '風格' })),
        h('div.mnt-grid', { key: 'g' + set }, Object.values(GOODS).filter((g) => g.set === set).map((g) => { const n = count(g.k), no = g.farm && !(own()[g.k] > n); return h('button.mnt-good', { key: g.k, class: no && 'no', onclick: () => add(g.k), 'aria-label': '放' + g.name }, pixel(goodPix(g.k), 66, { key: g.k, max: 1.5 }), h('span', g.name), n > 0 && h('i', String(n))); }))];
      const swatches = (all, on, fn, label, first) => h('div.mnt-colors', { key: 'c' + label, role: 'radiogroup', 'aria-label': label }, [...new Set([first, ...all].filter(Boolean))].map((c) => h('button', { key: c, role: 'radio', 'aria-checked': c === on, 'aria-label': c, onclick: () => fn(c) }, h('i', { style: { background: c } }))));
      function surface(k) {
        const x = data()[k] || {}, L = k === 'wall' ? PATS : FLOORS, set1 = (o) => { put({ [k]: { ...x, ...o } }); v.redraw(); };
        return [h('div.mnt-grid.flat', { key: k }, L.map(([p, n]) => h('button.mnt-good', { key: p, 'aria-pressed': p === x.p, onclick: () => set1({ p }) }, pixel(swatch(k, { ...x, p }), 62, { key: k + p + x.c + x.i, max: 2 }), h('span', n)))),
          h('p.mnt-h', { key: 'h1' }, '底色'), swatches(k === 'wall' ? WALLS : WOODS, x.c, (c) => set1({ c, ...(x.i ? {} : { i: tone(c) }) }), '底色', x.c), h('p.mnt-h', { key: 'h2' }, '花樣'), swatches(TINT, x.i, (i) => set1({ i }), '花樣', x.i), k === 'wall' && [h('p.mnt-h', { key: 'h3' }, '木邊'), swatches(['#FBF7EE', '#E9D9BE', '#CFA374', '#9A6E4C', '#6B4A3A', '#A7ADB6', '#4B4F5C'], data().trim, (c) => { put({ trim: c }); v.redraw(); }, '木邊', data().trim)]];
      }
      const sky = () => [h('div.mnt-lights', { key: 'l' }, chips(LIGHTS, data().light || 'auto', (k) => { put({ light: k }); v.redraw(); }, { line: true, label: '光線' })), h('div.mnt-grid.flat', { key: 'sky' }, SKIES.map(([k, n]) => h('button.mnt-good', { key: k, 'aria-pressed': k === data().sky, onclick: () => { put({ sky: k }); v.redraw(); } }, pixel(skyPix(k, toneOf(data(), s.now()), seasonNow(s.now())), 64, { key: k + toneOf(data(), s.now()), max: 2 }), h('span', n))))];
    });
  },
  brief(app) { const x = app.store.list('visit', { where: (q) => q.author !== pid(), sort: (a, b) => b.changed - a.changed })[0]; return x ? app.room.nameOf(x.author) + (x.slot === 'note' ? '留了紙條' : '來過') : ''; }
};
const tone = (c) => { const x = step(hex(c), -.12); return '#' + [x & 255, x >> 8 & 255, x >> 16 & 255].map((n) => n.toString(16).padStart(2, '0')).join(''); };
/** 牆面、地板的小樣：直接從畫好的房間剪一塊 */
const cuts = new Map();
function swatch(k, x) { const key = k + JSON.stringify(x); let p = cuts.get(key); if (!p) { const d = { ...LOOKS[0].data, wall: { c: '#E8ECF1' }, floor: { c: '#DEC19A', i: '#B08A62' }, [k]: x, win: { x: 50, y: 25, r: 0 } }; for (const [f] of pieces(d)) delete d[f]; const all = flat(compose(d, { now: 0, tone: 'day' }).L); p = k === 'wall' ? all.crop(22, 53, 30, 30) : all.crop(66, 108, 31, 31); if (cuts.size > 200) cuts.clear(); cuts.set(key, p); } return p; }
const thumbOf = (d, key) => h('canvas', { key, width: PW, height: PH, ref: (c) => { const k = JSON.stringify(d); if (c.__k === k) return; c.__k = k; const g = c.getContext('2d'); g.clearRect(0, 0, PW, PH); g.drawImage(mini(d), 0, 0); } });
const lookCard = (name, d, onclick, on) => h('button.mnt-look', { key: name, 'aria-pressed': on, onclick }, thumbOf(d, name), h('span', name));

// ---------- 換個樣子：現成的、收著的、AI 設計的 ----------
function looksPage({ app, data, own, apply, fail, name }) {
  const s = app.store, mem = cache('nest.want.' + app.room.id);
  app.page((v) => {
    v.title('換個樣子');
    v.draw(() => {
      const kept = s.list('room', { where: (x) => x.slot === 'look', sort: (a, b) => b.made - a.made }), lk = locked(app);
      v.right(!lk && iconBtn('plus', '收起現在這間', app.run(async () => { if (kept.length >= 10) throw new Error('最多收 10 個，先拿掉一個。'); await s.add('room', { slot: 'look', title: name() || '我們的房間', data: layout(data()) }); app.toast('收好了'); })));
      v.foot(!lk && btn('AI 設計主題', () => design(), { kind: 'main', block: true, icon: 'sparkles' }));
      return [lockBar(app), kept.length > 0 && [h('p.mnt-h', { key: 'k' }, '收著的'), h('div.mnt-looks.two', { key: 'kept' }, kept.map((x) => lookCard(x.title, x.data, () => preview(x), false)))], h('p.mnt-h', { key: 'r' }, '現成的'), h('div.mnt-looks.two', { key: 'ready' }, LOOKS.map((l) => lookCard(l.name, l.data, () => preview({ title: l.name, data: l.data }), false)))];
    });
  });
  function design() {
    let want = mem.get() || '', mixin = false;
    const ideas = ['下雪的圖書室', '深夜便利商店', '夏天的榻榻米', '星空露營', '海邊唱片行', '花園溫室'];
    const l = app.stage.sheet({ title: 'AI 設計主題', body: () => [text({ value: want, placeholder: '想要什麼樣的房間', max: 120, rows: 2, label: '想要的樣子', oninput: (z) => { want = typeof z === 'string' ? z : z.target.value; } }), h('div.mnt-ideas', chips(ideas.map((x) => [x, x]), want, (x) => { want = x; l.redraw(); }, { label: '靈感' })), h('div.so-list', switchRow({ title: '參考共同記憶', on: mixin, onchange: (on) => { mixin = on; } }))],
      foot: () => btn('下一步', app.run(async () => {
        if (!want.trim()) throw new Error('先說想要什麼樣子。'); mem.set(want.trim()); const { askConsent, runAction } = await import('../social/actions.mjs'); if (mixin && !(await askConsent(app.stage, { room: app.room.id, feature: 'theme' }))?.ok) return;
        const goods = Object.values(GOODS).filter((g) => !g.photo && !SKIP.has(g.k) && (!g.farm || own()[g.k] > 0)).sort((a, b) => !!b.farm - !!a.farm).map((g) => g.k).slice(0, 60);
        l.close(); const r = await runAction(app.stage, 'space-theme', { scope: app.room.id, title: 'AI 設計主題', about: want.trim(), payload: { room: app.room.id, want: want.trim(), goods, memory: mixin || undefined } }); if (!r?.data) return;
        const t = r.data, left = { ...own() }, base = fromTheme(t, { light: data().light }), picks = t.goods.filter((x) => GOODS[x.id] && (!GOODS[x.id].farm || --left[x.id] >= 0)), d = picks.length > 3 ? arrange(base, picks) : { ...layout(data()), ...base }; let kept = null;
        try { const all = s.list('room', { where: (x) => x.slot === 'look', sort: (a, b) => a.made - b.made }); if (all.length < 11) kept = await s.add('room', { slot: 'look', title: t.name, body: [t.line, ...t.notes].join('\n'), data: d }); } catch (e) { fail(e); }
        preview(kept || { title: t.name, body: [t.line, ...t.notes].join('\n'), data: d });
      }), { kind: 'main', block: true }) });
  }
  function preview(x) {
    let full = true; const sc = nestScene({ label: x.title, now: () => s.now(), get: () => ({ data: full ? x.data : { ...layout(data()), ...Object.fromEntries(LOOK_KEYS.filter((k) => x.data[k] != null).map((k) => [k, x.data[k]])) }, season: seasonNow(s.now()), steps: [] }) });
    app.page((v) => {
      v.el.classList.add('mpt', 'mnt'); v.on(() => sc.stop()); const [line, ...tips] = String(x.body || '').split('\n').filter(Boolean);
      v.draw(() => {
        const lk = locked(app); v.title(x.title); v.right(x.id && !lk && iconBtn('more', '更多', (e) => app.stage.menu(e.currentTarget, [{ icon: 'pencil', label: '改名字', run: async () => { const t = await app.stage.ask({ title: '改名字', value: x.title, max: 12 }); if (t?.trim()) { x = await s.save(x.id, { title: t.trim() }).catch((z) => { fail(z); return x; }); v.redraw(); } } }, (x.author === pid() || app.lead) && { icon: 'trash', label: '拿掉', danger: true, run: () => { s.drop(x.id).catch(fail); v.close(); app.toast('拿掉了', { action: { label: '復原', run: () => s.restore(x.id).catch(fail) } }); } }])));
        v.foot(!lk && btn('套用', app.run(async () => { await apply(x.data, x.title, full); const st = app.stage; v.close(); setTimeout(() => st.top?.close?.(), 60); }), { kind: 'main', block: true })); sc.reset();
        return [sc.el, h('div.mnt-pane', { key: 'p' }, h('div.mnt-seg', segmented([[true, '整間換'], [false, '只換牆和地板']], full, (k) => { full = k; v.redraw(); }, { label: '換多少' })), line && h('p.mnt-line', { key: 'line' }, line), tips.length > 0 && h('ul.mnt-tips', { key: 'tips' }, tips.map((t, i) => h('li', { key: i }, t))))];
      });
    });
  }
}
/** 給 AI 的清單最多 60 件：把很像的、只有寵物用的拿掉 */
const SKIP = new Set(['petbowl', 'typewriter', 'phone', 'boatshelf', 'pennant', 'fishnet', 'shelllamp', 'rattanstool', 'campstove', 'teaset', 'bookpile', 'poster', 'mirror']);
