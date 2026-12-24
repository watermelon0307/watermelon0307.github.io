// 通訊錄（好友中心的首頁）：像一本翻得很快的通訊簿。左邊是字母，右邊是人，手指在右緣滑就跳過去。
import { h, icon, btn, name, nameOf, avatar, avatars, badge, iconBtn, finder, empty, broken, waiting, tone } from './kit.mjs';
import { rpc, me, watch, cache, fresh, prefs } from './net.mjs';
import { contacts } from './share.mjs';
import { MOODS, moodText, chat } from './person.mjs';
import { go } from './go.mjs';
import { style, book, shelves, byName, press, change, askRemark, pickTags, label, stamp } from './people.mjs';

const WAYS = [['name', '依姓名', 'type'], ['folder', '依分組', 'folder'], ['tag', '依標籤', 'tag']];
const FEW = 15;          // 這個人數以下一眼看得完，右邊不放字母
const MANY = 30;         // 分組、標籤第一次打開：人少就全部攤開，人多先收著
const has = (key, t) => !!t && String(t).toLowerCase().includes(key);
/** 把找到的那一段標出來 */
const mark = (text, key) => { const s = String(text || ''), i = s.toLowerCase().indexOf(key); return i < 0 ? name(s) : h('bdi', { 'data-no-hans': '' }, s.slice(0, i), h('mark', s.slice(i, i + key.length)), s.slice(i + key.length)); };
/** 名字下面那一行：狀態最先，再來是對方自己的暱稱（我寫了備註的時候） */
export const under = (f) => (f.mood ? h('small.md', icon(MOODS[f.mood.key]?.[0] || 'smile', 13), h('span.so-clip', moodText(f.mood))) : nameOf(f) !== f.nickname ? h('small', h('span.so-clip', name(f.nickname))) : null);
/** 一位好友的一列，標籤和分組的頁面也用這一種。o：{ tap, menu(元素), title, sub } */
export const who = (f, o) => { const sub = o.sub === undefined ? under(f) : o.sub; return h('button.pe-who', { key: f.id, class: sub && 'two', ...press(o.tap, o.menu) }, avatar(f, 44, { dot: f.online }),
  h('span.x', h('b', h('span.so-clip', o.title || name(nameOf(f))), f.online && h('span.so-sr', f.online === 'busy' ? '忙碌' : '在線')), sub)); };

export async function openContacts(stage) {
  await style();
  return stage.push((v) => {
    let data = null, asks = null, error = null, q = '', way = prefs.peek('contacts.way', 'name'), shelf = [], stars = [], people = [], tagOf = new Map();
    const opened = () => { const o = prefs.peek('contacts.open'); return o ? new Set(o) : people.length > MANY ? new Set() : new Set([...data.folders, ...data.tags].map((x) => x.id).concat('-')); };
    const shape = () => { people = data.friends.filter((f) => !f.hidden); stars = people.filter((f) => f.starred || f.special).sort(byName); shelf = shelves(people); tagOf = new Map(data.tags.map((t) => [t.id, t])); };
    const paint = () => { shape(); v.redraw(); };
    const load = () => Promise.all([contacts((d) => { data = d; error = null; if (v.alive) paint(); }), fresh(cache('requests'), () => rpc('requests'), (r) => { asks = r; v.redraw(); }).catch(() => {})]).catch((e) => { error = e; v.redraw(); });
    const live = watch(['list', 'mood'], load, { live: 60000 });
    v.on(live.stop); v.onShow(() => { const b = book(); if (b && data) { data = b; shape(); } live.now(); });

    v.right(h('button.so-ib', { key: 'me', 'aria-label': '我', onclick: () => go(stage, 'me') }, avatar(me(), 30, { plain: true })), iconBtn('user-plus', '新增好友', () => go(stage, 'add')));

    // ---------- 一個人 ----------
    const open = (f) => go(stage, 'friend', { id: f.id });
    const talk = stage.run(async (f) => chat(f.room || (await rpc('direct', { p_friend: f.id })).room));
    const set = (f, to) => change(f, to, paint).catch((e) => stage.fail(e));
    const menu = (el, f) => stage.menu(el, [
      { icon: 'message', label: '傳訊息', run: () => talk(f) },
      { icon: 'pencil', label: '備註', run: () => askRemark(stage, f, paint).catch((e) => stage.fail(e)) },
      { icon: 'star', label: f.starred ? '取消星標' : '星標', run: () => set(f, { starred: !f.starred }) },
      { icon: 'tag', label: '標籤', run: async () => { const tags = await pickTags(stage, f.tags); if (tags) { const b = book(); if (b) data.tags = b.tags; await set(f, { tags }); } } },
      '-',
      { icon: f.hidden ? 'eye' : 'eye-off', label: f.hidden ? '取消隱藏' : '隱藏', run: async () => { const hidden = !f.hidden; await set(f, { hidden }); stage.toast(hidden ? '藏起來了，搜尋完整的名字找得到' : '回到通訊錄了', { action: { label: '復原', run: () => set(f, { hidden: !hidden }) } }); } }
    ]);
    const line = (f, title, sub) => who(f, { tap: () => open(f), menu: (el) => menu(el, f), title, sub });

    // ---------- 上面的入口 ----------
    const door = (key, glyph, title, end) => h('button.pe-door', { key, onclick: () => go(stage, key) }, icon(glyph), h('span', title), end);
    const doors = () => {
      const list = asks?.incoming || [], n = data.requests, s = data.strangers;
      return h('nav.pe-doors', { key: 'doors', 'aria-label': '好友' },
        door('requests', 'user-check', '新的朋友', n > 0 && h('span.end', avatars(list.slice(0, 3).map((r) => r.from), 28, 3), badge(n))),
        s > 0 && door('strangers', 'mail', '陌生訊息', h('span.end', h('i', s + ' 則'))),
        door('groups', 'users', '群聊'), door('tags', 'tags', '標籤與分組'));
    };
    // ---------- 三種排法 ----------
    // 還沒捲到的先不排版，高度要先講對，字母才跳得準（--w 是平板兩欄的高度）
    const tall = (list) => { const at = list.map((f) => (f.mood || nameOf(f) !== f.nickname ? 64 : 56)); let one = 0, two = 0; at.forEach((n, i) => { one += n; if (!(i % 2)) two += Math.max(n, at[i + 1] || 0); }); return { '--h': one + 'px', '--w': two + 'px' }; };
    const byLetter = () => shelf.map(([k, list]) => h('section.pe-shelf', { key: 'L' + k, data: { letter: k }, style: tall(list), 'aria-label': k === '#' ? '其他' : k }, h('h2.pe-ini', { 'aria-hidden': 'true' }, k), h('div.pe-names', list.map((f) => line(f)))));
    const toggle = (id) => { const o = opened(); if (o.has(id)) o.delete(id); else o.add(id); prefs.set('contacts.open', [...o]); v.redraw(); };
    const fold = (id, title, list, depth, inside, glyph) => { const on = opened().has(id); return [
      h('button.pe-fold', { key: 'h' + id, 'aria-expanded': on, style: { '--deep': depth }, onclick: () => toggle(id) }, icon('chevron-right', 'chev'), glyph && icon(glyph), title, h('i', String(list))),
      on && h('div.pe-in', { key: 'b' + id, style: { '--deep': depth } }, inside())]; };
    const byFolder = () => {
      const at = new Map(); for (const f of [...people].sort(byName)) { const k = data.folders.some((x) => x.id === f.folder) ? f.folder : '-'; if (!at.has(k)) at.set(k, []); at.get(k).push(f); }
      const kids = (id) => data.folders.filter((x) => (x.parent || null) === id), all = (id) => (at.get(id)?.length || 0) + kids(id).reduce((n, x) => n + all(x.id), 0);
      const walk = (x, depth) => fold(x.id, h('b.so-clip', x.name), all(x.id), depth, () => [kids(x.id).map((y) => walk(y, depth + 1)), (at.get(x.id) || []).map((f) => line(f))], 'folder');
      return [kids(null).map((x) => walk(x, 0)), at.has('-') && fold('-', h('b.so-clip', '未分組'), at.get('-').length, 0, () => at.get('-').map((f) => line(f)))];
    };
    const byTag = () => [data.tags.map((t) => { const list = people.filter((f) => f.tags.includes(t.id)).sort(byName); return fold(t.id, label(t), list.length, 0, () => (list.length ? list.map((f) => line(f)) : h('p.pe-none', '還沒有人'))); }),
      (() => { const list = people.filter((f) => !f.tags.some((t) => tagOf.has(t))).sort(byName); return list.length ? fold('-', h('b.so-clip', '沒有標籤'), list.length, 0, () => list.map((f) => line(f))) : null; })()];
    const pickWay = (e) => stage.menu(e.currentTarget, WAYS.map(([id, text, glyph]) => ({ icon: glyph, label: text, on: way === id, run: () => { way = id; prefs.set('contacts.way', id); v.redraw(); } })));

    /** 還沒有好友：一張空白的明信片。我的郵票貼好了，旁邊那一格等人 */
    const first = () => { const p = me() || {}, to = (key, text) => h('button.ln', { key, onclick: () => go(stage, key) }, h('span', text), icon('chevron-right', 15)); return [
      h('section.pe-card.blank', { key: 'first', class: tone(p.id || 'me'), 'aria-label': '還沒有好友' }, h('div.msg', h('h3', '還沒有好友'), h('p', '加了之後，會照名字排在這裡。')),
        h('div.adr', h('div.stamps', stamp({ ...p, id: p.id || 'me' }), h('span.pe-slot', { 'aria-hidden': 'true' })), to('scan', '掃一掃'), to('invites', '邀請連結'), to('members', '群聊好友'))),
      h('div.pe-go', { key: 'go' }, btn('新增好友', () => go(stage, 'add'), { kind: 'main', block: true }))]; };

    // ---------- 搜尋 ----------
    const found = (key) => {
      const out = [];
      for (const f of data.friends) {
        const all = [nameOf(f), f.nickname, f.handle], tag = f.tags.map((t) => tagOf.get(t)?.name).find((t) => has(key, t));
        if (f.hidden && !all.some((t) => t && t.toLowerCase() === key)) continue;   // 隱藏的好友要打完整的名字才找得到
        if (has(key, all[0])) out.push([0, f, mark(all[0], key)]); else if (has(key, f.nickname)) out.push([1, f, null, h('small', '暱稱 ', mark(f.nickname, key))]);
        else if (has(key, f.handle)) out.push([2, f, null, h('small', '虹信號 ', mark(f.handle, key))]); else if (tag) out.push([3, f, null, h('small', '標籤 ', mark(tag, key))]);
      }
      return out.sort((a, b) => a[0] - b[0] || byName(a[1], b[1]));
    };
    const results = (key) => {
      const list = found(key);
      return list.length ? h('div.pe-found', { key: 'found', role: 'list', 'aria-label': '找到 ' + list.length + ' 位' }, list.map(([, f, t, s]) => line(f, t, s)))
        : empty({ key: 'miss', icon: 'user-search', title: '沒有叫「' + q.trim().slice(0, 12) + '」的好友', text: '還不是好友的人，要用虹信號或二維碼找。', action: { label: '新增好友', onclick: () => go(stage, 'add'), kind: 'soft' } });
    };

    v.draw(() => {
      const some = people.length > 0, sorts = some && !q && (data.tags.length > 0 || data.folders.length > 0);
      v.title('通訊錄', { big: true, sub: data?.friends.length ? [people.length + ' 位', sorts && h('button.pe-way', { onclick: pickWay, 'aria-haspopup': 'menu', 'aria-label': '排列方式：' + (WAYS.find((w) => w[0] === way) || WAYS[0])[1] }, (WAYS.find((w) => w[0] === way) || WAYS[0])[1], icon('chevron-down', 15))] : null });
      if (!data) { index.set([]); return error ? broken(error, load) : waiting(); }
      const key = q.trim().toLowerCase();
      index.set(!key && way === 'name' && people.length >= FEW ? shelf.map(([k]) => k) : []);
      const search = data.friends.length > 0 && finder({ value: q, placeholder: '搜尋', label: '搜尋好友：備註、暱稱、虹信號、標籤', oninput: (t) => { q = t; v.redraw(); } });
      if (key) return [search, results(key)];
      return [search, doors(),
        stars.length > 0 && h('section.pe-shelf.stars', { key: 'stars', 'aria-label': '星標好友' }, h('h2.pe-ini', { 'aria-hidden': 'true' }, icon('star', 19)), h('div.pe-stars', stars.map((f) => h('button', { key: f.id, 'aria-label': nameOf(f), ...(press(() => open(f), (el) => menu(el, f))) }, avatar(f, 56, { dot: f.online }), h('span.so-clip', name(nameOf(f))))))),
        some ? h('div.pe-book', { key: 'book', class: way }, way === 'folder' ? byFolder() : way === 'tag' ? byTag() : byLetter())
          : data.friends.length ? empty({ icon: 'eye-off', title: '好友都隱藏了', text: '搜尋完整的名字，或到標籤與分組裡找。' }) : first()];
    });
    const index = rail(v); v.on(index.stop);
    live.now();
  });
}

/** 右緣的字母。放在會捲的地方外面，手指滑到哪就跳到哪；左右方向鍵、上下鍵也能動 */
function rail(v) {
  let keys = [], at = -1, down = null, shown = '';
  const letters = h('div.l', { 'aria-hidden': 'true' }), bubble = h('b.pe-bubble', { 'aria-hidden': 'true' });
  const spot = (k) => v.inner.querySelector('[data-letter="' + k + '"]');
  const zoom = () => v.el.getBoundingClientRect().height / v.el.offsetHeight || 1;
  const light = (i) => { if (i === at) return; letters.children[at]?.classList.remove('on'); at = i; letters.children[at]?.classList.add('on'); el.setAttribute('aria-valuenow', String(at + 1)); el.setAttribute('aria-valuetext', keys[at] || ''); };
  const jump = (i) => { const s = spot(keys[i]); if (!s) return; v.body.scrollTop += (s.getBoundingClientRect().top - v.body.getBoundingClientRect().top) / zoom(); light(i); };
  const move = (e) => {
    const r = letters.getBoundingClientRect(), i = Math.max(0, Math.min(keys.length - 1, Math.floor((e.clientY - r.top) / r.height * keys.length)));
    bubble.textContent = keys[i]; bubble.style.transform = 'translate3d(0,' + (e.clientY - el.getBoundingClientRect().top) / zoom() + 'px,0)';
    if (i !== at || down.fresh) { down.fresh = false; jump(i); }
  };
  const end = (e) => { if (down?.id !== e.pointerId) return; down = null; el.classList.remove('drag'); };
  const el = h('div.pe-rail', { role: 'slider', tabindex: '0', 'aria-label': '依字母跳到', 'aria-orientation': 'vertical', 'aria-valuemin': 1, hidden: true,
    onpointerdown: (e) => { if (e.button) return; e.preventDefault(); down = { id: e.pointerId, fresh: true }; try { el.setPointerCapture(e.pointerId); } catch { /* 合成事件 */ } el.classList.add('drag'); move(e); },
    onpointermove: (e) => { if (down?.id === e.pointerId) move(e); }, onpointerup: end, onpointercancel: end,
    onkeydown: (e) => { const d = { ArrowDown: 1, ArrowRight: 1, ArrowUp: -1, ArrowLeft: -1 }[e.key]; if (d) { e.preventDefault(); jump(Math.max(0, Math.min(keys.length - 1, at + d))); } } }, letters, bubble);
  let raf = 0; const follow = () => { raf = 0; if (!keys.length || down) return; const top = v.body.getBoundingClientRect().top + 24; let i = 0; keys.forEach((k, n) => { const s = spot(k); if (s && s.getBoundingClientRect().top <= top) i = n; }); light(i); };
  const scroll = () => { if (!raf) raf = requestAnimationFrame(follow); };
  v.body.addEventListener('scroll', scroll, { passive: true }); v.el.append(el);
  return {
    set(next) { const s = next.join(''); if (s === shown) return; shown = s; keys = next; at = -1; el.hidden = !next.length; v.el.classList.toggle('railed', !!next.length); letters.replaceChildren(...next.map((k) => h('span', k))); el.setAttribute('aria-valuemax', String(next.length)); el.style.setProperty('--n', next.length); scroll(); },
    stop() { cancelAnimationFrame(raf); el.remove(); }
  };
}
