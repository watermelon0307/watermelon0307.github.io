// 個人主頁：看一個人的主頁。
//   openHome(stage, { user })               不給 user 就是自己的
//   openHome(stage, { as, name, draft })    自己的主頁在別人眼裡的樣子：as＝好友編號，不給就是陌生人；draft＝還沒發布的內容
// 誰看得到哪一塊由伺服器決定，這裡拿到什麼就畫什麼。畫法在 home/page.mjs，方塊在 blocks.mjs。
import { h, svg, paint, icon, btn, iconBtn, empty, waiting, broken, name, nameOf, qr, copy, css } from '../social/kit.mjs';
import { rpc, pid, me, cache, watch, maybe } from '../social/net.mjs';
import { faces, save } from '../social/media.mjs';
import { apply, chat } from '../social/person.mjs';
import { shareCard, pickFriends, contacts } from '../social/share.mjs';
import { snap } from '../social/snap.mjs';
import { go } from '../social/go.mjs';
import { KINDS, fetchBlock } from './blocks.mjs';
import { page, front, settle, accentOf, styleOf } from './home/page.mjs';

// 最近看過的幾個主頁留在這台：下次先畫出來再更新。頭像不重複存（faces 那邊有）
const box = cache('homes', 900000);
const kept = { get: (id) => box.get()?.[id] || null, set(id, d) { const all = box.get() || {}; delete all[id]; all[id] = JSON.parse(JSON.stringify(d, (k, v) => (k === 'avatar' ? null : v))); for (const k of Object.keys(all).slice(0, -8)) delete all[k]; box.set(all); }, drop(id) { const all = box.get() || {}; delete all[id]; box.set(all); } };
export const people = (d) => [d.person, ...(d.guests?.people || [])].filter(Boolean);

/** 頁面的底色、主色跟著主頁走；頂列捲過名字才變成一條；日記的格線和 iPad 左欄量過再擺 */
export function dress(v, get) {
  v.el.classList.add('pf-view'); let tone = '', t = 0;
  const stick = () => { const nm = v.inner.querySelector('.pf .nm'); v.el.classList.toggle('stuck', !nm || nm.getBoundingClientRect().bottom < v.head.getBoundingClientRect().bottom - 4); };
  const fix = () => { cancelAnimationFrame(t); t = requestAnimationFrame(() => { if (!v.alive) return; const d = get(), k = d?.open ? accentOf(d) : 't0'; if (k !== tone) { if (tone) v.el.classList.remove(tone); v.el.classList.add(tone = k); } v.el.dataset.pf = d?.open ? styleOf(d) : 'plain'; settle(v.inner.querySelector('.pf'), v.body.clientHeight); stick(); }); };
  const eye = new ResizeObserver(fix); eye.observe(v.body); v.on(() => eye.disconnect()); v.body.addEventListener('scroll', stick, { passive: true }); document.fonts?.ready.then(fix); return fix;
}
/** 關著的門：看不到的主頁，不說是哪一種看不到 */
const door = () => svg('svg.pf-door', { viewBox: '0 0 200 190', 'data-so': '', 'aria-hidden': 'true' }, svg('path', { d: 'M8 168H192', class: 'l' }), svg('path', { d: 'M58 168V26h84v142', class: 'f' }), svg('path', { d: 'M66 168V34h68v134z', class: 'd' }), svg('path', { d: 'M76 46h48v44H76zM76 102h48v50H76z', class: 'l' }), svg('circle', { cx: 127, cy: 98, r: 3.2, class: 'k' }), svg('path', { d: 'M66 166.5h68', class: 'g' }), svg('path', { d: 'M52 176h96l8 8H44z', class: 'm' }));

export async function openHome(stage, o = {}) {
  await css(import.meta.url, './profile.css');
  const id = 'as' in o ? pid() : o.user || pid(), seen = 'as' in o, own = id === pid();
  let d = seen ? null : kept.get(id), error = null, old = false, gift = false, traced = false; const got = new Map();
  return stage.push((v) => {
    const fix = dress(v, () => d);
    if (d) faces.fill(people(d)).then(() => v.alive && v.redraw());
    // ---- 讀 ----
    async function extras(again) {
      const want = [...new Set(d.blocks.map((b) => b.type))].filter((t) => KINDS[t]?.load);
      if (seen) { for (const t of want) got.set(t, { data: 1, b: { draw: () => h('p.none', '照「' + KINDS[t].name + '」自己的設定顯示') } }); return; }
      await Promise.all(want.map(async (t) => { if (got.has(t) && !again) return; const x = await fetchBlock(t, { user: id, mine: own }); if (v.alive && x) { got.set(t, x); v.redraw(); } }));
    }
    async function load(again) {
      try {
        const known = await faces.known(), r = seen ? await rpc('home_preview', { p_as: o.as || null, p_draft: o.draft || null }) : await maybe(rpc('home', { p_user: id, p_known: known }), 'old');
        if (!v.alive) return; error = null;
        if (r === 'old') { old = true; v.redraw(); return; }
        await faces.fill(people(r)); if (!v.alive) return; d = r;
        if (!seen) { if (r.open) kept.set(id, r); else kept.drop(id); }
        v.redraw(); if (d.open) { await extras(again); trace(); }
      } catch (e) { error = e; if (v.alive) v.redraw(); throw e; }
    }
    /** 留下足跡：兩邊都開了來訪才算，待一下才記，點錯進來的不算 */
    function trace() { if (seen || traced || !d.can.trace) return; traced = true; const t = setTimeout(() => { if (stage.top !== v) { traced = false; return; } rpc('home_visit', { p_user: id }).catch(() => { traced = false; }); }, 1500); v.on(() => clearTimeout(t)); }
    // ---- 做 ----
    const book = (write) => go(stage, 'guestbook', { user: id, write });
    const talk = stage.run(async () => chat(await rpc('direct', { p_friend: id })));
    const add = async () => {
      const r = await apply(stage, d.person); if (!r) return;
      if (r.state === 'not_found') { stage.toast('對方暫不接受申請'); return; }
      stage.toast(r.state === 'friend' ? '你們是好友了' : '申請已送出', r.room ? { action: { label: '傳訊息', run: () => chat(r.room) } } : {}); load().catch(() => {});
    };
    const accept = stage.run(async () => {
      const q = (await rpc('requests')).incoming.find((x) => x.from.id === id); if (!q) throw new Error('申請已處理過');
      const r = await rpc('respond', { p_id: q.id, p_accept: true, p_opts: {} }); stage.toast('你們是好友了', r.room ? { action: { label: '傳訊息', run: () => chat(r.room) } } : {}); await load();
    });
    const block = stage.run(async () => {
      const who = nameOf(d.person);
      if (d.person.state === 'friend' && !(await stage.confirm({ title: ['封鎖 ', name(who)], text: '你們不再是好友，互相看不到、也傳不了訊息。你這邊的聊天記錄會刪掉。', ok: '封鎖', danger: true }))) return;
      const pal = d.person.state === 'friend'; await rpc('block', { p_user: id }); kept.drop(id);
      stage.toast('已封鎖', { action: { label: '解除封鎖', run: () => rpc('unblock', { p_user: id }).then(() => { stage.toast(pal ? '解除了，要重新加好友' : '解除了'); if (v.alive) load().catch(() => {}); }, (e) => stage.fail(e)) } }); await load();
    });
    const report = async () => { const s = await go(stage, 'report', { kind: 'home', ref: id, user: id, name: nameOf(d.person) }), r = await s?.done; if (r?.blocked) { kept.drop(id); load().catch(() => {}); } };
    const peek = () => pickView(stage);
    const more = (e) => stage.menu(e.currentTarget, own ? [
      { icon: 'share', label: '分享主頁', run: () => openShare(stage, d) }, { icon: 'eye', label: '用別人的眼光看', run: peek }, '-',
      { icon: 'users', label: '誰看得到', run: () => go(stage, 'homeedit', { tray: 'who' }) }, { icon: 'user', label: '改暱稱與簽名', run: () => go(stage, 'profile') }
    ] : [
      d.can.share && { icon: 'share', label: '分享主頁', run: () => openShare(stage, d) }, { icon: 'id-card', label: d.person.state === 'friend' ? '好友資料' : '名片', run: () => go(stage, d.person.state === 'friend' ? 'friend' : 'person', { id }) }, '-',
      { icon: 'flag', label: '檢舉', bad: true, run: report }, { icon: 'ban', label: '封鎖', bad: true, run: block }
    ]);
    // ---- 畫 ----
    const act = (glyph, label, onclick) => h('button.pf-act', { 'aria-label': label, onclick }, icon(glyph));
    function foot() {
      if (!d?.open) return null;
      if (seen) return h('div.pf-seen', { key: 'seen' }, icon('eye'), h('span', o.as ? [name(o.name), '看到的樣子'] : '陌生人看到的樣子'), h('button', { onclick: async () => { const x = await pickView(stage, { value: o.as || '', draft: o.draft, stay: true }); if (x) { Object.assign(o, x); load().catch((e) => stage.fail(e)); } } }, '換一位'));
      if (own) return [btn('編輯主頁', () => go(stage, 'homeedit'), { kind: 'main', icon: 'pencil', key: 'main' }), act('sticky-note', '留言板', () => book()), act('footprints', '最近來訪', () => go(stage, 'visitors'))];
      const s = d.person.state, main = s === 'friend' ? btn('傳訊息', talk, { kind: 'main', icon: 'message', key: 'talk' }) : s === 'pending_in' ? btn('通過申請', accept, { kind: 'main', icon: 'user-check', key: 'accept' }) : s === 'pending_out' ? btn('等對方通過', null, { disabled: true, key: 'wait' }) : d.can.add ? btn('加好友', add, { kind: 'main', icon: 'user-plus', key: 'add' }) : null;
      const rest = [d.can.book && act('sticky-note', d.can.write ? '留言' : '看留言板', () => book(d.can.write)), gift && s === 'friend' && act('gift', '送禮物', () => go(stage, 'gifts', { user: id, send: true }))].filter(Boolean);
      return main || rest.length ? [main, ...rest] : null;
    }
    v.draw(() => {
      fix(); v.foot(foot());
      const who = d?.person || (own ? me() : null); v.title(seen ? '預覽' : who ? nameOf(who) : '個人主頁'); v.right(!seen && d?.open && iconBtn('more', '更多', more));
      if (old) return h('div.pf-pad', empty({ icon: 'hourglass', title: '個人主頁還沒開通', text: '伺服器更新之後就會出現。' }));
      if (!d) return h('div.pf-pad', error ? broken(error, () => load().catch(() => {})) : waiting());
      if (!d.open) return seen ? h('div.pf-shut', door(), h('h2', '門關著'), h('p', o.as ? '照現在的設定，他看不到你的主頁。' : '照現在的設定，陌生人看不到你的主頁。')) : h('div.pf-shut', door(), h('h2', '門關著'), h('p', '這個主頁沒有開給你看。'), btn('看名片', () => go(stage, 'person', { id }), { small: true }));
      const s = d.set || {};
      return page(d, { stage, got, onbook: seen ? null : () => book(), onwrite: seen ? null : () => book(true),
        tail: [own && !seen && s.held && h('p.pf-word', { key: 'held', role: 'status' }, icon('shield', 18), h('span', '有人檢舉這個主頁，審核完之前別人看不到。')), error && !seen && h('p.pf-word', { key: 'off', role: 'status' }, icon('cloud-off', 18), h('span', '連不上伺服器，這是上次看到的樣子。')), own && !seen && !d.rev && h('p.pf-word', { key: 'new' }, icon('sparkles', 18), h('span', '這一頁照你的意思排：照片、最近在看的、想說的話。'))] });
    });
    if (seen) load().catch(() => {}); else { const w = watch(['home', 'mood'], load, { first: true }); v.on(w.stop); v.onShow(() => { load(true).catch(() => {}); }); if (!own) import('./gifts.mjs').then((m) => { gift = !!m.openGifts; if (v.alive) v.redraw(); }, () => {}); }   // lint-ok 禮物是另一組做的，沒有就不放按鈕
  });
}
/** 用誰的眼光看：陌生人，或挑一位好友。stay＝只回傳挑了誰 */
export async function pickView(stage, { value, draft, stay } = {}) {
  const w = await stage.choose({ title: '用誰的眼光看', value, items: [{ id: 'none', icon: 'user', title: '陌生人', sub: '不是好友的人，或拿到連結的人' }, { id: 'pal', icon: 'users', title: '某位好友', sub: '照他的標籤和你的設定' }] });
  if (!w) return null; let x = { as: '', name: '' };
  if (w === 'pal') { const r = await pickFriends(stage, { title: '用誰的眼光看', one: true }); if (!r) return null; const f = (await contacts()).friends.find((p) => p.id === r[0]); x = { as: r[0], name: f ? nameOf(f) : '好友' }; }
  return stay ? x : openHome(stage, { ...x, draft });
}

// ---------- 分享 ----------
const link = (path) => { const T = window.top, own = T.Capacitor?.isNativePlatform?.() && T.YOWEN_AUTH_CONFIG?.siteUrl; return new URL('?yw_open=' + encodeURIComponent('/link/social/' + path), own ? new URL(own) : new URL('../../', import.meta.url)).href; };   // App 裡面沒有網址，用正式網站的
let lib = null; const qrReady = () => (window.qrcode ? Promise.resolve() : (lib ||= new Promise((ok, no) => { const s = document.createElement('script'); s.src = new URL('../../vendor/qrcode-generator/qrcode.js', import.meta.url).href; s.onload = ok; s.onerror = () => { lib = null; s.remove(); no(new Error('二維碼沒有載入，再試一次。')); }; document.head.append(s); })));
/** 傳給朋友、貼到動態、連結、圖片。主頁沒有開給所有人的時候，連結先帶到加好友 */
export async function openShare(stage, d) {
  const open = !d.mine || (d.set.who === 'all' && !d.set.protected), url = open ? link('home=' + d.id) : link('add=' + me().code), who = d.person.nickname; let ready = false;
  // 圖片存出去誰都看得到：只放公開的資料，別人的虹信號也不印上去
  const face = { ...d, facts: d.mine ? d.facts.filter((x) => x.all) : [], seen: null, person: { ...d.person, mood: null, handle: d.mine ? d.person.handle : null } };
  const card = { t: 'home', id: d.id }, poster = h('div.pf-poster', { class: ['pf', 'pf-' + styleOf(d), accentOf(d)], 'data-pf': styleOf(d) });
  const way = (glyph, label, run) => h('button', { key: label, onclick: stage.run(run) }, icon(glyph, 22), h('span', label));
  const s = stage.sheet({ title: '分享主頁', body: () => [
    h('div.pf-hold', { key: 'hold' }, poster), h('p.so-note', { key: 'n', style: { textAlign: 'center' } }, open ? '有連結的人都看得到公開的部分' : '主頁沒有開給所有人，連結會先請對方加好友'),
    h('div.pf-ways', { key: 'w' }, way('camera', '貼到動態', () => { s.close(); go(stage, 'compose', { card }); }), way('link', '複製連結', async () => { if (await copy(url)) stage.toast('連結複製好了'); else stage.toast('複製不了，換個瀏覽器試試'); }), way('download', '存成圖片', shoot))
  ], foot: btn('傳給朋友', () => { s.close(); shareCard(stage, card, who + '的主頁').catch((e) => stage.fail(e)); }, { kind: 'main', block: true, icon: 'send' }) });
  async function shoot() { if (!ready) await draw(); await save(await snap(poster, { scale: 3 }), who + '的主頁.png', 'image/png'); }
  const fit = () => { const k = Math.min(1, 320 / poster.offsetHeight, (poster.parentElement?.clientWidth || 360) / 360); poster.parentElement.style.height = poster.offsetHeight * k + 'px'; poster.style.transform = `translateX(-50%) scale(${k})`; };
  async function draw() { await qrReady(); paint(poster, [front(face), h('div.pf-tag', { key: 'tag' }, qr(url, { label: '主頁的二維碼' }), h('span', h('b', name(who), '的主頁'), h('small', open ? '用相機掃一下就到' : '掃一下，先加好友')))]); settle(poster); ready = true; await new Promise((r) => setTimeout(r, 60)); fit(); }
  await draw().catch((e) => { if (s.open) stage.fail(e); });
  return s;
}
