// 好友動態：照時間排，一天一頁，不挑、不推薦。
//   openFeed(stage)               看得到的全部；{ bar } 放在朋友圈頁面裡的時候，頂列中間是「角色｜好友」
//   openFeed(stage, { user })     一個人的那一頁（自己的話，還沒發布的、過期的也在）
//   openFeed(stage, { topic })    一個話題
import { h, paint, icon, iconBtn, avatar, avatars, btn, name, nameOf, broken, waiting, time, css } from '../social/kit.mjs';
import { pid, watch } from '../social/net.mjs';
import { go } from '../social/go.mjs';
import { entry, mark } from './entry.mjs';
import { mute } from './acts.mjs';
import { thing } from './react.mjs';
import { openNotes } from './notes.mjs';
import { openRules } from './rules.mjs';
import * as S from './store.mjs';

const DAYS = [[3, '三天'], [31, '一個月'], [183, '半年'], [366, '一年']];
const lately = (d) => (DAYS.find(([n]) => d <= n) || [0, d + ' 天'])[1];

export async function openFeed(stage, { user, topic, bar } = {}) {
  await css(import.meta.url, './moments.css');
  return stage.push((v) => {
    const whole = !user && !topic, own = user === pid(), box = whole ? S.cache('feed') : null, items = new Map();
    let ids = null, next = null, head = null, special = false, miss = null, stuck = null, busy = false, turn = 0, late = [];
    const flow = h('div.mo-flow', { key: 'flow', class: user && 'own' }), tail = h('div.mo-tail', { key: 'tail' }), hint = h('div', { role: 'status' });
    const opts = (o) => ({ ...(user && { user }), ...(topic && { topic }), ...(special && { special: true }), ...o }), at = (id) => S.post(id)?.at || '';
    const item = (id) => { if (!items.has(id)) items.set(id, entry(stage, id, { mode: user ? 'own' : 'feed' })); return items.get(id); };

    // ---------- 排版 ----------
    /** 上面的東西變高變矮時，正在看的那一則留在原來的位置 */
    const hold = (fn) => {
      const b = v.body; if (b.scrollTop < 8) { fn(); return; }
      const edge = b.getBoundingClientRect(), k = edge.height / b.offsetHeight || 1, el = [...flow.children].find((n) => n.getBoundingClientRect().bottom > edge.top + 40), y = el?.getBoundingClientRect().top; fn();
      const d = el?.isConnected ? (el.getBoundingClientRect().top - y) / k : 0; if (Math.abs(d) > .5) b.scrollTop += d;   // 沒有差就不要動它：一設定，正在捲回最上面的動作會被打斷
    };
    const day = (t, n, now) => h(now ? 'h2.mo-now' : 'h2.mo-day', { key: 'd' + time.dayKey(t), style: { '--rows': n } }, mark(t, now ? 'big' : ''));
    const tab = (on, label) => h('button', { role: 'tab', 'aria-selected': special === on, onclick: () => { if (special === on) return; special = on; ids = null; next = null; late = []; stuck = miss = null; lay(); first(); } }, label);
    const lay = () => {
      const days = new Map(), today = time.dayKey(), out = [];
      for (const id of ids || []) { const p = S.post(id), k = p && time.dayKey(p.at); if (!k) continue; if (days.has(k)) days.get(k).push(id); else days.set(k, [id]); }
      if (whole) out.push(day(Date.now(), (days.get(today)?.length || 0) + 1, true), h('div.mo-tabs', { key: 'tabs', role: 'tablist', 'aria-label': '看誰的動態' }, tab(false, '全部'), tab(true, '特別關注')));
      for (const [k, list] of days) { if (!whole || k !== today) out.push(day(time.fromKey(k), list.length)); out.push(list.map((id) => item(id).el)); }
      paint(flow, out); paint(tail, end()); pen.hidden = !ids || (user && !own) || (!ids.length && !next && !special); v.redraw.now();
    };
    const end = () => {
      if (stuck) return h('p', '下面的還沒讀到 ', btn('再試一次', () => { stuck = null; more(); }, { kind: 'text', small: true }));
      if (!ids?.length || next) return null;
      return user && head?.days ? h('p', '只看得到最近' + lately(head.days) + '的動態') : null;
    };
    const none = () => (user ? h('div.mo-none', h('p', own ? '你寫的都會照日期收在這裡。' : '這裡還沒有你看得到的動態。'), own && btn('寫第一則', write, { kind: 'main' }))
      : topic ? h('div.mo-none', h('p', '還沒有好友寫到這個話題。'))
        : special ? h('div.mo-none', h('p', '把好友設成特別關注，他們寫的會單獨放在這裡。'), btn('去通訊錄', () => go(stage, 'contacts'), { kind: 'ghost' }))
          : h('div.mo-none.first', h('div.still', { 'aria-hidden': 'true' }, ['flower', 'tea', 'cake'].map((k, i) => thing(k, [44, 60, 48][i]))), h('h2', '今天還是空白的'), h('p', '好友寫的會照日期排在這裡。'), btn('寫第一則', write, { kind: 'main' })));

    // ---------- 讀 ----------
    async function first() {
      const t = ++turn; miss = null;
      try {
        const r = await S.page(opts(whole && !special ? { seen: true } : {})); if (!v.alive || t !== turn) return;
        const got = r.posts.map((p) => p.id), old = ids || [], rest = r.next && got.some((id) => old.includes(id)) ? old.filter((id) => !got.includes(id) && at(id) < r.next.at) : [];   // 已經翻到下面的留著；中間接不起來就從頭
        if (!rest.length) next = r.next || null; ids = [...got, ...rest]; head = r.head || null; late = []; stuck = null; if (user) { named(); bell(); }
        if (whole && !special) { S.seen('fresh'); box.set(S.page1(r)); }
      } catch (e) { if (!v.alive || t !== turn) return; miss = e; }
      hold(lay); say(); sight();
    }
    async function more() {
      if (busy || !next || !v.alive) return; busy = true; const t = turn;
      try { const r = await S.page(opts({ before: next })); if (!v.alive || t !== turn) return; next = r.next || null; ids.push(...r.posts.map((p) => p.id).filter((id) => !ids.includes(id))); stuck = null; } catch (e) { if (!v.alive || t !== turn) return; stuck = e; } finally { busy = false; }
      lay(); sight();
    }
    /** 有人說「變了」：安靜地重讀第一頁。變的就地換、沒了的拿掉、新的先說一聲，不擠進正在看的地方 */
    async function peek() {
      if (!ids) { await first(); return; }
      const t = turn, r = await S.page(opts()); if (!v.alive || t !== turn) return;
      const got = new Set(r.posts.map((p) => p.id)), gone = ids.filter((id) => !got.has(id) && (!r.next || at(id) > r.next.at)); if (miss) { miss = null; v.redraw(); }
      if (gone.length) { ids = ids.filter((id) => !gone.includes(id)); hold(lay); }
      late = [...got].filter((id) => !ids.includes(id)); if (whole && !special) box.set(S.page1(r)); if (!ids.length && late.length) await first(); else say();
    }
    /** 回到最上面。離得很遠就先跳到附近，不要把幾十則一路捲過去 */
    const top = () => { const b = v.body; if (b.scrollTop > b.clientHeight * 2) b.scrollTop = b.clientHeight; b.scrollTo({ top: 0, behavior: matchMedia('(prefers-reduced-motion: reduce)').matches ? 'auto' : 'smooth' }); };
    /** 有新的：說有幾則、誰寫的，按了才放進來 */
    const say = () => {
      const by = [...new Set(late.map((id) => S.post(id)?.author))].filter(Boolean).map(S.person);
      paint(hint, late.length ? h('button.mo-new', { key: 'n', onclick: stage.run(async () => { await first(); top(); }) }, avatars(by, 26, 3), '有 ' + late.length + ' 則新動態') : null);
    };
    const stale = () => h('p.mo-stale', { key: 'stale', role: 'status' }, icon('cloud-off'), '連不上，這是上次看到的', h('button', { onclick: stage.run(first) }, '再試一次'));
    const eye = new IntersectionObserver((es) => { if (es.some((x) => x.isIntersecting)) more(); }, { root: v.body, rootMargin: '0px 0px 1400px' });
    const sight = () => { eye.unobserve(tail); if (next && !stuck) eye.observe(tail); };   // 讀完一頁還看得到底，就接著讀

    // ---------- 頂列、寫 ----------
    const write = () => go(stage, 'compose', topic ? { text: '#' + topic + ' ' } : {}), pen = h('button.mo-pen', { 'aria-label': '寫動態', 'data-audit': 'off', onclick: write, hidden: true }, '寫'), who = () => S.person(user);
    const bell = () => {
      if (whole) v.right(iconBtn('bell', '互動', () => openNotes(stage), { badge: S.counts().notes }), iconBtn('more', '更多', (e) => stage.menu(e.currentTarget, [
        { icon: 'notebook', label: '我的動態', run: () => openFeed(stage, { user: pid() }) }, { icon: 'eye', label: '誰看得到我的動態', run: () => openRules(stage) }, '-', { icon: 'mail', label: '匿名箱', run: () => go(stage, 'anon') }, { icon: 'book-open', label: '年度回顧', run: () => go(stage, 'review') }])));
      else if (own) v.right(iconBtn('eye', '誰看得到我的動態', () => openRules(stage)));
      else if (user && who().friend) v.right(iconBtn('more', '更多', (e) => stage.menu(e.currentTarget, [{ icon: 'eye-off', label: '不看他的動態', run: () => mute(stage, who()) }, { icon: 'flag', label: '檢舉', bad: true, run: () => go(stage, 'report', { kind: 'user', ref: user, user, name: nameOf(who()) }) }])));
    };
    const face = () => { const p = who(); return h('header.mo-who', { key: 'who' }, h('button', { 'aria-label': nameOf(p) + '的名片', onclick: () => go(stage, own ? 'me' : 'person', { id: user }) }, avatar(p, 64)), h('div', h('h2', name(nameOf(p))), head?.state === 'none' && h('p', '還不是好友，只看得到公開的'))); };
    const named = () => { if (user) v.title(nameOf(who())); else v.title(topic ? '#' + topic : '好友動態', topic ? { big: true } : {}); }; named(); if (bar) { v.t.classList.add('so-sr'); v.head.append(bar); }
    if (user) { v.el.classList.add('big'); v.body.addEventListener('scroll', () => v.el.classList.toggle('stuck', v.body.scrollTop > 60), { passive: true }); }
    v.el.classList.add('mo-feed'); v.el.append(pen, hint); bell(); pull(v, first);
    v.draw(() => [user && face(), miss && ids && stale(), flow, !ids && (miss ? broken(miss, () => { miss = null; v.redraw(); first(); }) : waiting()), ids && !ids.length && !next && none(), tail]);

    /** 往下讀的時候「寫」先收起來，不擋著字和按鈕；往回捲、到頂、到底就回來 */
    let last = 0; v.body.addEventListener('scroll', () => { const b = v.body, y = b.scrollTop, rest = y < 60 || b.scrollHeight - b.clientHeight - y < 90; if (rest || Math.abs(y - last) > 10) { pen.classList.toggle('away', !rest && y > last); last = y; } }, { passive: true });

    // ---------- 開始 ----------
    let dirty = new Set(), raf = 0;
    v.on(S.on((what, id) => {
      if (what === 'count') bell(); else if (!v.alive) return;
      else if (what === 'post') { if (items.has(id)) { dirty.add(id); raf ||= requestAnimationFrame(() => { raf = 0; const list = dirty; dirty = new Set(); hold(() => { for (const x of list) items.get(x)?.redraw.now(); }); }); } }
      else if (what === 'gone') { late = late.filter((x) => x !== id); if (ids?.includes(id)) { ids = ids.filter((x) => x !== id); hold(lay); items.get(id)?.stop(); items.delete(id); } say(); }
      else if (what === 'new') { if (!topic && (!user || own)) first().then(() => { v.body.scrollTop = 0; }); }
      else if (what === 'shake') first();
    }));
    const ear = watch(['moment'], () => Promise.all([S.recount(), peek()])); v.on(ear).on(() => { eye.disconnect(); cancelAnimationFrame(raf); for (const x of items.values()) x.stop(); });
    (async () => { const old = box?.get(); if (old?.posts?.length) { const list = await S.recall(old); if (!v.alive || ids) return; ids = list; next = null; lay(); } await first(); S.recount().catch(() => {}); })();
  });
}

/** 往下拉：花瓣一片一片打開，開滿了放手就去看有沒有新的 */
function pull(v, refresh) {
  const art = thing('flower', 30), petals = [...art.children], el = h('div.mo-pull', { 'aria-hidden': 'true' }, art), b = v.body, FULL = 62; let y0 = null, d = 0, on = false; v.el.append(el);
  const set = (n, soft) => { v.inner.style.transition = soft ? 'transform .3s var(--ease)' : ''; v.inner.style.transform = n ? `translate3d(0, ${n}px, 0)` : ''; el.style.opacity = n > 8 ? 1 : 0; petals.forEach((p, i) => { p.style.opacity = i > 4 ? Math.min(1, n / 30) : n >= FULL * (i + 1) / 5 ? 1 : 0; }); };
  b.addEventListener('touchstart', (e) => { y0 = !on && b.scrollTop <= 0 && e.touches.length === 1 ? e.touches[0].clientY : null; d = 0; }, { passive: true });
  b.addEventListener('touchmove', (e) => {
    if (y0 == null) return; const k = b.getBoundingClientRect().height / b.offsetHeight || 1, far = (e.touches[0].clientY - y0) / k;
    if (far <= 0 || b.scrollTop > 0) { if (d) set(0, true); d = 0; if (far < -4) y0 = null; return; }
    if (e.cancelable) e.preventDefault(); d = Math.min(96, far * .5); set(d);
  }, { passive: false });
  const up = async () => {
    if (y0 == null) return; y0 = null; if (d < FULL) { if (d) set(0, true); return; }
    on = true; set(FULL, true); el.classList.add('go'); try { await refresh(); } finally { on = false; if (v.alive) { el.classList.remove('go'); set(0, true); } }
  };
  b.addEventListener('touchend', up); b.addEventListener('touchcancel', up);
}
