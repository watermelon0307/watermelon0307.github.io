// 編輯主頁：改的就是主頁自己，底下一排工具（樣式、封面、方塊、資料、誰看得到），唯一的主按鈕是「發布」。
//   openHomeEdit(stage, { tray })    tray：一打開就攤開哪一個工具
// 改到一半會一直存成草稿（跟著帳號走，換一台也接得上），照片先請伺服器留著；沒按發布，別人看到的還是舊的。
// 兩台裝置都改過：發布時伺服器會比對版本，不一樣就問要留哪一份，不會默默蓋掉。
import { h, icon, btn, iconBtn, row, name, empty, waiting, broken, css } from '../social/kit.mjs';
import { rpc, prefs, maybe, uuid } from '../social/net.mjs';
import { faces, pickPhotos, putMedia, mediaURL } from '../social/media.mjs';
import { pickAudience, audienceText, audienceIcon } from '../social/audience.mjs';
import { go } from '../social/go.mjs';
import { KINDS, fetchBlock, titleOf } from './blocks.mjs';
import { page, front, STYLES, accentOf, styleOf, factName, factText } from './home/page.mjs';
import { ARTS, art } from './home/covers.mjs';
import { EDITORS, editFact, signOf } from './home/sheets.mjs';
import { dragBlock, sortSheet } from './home/sort.mjs';
import { dress, pickView, people } from './home.mjs';

const DRAFT = 'draft:home', TOOLS = [['style', 'palette', '樣式'], ['cover', 'image', '封面'], ['blocks', 'grid', '方塊'], ['facts', 'id-card', '資料'], ['who', 'users', '誰看得到']];
const COLORS = ['霧藍', '沙金', '苔綠', '豆沙', '藤紫', '陶土', '湖水', '石灰'], GUESTS = { all: '看得到主頁的人', friends: '只有好友', off: '先不開放' };
// 別組提供的方塊：還是空的時候，在這裡說一聲、帶過去放東西。只有自己編輯的時候看得到
const EMPTY = { moments: ['還沒有動態', 'compose', '發一則'], cards: ['還沒有名片', 'cards', '做一張'], lists: ['坑單還是空的', 'library', '去記一部'], oshi: ['還沒有推角', 'oshi', '加一位'], goods: ['還沒有周邊', 'goods', '記一件'], vault: ['還沒有收藏', 'vault', '去看看'], anon: ['匿名箱還沒打開', 'anon', '去打開'], gifts: ['還沒收過禮物'] };
const same = (a, b) => JSON.stringify(a) === JSON.stringify(b);
const take = (d) => ({ style: styleOf(d), accent: d.accent ?? null, cover: d.cover || {}, facts: d.facts || [], layout: d.blocks || [], who: d.set.who, tags: d.set.tags || [], people: d.set.people || [], guests: d.set.guests });
/** 這份內容用到的每一張圖 */
const images = (f) => [f.cover?.k === 'photo' && f.cover.id, ...f.layout.flatMap((b) => (b.type === 'photos' ? b.data.items.map((x) => x.id) : b.type === 'now' ? b.data.items.map((x) => x.img) : []))].filter(Boolean);

export async function openHomeEdit(stage, o = {}) {
  await css(import.meta.url, './profile.css');
  let d = null, base = null, f = null, rev = 0, error = null, old = false, sel = null, tray = o.tray || null, last = '', lastAt = 0, held = '', session = 0, beside = false; const undo = [], got = new Map();
  return stage.push((v) => {
    v.el.classList.add('pf-edit'); const fix = dress(v, () => f && shown());
    const dirty = () => !!f && !same(f, base);
    /** 改到現在的主頁：畫面用的資料，加上還沒發布的內容 */
    const shown = (x) => ({ ...d, style: f.style, accent: f.accent, cover: f.cover, facts: f.facts, blocks: f.layout, seen: null, ...x });
    // ---- 改、復原、存草稿 ----
    /** 改一下：先記住改之前的樣子。同一個 key 連著改算同一步（拖曳、打字） */
    function change(fn, key = '') {
      const was = JSON.stringify(f), next = JSON.parse(was); fn(next); if (JSON.stringify(next) === was) return;
      const t = Date.now(); if (!key || key !== last || (key[0] !== '#' && t - lastAt > 1500)) { undo.push({ f: was, sel }); if (undo.length > 60) undo.shift(); } last = key; lastAt = t; f = next;
      if (undo.at(-1).f === JSON.stringify(f)) { undo.pop(); last = ''; }   // 改了又改回來（加了一塊又沒寫東西）：不留一步空的
      keep(); v.redraw();
    }
    const back = () => { const x = undo.pop(); if (!x) return; f = JSON.parse(x.f); sel = f.layout.some((b) => b.id === x.sel) ? x.sel : null; if (tray === 'block' && !sel) tray = null; last = ''; keep(); v.redraw(); };
    function keep() {
      prefs.set(DRAFT, dirty() ? { rev, f } : null, 900);
      const ids = images(f).sort().join(); if (ids !== held) { held = ids; maybe(rpc('home_draft', { p_ids: ids ? ids.split(',') : [] }), null).catch(() => { held = ''; }); }
    }
    const patch = (id, p, key) => change((x) => { const b = x.layout.find((y) => y.id === id); if (b) for (const [k, val] of Object.entries(p)) { if (val === undefined) delete b[k]; else b[k] = val; } }, key);
    const cur = () => f.layout.find((b) => b.id === sel);
    // ---- 讀、發布 ----
    function adopt(r, draft) { d = r; base = take(r); rev = r.rev || 0; f = draft?.f ? { ...take(r), ...draft.f } : take(r); if (draft?.f) rev = draft.rev; undo.length = 0; last = ''; if (dirty()) undo.push({ f: JSON.stringify(base), sel: null }); }   // 接著草稿改的時候，復原的第一步是發布過的樣子
    async function load() {
      error = null; v.redraw();
      try {
        const [r, draft] = await Promise.all([maybe(rpc('home', { p_user: null, p_known: await faces.known() }), 'old'), prefs.get(DRAFT, null)]); if (!v.alive) return;
        if (r === 'old') { old = true; v.redraw(); return; }
        await faces.fill(people(r)); if (!v.alive) return; adopt(r, draft); v.redraw(); extras();
        if (dirty()) stage.toast('接著上次還沒發布的', { action: { label: '丟掉', run: drop } }); else if (draft) prefs.set(DRAFT, null, 0);
      } catch (e) { error = e; if (v.alive) v.redraw(); }
    }
    const drop = () => { const was = { rev, f }; adopt(d); sel = null; keep(); v.redraw(); stage.toast('草稿丟掉了', { action: { label: '復原', run: () => { rev = was.rev; f = was.f; keep(); v.redraw(); } } }); };
    async function extras(again) { await Promise.all([...new Set(f.layout.map((b) => b.type))].filter((t) => KINDS[t]?.load && (again || !got.has(t))).map(async (t) => { const x = await fetchBlock(t, { user: d.id, mine: true }); if (v.alive && x) { got.set(t, x); v.redraw(); } })); }
    const publish = stage.run(async () => {
      let r = await rpc('home_set', { p_patch: f, p_rev: rev });
      if (r.conflict) {
        const k = await stage.choose({ title: '另一台裝置發布過了', text: '兩邊都改過主頁，要留哪一份？', items: [{ id: 'mine', icon: 'pencil', title: '用這裡改的', sub: '那一台發布的會被蓋過' }, { id: 'theirs', icon: 'refresh', title: '用那一台的', sub: '這裡還沒發布的會丟掉' }] });
        if (!k || !v.alive) return; await faces.fill(people(r.home));
        if (k === 'theirs') { adopt(r.home); sel = null; keep(); v.redraw(); extras(); stage.toast('換成那一台發布的了'); return; }
        r = await rpc('home_set', { p_patch: f, p_rev: r.home.rev }); if (r.conflict) throw new Error('那一台又發布了一次，再按一次發布。');
      }
      await faces.fill(people(r)); held = ''; adopt(r); prefs.set(DRAFT, null, 0); if (!v.alive) return;
      if (stage.views.length > 1) { v.close('published'); stage.toast('發布了'); } else { v.redraw(); stage.toast('發布了', { action: { label: '看主頁', run: () => go(stage, 'home') } }); }
    });
    // ---- 方塊 ----
    /** 捲到看得見把手的地方：把手掛在上緣，所以上緣被蓋住的時候對齊上緣 */
    const show = (id) => requestAnimationFrame(() => requestAnimationFrame(() => { const el = v.inner.querySelector(`[data-id="${id}"]`); if (el) el.scrollIntoView({ block: el.getBoundingClientRect().top < v.body.getBoundingClientRect().top + 112 ? 'start' : 'nearest', behavior: matchMedia('(prefers-reduced-motion: reduce)').matches ? 'auto' : 'smooth' }); }));
    const choose = (id) => { if (sel === id) { inside(cur()); return; } sel = id; tray = 'block'; v.redraw(); show(id); };
    /** 打開一塊的內容：自己的六種在這裡改，別組的帶到那一組的畫面 */
    async function inside(b) {
      if (EDITORS[b.type]) { const key = '#' + (++session); await EDITORS[b.type](stage, b.data || {}, (data) => patch(b.id, { data }, key)); if (!v.alive) return; const x = f.layout.find((y) => y.id === b.id); if (x && blank(x)) { change((q) => { q.layout = q.layout.filter((y) => y.id !== b.id); }, key); if (sel === b.id) { sel = null; tray = null; } v.redraw(); } } else if (b.type === 'guests') go(stage, 'guestbook', { user: d.id }); else { const x = got.get(b.type), has = x?.data != null && x.b.more; if (has) x.b.more(stage, { user: d.id, mine: true }); else go(stage, EMPTY[b.type][1] || b.type); }
    }
    const blank = (b) => (b.type === 'text' ? !b.data?.text?.trim() : EDITORS[b.type] ? !b.data?.items?.length : false);
    async function add(type) {
      if (!KINDS[type].many && f.layout.some((b) => b.type === type)) { const b = f.layout.find((x) => x.type === type); sel = b.id; tray = 'block'; v.redraw(); show(b.id); return; }
      if (f.layout.length >= 24) { stage.toast('最多放 24 塊，先拿掉一塊'); return; }
      const id = uuid().replace(/-/g, '').slice(0, 10), at = f.layout.findIndex((b) => b.id === sel), b = { id, type, size: beside && KINDS[type].half ? 'half' : 'full', ...(EDITORS[type] ? { data: type === 'text' ? { look: 'plain', text: '' } : { items: [], ...(type === 'photos' ? { look: 'wall' } : {}) } } : {}) };
      change((x) => { x.layout.splice(at < 0 ? x.layout.length : at + 1, 0, b); }, '#' + (session + 1)); beside = false; sel = id; tray = 'block'; v.redraw(); show(id); if (EDITORS[type]) await inside(b); else extras();
    }
    const remove = (b) => { change((x) => { x.layout = x.layout.filter((y) => y.id !== b.id); }); sel = null; tray = null; v.redraw(); stage.toast('拿掉「' + (titleOf(b) || KINDS[b.type].name) + '」了', { action: { label: '復原', run: back } }); };
    const step = (b, k) => { change((x) => { const i = x.layout.findIndex((y) => y.id === b.id), j = i + k; if (j >= 0 && j < x.layout.length) x.layout.splice(j, 0, x.layout.splice(i, 1)[0]); }, 'move' + b.id); show(b.id); };
    const order = (list) => change((x) => { const at = new Map(list.map((b, i) => [b.id, i])); x.layout.sort((a, b) => (at.get(a.id) ?? 99) - (at.get(b.id) ?? 99)); });
    async function blockWho(b) {
      const k = await stage.choose({ title: '誰看得到這一塊', value: b.who ? 'own' : 'home', items: [{ id: 'home', icon: 'house', title: '跟主頁一樣', sub: audienceText(f) }, { id: 'own', icon: 'users', title: '另外設定', sub: b.who ? audienceText(b) : '只會更少，看不到主頁的人也看不到這一塊' }] }); if (!k) return;
      if (k === 'home') { patch(b.id, { who: undefined, tags: undefined, people: undefined }); return; }
      const r = await pickAudience(stage, { title: '誰看得到這一塊', value: b.who ? b : { who: 'friends' } }); if (r) patch(b.id, { who: r.who, tags: r.tags, people: r.people });
    }
    /** 蓋在每一塊上面的：點一下選起來，再點一下改內容；選起來才有把手 */
    const over = (b, node) => {
      const on = sel === b.id, t = titleOf(b) || KINDS[b.type].name, i = f.layout.findIndex((x) => x.id === b.id), tip = EMPTY[b.type];
      return [!node && h('p.pf-blank', { key: 'blank' }, icon(KINDS[b.type].icon, 18), h('span', tip ? tip[0] + (tip[2] ? '，' + tip[2] + '就會出現' : '') : '還沒有內容')),
        h('button.pf-pick', { key: 'pick', 'data-audit': 'off', class: on && 'on', 'aria-pressed': on, 'aria-label': (on ? '改內容：' : '選取：') + t, onclick: () => choose(b.id) }),
        (b.off || b.who) && h('span.pf-lock', { key: 'lock' }, icon(b.off ? 'eye-off' : audienceIcon(b), 13), b.off ? '藏起來了' : audienceText(b)),
        on && h('button.pf-grip', { key: 'grip', 'aria-label': '移動「' + t + '」，第 ' + (i + 1) + ' 個，共 ' + f.layout.length + ' 個', onpointerdown: (e) => { if (e.button) return; e.preventDefault(); dragBlock(v, f.layout, b.id, e, (l) => { order(l); show(b.id); }, (hand) => stage.menu(hand, [i > 0 && { icon: 'arrow-up', label: '往上移', run: () => step(b, -1) }, i < f.layout.length - 1 && { icon: 'arrow-down', label: '往下移', run: () => step(b, 1) }, '-', { icon: 'sort', label: '排全部的順序', run: () => sortSheet(stage, f.layout, order) }].filter(Boolean))); }, onkeydown: (e) => { const k = { ArrowUp: -1, ArrowDown: 1 }[e.key]; if (k) { e.preventDefault(); step(b, k); } } }, icon('grip'))];
    };
    /** 半寬的旁邊空著：點一下挑一塊放進來 */
    const hole = (id) => h('button.pf-hole', { key: 'hole' + id, onclick: () => { sel = id; beside = true; tray = 'blocks'; v.redraw(); } }, icon('plus'), h('b', '旁邊再放一塊'), h('small', '空著就佔滿一排'));
    // ---- 封面 ----
    const photo = stage.run(async () => { const [p] = await pickPhotos({ multi: false, max: 1, side: 1600, bytes: 620000 }); if (!p) return; const id = await putMedia(p.data, { name: 'cover.jpg', w: p.w, h: p.h }); change((x) => { x.cover = { k: 'photo', id, x: 50, y: 50 }; }); });
    /** 在封面上拖：照片跟著手指走，換算成 object-position 的百分比 */
    function pan(e) {
      if (e.button) return; e.preventDefault(); const hand = e.currentTarget, box = hand.closest('.cv'), img = box.querySelector('img'), shot = box.querySelector('.pf-photo'), r = box.getBoundingClientRect(), z = r.width / box.offsetWidth || 1, W = box.offsetWidth, H = box.offsetHeight, k = Math.max(W / (img.naturalWidth || W), H / (img.naturalHeight || H)), ox = img.naturalWidth * k - W, oy = img.naturalHeight * k - H, from = { ...f.cover }, sx = e.clientX, sy = e.clientY; let at = from;
      try { hand.setPointerCapture(e.pointerId); } catch { /* 合成事件 */ } const lim = (n) => Math.round(Math.max(0, Math.min(100, n)));
      const move = (q) => { if (q.pointerId !== e.pointerId) return; at = { ...from, x: ox > 1 ? lim(from.x - (q.clientX - sx) / z / ox * 100) : from.x, y: oy > 1 ? lim(from.y - (q.clientY - sy) / z / oy * 100) : from.y }; shot.style.setProperty('--x', at.x + '%'); shot.style.setProperty('--y', at.y + '%'); };
      const end = (q) => { if (q.pointerId !== e.pointerId) return; for (const t of ['pointermove', 'pointerup', 'pointercancel']) hand.removeEventListener(t, t === 'pointermove' ? move : end); if (!same(at, from)) change((x) => { x.cover = at; }); };
      hand.addEventListener('pointermove', move); hand.addEventListener('pointerup', end); hand.addEventListener('pointercancel', end);
    }
    const nudge = (e) => { const k = { ArrowLeft: ['x', -5], ArrowRight: ['x', 5], ArrowUp: ['y', -5], ArrowDown: ['y', 5] }[e.key]; if (!k) return; e.preventDefault(); change((x) => { x.cover[k[0]] = Math.max(0, Math.min(100, x.cover[k[0]] + k[1])); }, 'pan'); };
    const oncover = () => tray === 'cover' && f.cover.k === 'photo' && h('button.pf-pan', { key: 'pan', 'aria-label': '拖曳調整照片位置，也可以用方向鍵', onpointerdown: pan, onkeydown: nudge }, h('span', icon('move', 16), '拖一下調位置'));
    /** 點封面開封面、點名字開資料；底下的工具列有一樣的兩個按鈕，鍵盤和讀屏走那邊 */
    const onfront = (e) => { if (e.target.closest('.pf-pan')) return; const k = e.target.closest('.cv') ? 'cover' : 'facts'; if (tray !== k) open(k); };
    const open = (k) => { if (k !== 'blocks') sel = null; beside = false; tray = tray === k ? null : k; v.redraw(); if (k === 'cover' && tray) v.body.scrollTo({ top: 0, behavior: 'smooth' }); };
    // ---- 底下的工具 ----
    const small = (glyph, label, onclick, x = {}) => h('button.pf-t', { key: label, onclick, class: x.class, disabled: x.off, 'aria-label': x.long }, icon(glyph, 20), h('span', label));
    const TRAY = {
      style: () => [h('div.pf-strip', { key: 'styles', role: 'radiogroup', 'aria-label': '樣式' }, Object.entries(STYLES).map(([k, name]) => h('button.pf-mini', { key: k, role: 'radio', 'aria-checked': f.style === k, 'aria-label': name, onclick: () => change((x) => { x.style = k; }) }, h('span.scr', { 'aria-hidden': 'true', 'data-audit': 'off' }, h('div.pf', { class: ['pf-' + k, accentOf({ ...d, accent: f.accent })], 'data-pf': k }, front(shown({ style: k })))), h('span', name)))),
        h('div.pf-strip.inks', { key: 'inks', role: 'radiogroup', 'aria-label': '主色' }, [null, 0, 1, 2, 3, 4, 5, 6, 7].map((n) => h('button.pf-ink', { key: String(n), class: accentOf({ id: d.id, accent: n }), role: 'radio', 'aria-checked': f.accent === n, 'aria-label': n == null ? '自己的顏色' : COLORS[n], onclick: () => change((x) => { x.accent = n; }) }, h('i', n == null && '原'))))],
      cover: () => h('div.pf-strip.covers', { key: 'covers', role: 'radiogroup', 'aria-label': '封面', class: accentOf({ id: d.id, accent: f.accent }) }, [
        h('button.pf-cv', { key: 'photo', role: 'radio', 'aria-checked': f.cover.k === 'photo', onclick: photo }, h('i', f.cover.k === 'photo' ? h('img', { key: f.cover.id, alt: '', ref: (el) => { mediaURL(f.cover.id).then((u) => { el.src = u; }, () => {}); } }) : icon('image-plus', 24)), h('span', f.cover.k === 'photo' ? '換一張' : '照片')),
        h('button.pf-cv', { key: 'none', role: 'radio', 'aria-checked': !f.cover.k || f.cover.k === 'none', onclick: () => change((x) => { x.cover = { k: 'none' }; }) }, h('i', icon('minus', 20)), h('span', '不放')), h('button.pf-cv', { key: 'tint', role: 'radio', 'aria-checked': f.cover.k === 'tint', onclick: () => change((x) => { x.cover = { k: 'tint' }; }) }, h('i', h('span.pf-fill.tint')), h('span', '純色')),
        ...Object.entries(ARTS).map(([k, [name]]) => h('button.pf-cv', { key: k, role: 'radio', 'aria-checked': f.cover.k === 'art' && f.cover.n === k, onclick: () => change((x) => { x.cover = { k: 'art', n: k }; }) }, h('i', { keep: true, key: k }, art(k)), h('span', name)))]),
      blocks: () => [h('div.pf-kinds', { key: 'kinds' }, Object.entries(KINDS).map(([k, x]) => { const has = !x.many && f.layout.some((b) => b.type === k); return h('button', { key: k, class: has && 'has', 'aria-label': has ? x.name + '，已經在主頁上' : '加「' + x.name + '」', onclick: () => add(k) }, icon(x.icon, 20), h('span', x.name), has && icon('check', 14)); })),
        h('div.pf-where', { key: 'where' }, f.layout.length > 1 ? h('button.pf-plus', { onclick: () => sortSheet(stage, f.layout, order) }, icon('sort', 18), '排順序') : h('span'), f.layout.length > 0 && h('small', cur() ? ['加在「', name(titleOf(cur()) || KINDS[cur().type].name), beside ? '」旁邊' : '」後面'] : '加在最後面'))],
      facts: () => { const has = (k) => f.facts.find((x) => x.k === k), own = f.facts.filter((x) => x.k === 'own'), chip = (k, x, i) => h('button.pf-chip', { key: k + (i ?? ''), class: x && 'on', onclick: () => fact(k, x) }, h('small', x ? factName(x) : { place: '所在地', birth: '生日', star: '星座', pron: '代詞', own: '自訂' }[k]), h('b', { 'data-no-hans': '' }, x ? factText(x) : '加'), x?.all && icon('globe', 13));
        return [h('div.pf-chips', { key: 'chips' }, ['place', 'birth', 'star', 'pron'].map((k) => chip(k, has(k))), own.map((x, i) => chip('own', x, i)), own.length < 3 && chip('own', null, 'new')), h('div.pf-mine', { key: 'mine' }, h('button', { onclick: () => go(stage, 'profile') }, '改頭像、暱稱、簽名'), h('button', { onclick: () => go(stage, 'mood') }, '換心情'))]; },
      who: () => h('div.so-list.flat', { key: 'who' }, d.set.held && h('p.pf-word', { key: 'held' }, icon('shield', 18), '有人檢舉這個主頁，審核完之前別人看不到。'),
        row({ key: 'who', icon: audienceIcon(f), tone: 'quiet', title: '誰看得到主頁', value: audienceText(f), onclick: async () => { const r = await pickAudience(stage, { title: '誰看得到主頁', value: f, sub: { all: '不是好友也看得到公開的部分' } }); if (r) change((x) => Object.assign(x, r)); } }),
        row({ key: 'guests', icon: 'sticky-note', tone: 'quiet', title: '誰可以留言', value: GUESTS[f.guests], onclick: async () => { const k = await stage.choose({ title: '誰可以留言', value: f.guests, items: Object.entries(GUESTS).map(([id, title]) => ({ id, title })) }); if (k) change((x) => { x.guests = k; }); } }),
        row({ key: 'visits', icon: 'footprints', tone: 'quiet', title: '最近來訪', value: d.set.visits ? '開著' : '關著', onclick: () => go(stage, 'visitors') })),
      block: () => { const b = cur(); if (!b) return null; const half = b.size === 'half', tip = EMPTY[b.type];
        return h('div.pf-acts', { key: 'b' + b.id }, small('pencil', EDITORS[b.type] ? '內容' : b.type === 'guests' ? '字條' : got.get(b.type)?.data == null && tip?.[2] ? tip[2] : '整理', () => inside(b), { class: 'go' }),
          small('type', '標題', async () => { const t = await stage.ask({ title: '標題', value: b.title || '', max: 12, placeholder: KINDS[b.type].title || '選填', raw: true }); if (t != null) patch(b.id, { title: t || undefined }); }),
          KINDS[b.type].half && small(half ? 'maximize' : 'columns', half ? '全寬' : '半寬', () => { patch(b.id, { size: half ? 'full' : 'half' }); show(b.id); }), small(b.who ? audienceIcon(b) : 'users', '誰看得到', () => blockWho(b)), small(b.off ? 'eye' : 'eye-off', b.off ? '放回去' : '藏起來', () => patch(b.id, { off: b.off ? undefined : true })), small('trash', '拿掉', () => remove(b), { class: 'bad' })); }
    };
    async function fact(k, x) {
      const r = await editFact(stage, k, x); if (r === undefined) return;
      change((q) => { const i = x ? q.facts.findIndex((y) => same(y, x)) : -1; if (r) { if (i >= 0) q.facts[i] = r; else q.facts.push(r); } else if (i >= 0) q.facts.splice(i, 1); });
      if (k === 'birth' && r && !f.facts.some((y) => y.k === 'star')) { const s = signOf(r.v); stage.toast('也放上' + s + '？', { action: { label: '放上', run: () => change((q) => { q.facts.splice(q.facts.findIndex((y) => y.k === 'birth') + 1, 0, { k: 'star', v: s, ...(r.all ? { all: true } : {}) }); }) } }); }
    }
    // ---- 畫 ----
    v.draw(() => {
      fix(); v.title('編輯主頁');
      if (!f) { v.right(null); v.foot(null); return h('div.pf-pad', old ? empty({ icon: 'hourglass', title: '個人主頁還沒開通', text: '伺服器更新之後就會出現。' }) : error ? broken(error, load) : waiting()); }
      const on = dirty();
      v.right(iconBtn('undo', '復原', back, { disabled: !undo.length }), iconBtn('eye', '用別人的眼光看', () => pickView(stage, { draft: f })));
      v.foot(h('div.pf-dock', { key: 'dock' }, tray && TRAY[tray] && h('div.pf-tray', { key: tray, class: tray }, TRAY[tray]()),
        h('div.pf-tools', { key: 'tools' }, h('div', { role: 'group', 'aria-label': '工具' }, TOOLS.map(([k, glyph, name]) => h('button.pf-t', { key: k, 'aria-expanded': tray === k, onclick: () => open(k) }, icon(glyph, 20), h('span', name.length > 3 ? [name.slice(0, 2), h('wbr', { key: 'w' }), name.slice(2)] : name)))), btn('發布', publish, { kind: 'main', disabled: !on, key: 'pub' }))));
      return page(shown(), { stage, got, edit: over, hole, oncover, onfront, tail: !f.layout.length && h('button.pf-plus.wide', { key: 'first', onclick: () => open('blocks') }, icon('plus', 18), '放第一塊') });
    });
    v.onShow(async () => { if (!f) return; try { const r = await rpc('home', { p_user: null, p_known: await faces.known() }); await faces.fill(people(r)); if (!v.alive) return; d = { ...d, person: r.person, guests: r.guests, set: { ...d.set, visits: r.set.visits, show: r.set.show, held: r.set.held } }; v.redraw(); extras(true); } catch { /* 回來時沒有網路：用手上的 */ } });
    v.on(() => { if (dirty()) stage.toast('還沒發布，草稿留著', { action: { label: '丟掉', run: () => prefs.set(DRAFT, null, 0) } }); });
    load();
  });
}
