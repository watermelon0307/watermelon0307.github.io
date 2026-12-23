// 年度回顧：把這一年裡自己勾選的東西做成一本翻得動的生活冊。openReview(stage, { year })
//   書架（做過的）→ 挑選（只有打勾的才放進去；一開始什麼都沒勾）→ 一本（六種版型、書名、開場、結尾、要不要放哪些數字）
// 存在這台裝置，也存到自己的帳號（只有本人讀得到）；發成動態或傳給好友的是畫好的圖，別人拿不到原本的內容。
import { h, svg, btn, iconBtn, icon, list, section, area, input, field, chips, switchRow, empty, waiting, css } from '../social/kit.mjs';
import { rpc, uid, uuid } from '../social/net.mjs';
import { vault, putMedia, shrink, save } from '../social/media.mjs';
import { pickRooms } from '../social/share.mjs';
import { go } from '../social/go.mjs';
import * as D from './data.mjs';
import { gather, FROM } from './review-from.mjs';
import { pages, facts, picURL, forget, LOOKS, PW, PH } from './review-pages.mjs';
import { pickAim, tell, lastAim } from './see.mjs';
css(import.meta.url, './compose.css'); css(import.meta.url, './anon.css'); css(import.meta.url, './review.css');

const slot = (y) => 'moments:year:' + uid() + ':' + y, still = () => matchMedia('(prefers-reduced-motion: reduce)').matches || document.documentElement.classList.contains('wk-lite');
const myName = () => window.WarmthLink?.me?.()?.nickname || '';
const slim = (b) => ({ title: b.title, by: b.by, say: b.say, end: b.end, look: b.look, off: b.off, star: b.star, picks: b.picks.map(({ pic, own, ...x }) => ({ ...x, s: [...String(x.s || '')].slice(0, 124).join(''), ...(pic?.id ? { pic: { id: pic.id, w: pic.w, h: pic.h } } : {}) })) });
const NOW = new Date().getFullYear();

export function openReview(stage, { year } = {}) { return year ? openYear(stage, +year) : openShelf(stage); }

const load = async (y) => { const local = await vault.get('kv', slot(y)).catch(() => null), r = await rpc('yearbooks', { p_year: y }).catch(() => null), far = r?.list.find((x) => x.year === y); if (far?.data?.picks && (!local || Date.parse(far.at) > (local.at || 0) + 3000)) return { ...far.data, year: y, at: Date.parse(far.at) }; return local ? { ...local, year: y } : null; };
/** 先存裝置，再存帳號。帳號那份只有文字（書頁上最多用到 112 字）和已經上傳的圖 */
async function keep(b) { b.at = Date.now(); await vault.set('kv', slot(b.year), b); if (!uid()) return; await rpc('yearbook_save', { p_year: b.year, p_data: slim(b), p_media: [...new Set(b.picks.map((x) => x.pic?.id).filter(Boolean))].slice(0, 80) }).catch((e) => { if (e.code !== 'MISSING' && e.code !== 'NET') throw e; }); }
/** 勾到的本機照片縮小、上傳到自己的帳號，換手機才看得到。傳不上去就留在這台 */
async function lift(b, step) {
  const L = b.picks.filter((x) => x.pic && !x.pic.id && !x.pic.data); let n = 0;
  for (const x of L) { try { const src = await (x.pic.big || x.pic.src)().catch(() => x.pic.src()), blob = await (await fetch(src)).blob(), s = await shrink(blob, { side: 900, bytes: 180000 }), one = { data: s.data, w: s.w, h: s.h }; try { one.id = await putMedia(s.data, { name: '', w: s.w, h: s.h }); delete one.data; } catch { /* 留在裝置上 */ } x.pic = one; } catch { delete x.pic; } step(++n / L.length); }
  b.picks = b.picks.filter((x) => x.pic || x.t || x.s);
}
const art = () => svg('svg', { class: 'mnb-art', viewBox: '0 0 200 130', 'aria-hidden': 'true' }, svg('path', { class: 'pp', d: 'M100 34 C84 24 58 22 34 28 V108 C58 102 84 104 100 114 C116 104 142 102 166 108 V28 C142 22 116 24 100 34 Z' }), svg('path', { d: 'M100 34 V114 M28 34 V116 C56 110 84 112 100 122 C116 112 144 110 172 116 V34' }), svg('path', { class: 'ht', d: 'M50 48 q8 -3 16 -1 t18 2 M50 60 q8 -3 16 -1 t18 2 M50 72 q8 -3 14 -1 M116 50 h32 v26 h-32 Z M116 70 l10 -9 l8 7 l6 -5 l8 7 M118 88 q8 -3 14 -1 t16 0' }), svg('path', { class: 'ht', d: 'M150 8 q3 7 10 9 q-7 2 -10 9 q-2 -7 -9 -9 q7 -2 9 -9' }));

// ---------- 書架 ----------
let shelf = null;   // 開著的書架：做好、改過、刪掉之後重新讀
function openShelf(stage) {
  let L = null;
  return stage.push((v) => {
    v.title('年度回顧');
    const pull = async () => { const r = await rpc('yearbooks').catch(() => null), ys = new Set((r?.list || []).map((x) => x.year)); for (let y = NOW; y > NOW - 6; y--) if (!ys.has(y) && await vault.get('kv', slot(y)).catch(() => null)) ys.add(y); L = (await Promise.all([...ys].sort((a, b) => b - a).map(load))).filter((x) => x?.picks?.length); if (v.alive) v.redraw(); };
    const start = async () => { const have = new Set(L.map((x) => x.year)), ys = Array.from({ length: 6 }, (_, i) => NOW - i).filter((y) => !have.has(y)); const y = ys.length === 6 && ys[0] ? ys[0] : await stage.choose({ title: '哪一年', items: ys.map((id) => ({ id, title: id + ' 年' })) }); if (y) openPick(stage, y).done.then(pull); };
    v.draw(() => { if (!L) return waiting(); if (!L.length) return h('div.mnb-hi', art(), h('h2', '把這一年裝訂成冊'), h('p', '放進哪些內容，由你逐一挑選。'), btn('開始挑選', () => start(), { kind: 'main' }), h('button.so-tb', { onclick: async () => { const y = await stage.choose({ title: '哪一年', items: Array.from({ length: 6 }, (_, i) => ({ id: NOW - i, title: NOW - i + ' 年' })) }); if (y) openPick(stage, y).done.then(pull); } }, '選擇其他年份'));
      return h('div.mr-shelf', L.map((b) => h('button', { key: b.year + ':' + b.at, onclick: () => openYear(stage, b.year, b).done.then(pull) }, h('span.th', { ref: (el) => requestAnimationFrame(() => el.isConnected && el.style.setProperty('--k', el.offsetWidth / PW)) }, pages(b)[0].draw()), h('b', b.title), h('small', b.year + '・' + b.picks.length + ' 則'))), L.length < 6 && h('button.new', { key: 'new', onclick: start }, icon('plus'), '再做一本')); });
    v.el.classList.add('mnb'); shelf = pull; v.on(() => { shelf = null; }); pull();
  });
}

// ---------- 挑選 ----------
const CN = ['一', '二', '三', '四', '五', '六', '七', '八', '九', '十', '十一', '十二'];
function openPick(stage, year, old) {
  let done = false, all = null, lost = [], from = 'all', open = null, busy = 0; const on = new Map((old?.picks || []).map((x) => [x.id, x]));
  return stage.push((v) => {
    v.title(year + ' 年'); const pic = (x) => ({ ref: (el) => { if (el.__k === x.id) return; el.__k = x.id; picURL(x.pic).then((u) => { el.src = u; }, () => { el.style.visibility = 'hidden'; }); } });
    const first = () => { if (open == null && all?.length) open = +all[0].d.slice(5, 7) - 1; };
    gather(year, (l) => { all = l; if (v.alive) v.redraw(); }).then((r) => { all = r.list; lost = r.lost; for (const [id, x] of on) if (!all.some((y) => y.id === id)) all.push(x); all.sort((a, b) => a.at - b.at); first(); done = true; if (v.alive) { v.redraw(); foot(); } });
    const flip = (x) => { on.has(x.id) ? on.delete(x.id) : on.size >= 200 ? stage.toast('最多收錄 200 則') : on.set(x.id, x); v.redraw(); foot(); };
    const next = async () => { if (busy) return; busy = .01; foot(); const b = { title: '這一年', by: myName(), say: '', end: '明年見。', look: 0, off: [], ...(old || {}), year, picks: [...on.values()].sort((a, c) => a.at - c.at).map((x) => ({ ...x, pic: x.pic ? { ...x.pic } : null })) }; if (b.star && !on.has(b.star)) b.star = null; const pics = b.picks.filter((x) => x.pic); if (pics.length > 80) { busy = 0; foot(); stage.toast('最多收錄 80 張照片'); return; }
      try { await lift(b, (p) => { busy = Math.max(.01, p); foot(); }); await keep(b); forget(); busy = 0; if (old) return v.close(b); openYear(stage, year, b); stage.pop(v); } catch (e) { busy = 0; foot(); stage.fail(e); } };
    const foot = () => v.foot(done && !all.length ? null : btn(busy ? '裝訂中 ' + Math.round(busy * 100) + '%' : on.size ? '下一步・' + on.size + ' 則' : '尚未勾選', next, { kind: 'main', block: true, disabled: !on.size || !!busy })); foot();
    v.draw(() => {
      if (!all) return waiting('整理中…'); if (!all.length) return done ? empty({ icon: 'book-open', title: year + ' 年還沒有內容', text: '先發布動態或寫日記，再回來挑選。', action: { label: '發布動態', onclick: () => go(stage, 'compose', {}) } }) : waiting('整理中…');
      const has = Object.keys(FROM).filter((k) => all.some((x) => x.k === k)), shown = all.filter((x) => from === 'all' || x.k === from), months = [...new Set(shown.map((x) => +x.d.slice(5, 7) - 1))];
      return [h('p.so-note', { style: { margin: '0 calc(var(--pad) + 4px) 12px' } }, '只有勾選的會放進冊子，存到你的帳號，只有你看得到。'), has.length > 1 && h('div.mr-src', chips([['all', '全部'], ...has.map((k) => [k, FROM[k][0]])], from, (k) => { from = k; v.redraw(); }, { label: '來源', line: true })),
        months.map((m) => { const L = shown.filter((x) => +x.d.slice(5, 7) - 1 === m), n = L.filter((x) => on.has(x.id)).length, live = open === m, P = L.filter((x) => x.pic && !x.t && !x.s), R = L.filter((x) => !P.includes(x)), every = n === L.length;
          return h('section.mr-m', { key: 'm' + m, class: live && 'on' }, h('header', h('button', { 'aria-expanded': live, onclick: () => { open = live ? -1 : m; v.redraw(); } }, icon('chevron-right', 18), h('b', CN[m] + '月'), h('small', n ? n + ' / ' + L.length : L.length + ' 則')), live && h('button.so-tb', { onclick: () => { if (every) L.forEach((x) => on.delete(x.id)); else L.forEach((x) => on.size < 200 && on.set(x.id, x)); v.redraw(); foot(); } }, every ? '取消全選' : '全選')),
            live && P.length > 0 && h('div.mr-ph', P.slice(0, 80).map((x) => h('button', { key: x.id, role: 'checkbox', 'aria-checked': on.has(x.id), 'aria-label': x.d + ' 的照片', onclick: () => flip(x) }, h('img', { alt: '', loading: 'lazy', ...pic(x) }), h('i.mr-ck', icon('check'))))),
            live && R.slice(0, 120).map((x) => h('button.mr-it', { key: x.id, role: 'checkbox', 'aria-checked': on.has(x.id), onclick: () => flip(x) }, x.pic && h('img', { alt: '', ...pic(x) }), h('span', h('b', { 'data-no-hans': '' }, (x.t && x.s ? x.t + '　' + x.s : x.t || x.s).replace(/\n+/g, ' ')), h('small', icon(FROM[x.k][1]), FROM[x.k][0] + '・' + (+x.d.slice(5, 7)) + ' 月 ' + (+x.d.slice(8)) + ' 日')), h('i.mr-ck', icon('check'))))); }),
        lost.length > 0 && h('p.so-note', { style: { margin: '14px calc(var(--pad) + 4px) 0' } }, '部分來源沒有連上，稍後再打開可重新讀取。')];
    });
  });
}

// ---------- 一本 ----------
/** 翻頁。draw(第幾頁) → 節點；拖著翻、點左右、鍵盤都可以 */
function flipper(desk, get, onturn) {
  let at = 0, g = null, turn = null, dir = 0, p = 0, raf = 0; const box = h('div.mr-book'); desk.append(box);
  const leaf = (i) => { const x = get()[i]; return x ? h('div.mr-leaf', x.draw()) : null; }, rest = () => { cancelAnimationFrame(raf); turn = null; dir = 0; at = Math.min(at, get().length - 1); box.replaceChildren(leaf(at)); onturn?.(at); };
  const pose = () => { if (turn) { turn.style.transform = `rotateY(${-150 * p}deg)`; turn.style.opacity = String(p > .82 ? (1 - p) / .18 : 1); } };
  const begin = (d) => { const to = at + d; if (dir || to < 0 || to >= get().length) return false; dir = d; if (d > 0) { turn = box.firstChild; box.prepend(leaf(to)); p = 0; } else { turn = leaf(to); p = 1; box.append(turn); } pose(); return true; };
  const settle = (to) => { const a = p, t0 = performance.now(), ms = Math.max(140, 460 * Math.abs(to - a)), run = (t) => { const q = Math.min(1, (t - t0) / ms); p = a + (to - a) * (1 - (1 - q) ** 3); pose(); if (q < 1) raf = requestAnimationFrame(run); else { if (dir > 0 && to === 1) at++; else if (dir < 0 && to === 0) at--; rest(); } }; raf = requestAnimationFrame(run); };
  const move = (d) => { if (dir) return; if (still()) { if (get()[at + d]) { at += d; rest(); } return; } if (begin(d)) settle(d > 0 ? 1 : 0); }, w = () => desk.getBoundingClientRect().width;
  desk.addEventListener('pointerdown', (e) => { if (!e.button && !dir) g = { id: e.pointerId, x: e.clientX, y: e.clientY, t: performance.now() }; });
  desk.addEventListener('pointermove', (e) => { if (g?.id !== e.pointerId) return; const dx = e.clientX - g.x; if (!g.on) { if (Math.abs(dx) < 8 || Math.abs(dx) < Math.abs(e.clientY - g.y)) return; if (still()) { g.on = 1; return; } if (!begin(dx < 0 ? 1 : -1)) { g = null; return; } g.on = 1; try { desk.setPointerCapture(e.pointerId); } catch { /* 合成事件 */ } } if (dir) { p = Math.max(0, Math.min(1, dir > 0 ? -dx / w() * 1.3 : 1 - dx / w() * 1.3)); pose(); } });
  const up = (e) => { if (g?.id !== e.pointerId) return; const dx = e.clientX - g.x, on = g.on, fast = Math.abs(dx) / Math.max(1, performance.now() - g.t) > .4; g = null; if (!on) { const r = desk.getBoundingClientRect(); if (e.type === 'pointerup') move(e.clientX > r.left + r.width * .35 ? 1 : -1); return; } if (!dir) return move(dx < 0 ? 1 : -1); settle(dir > 0 ? (p > .4 || fast ? 1 : 0) : p < .6 || fast ? 0 : 1); };
  desk.addEventListener('pointerup', up); desk.addEventListener('pointercancel', up);
  return { move, fresh: (n) => { if (n != null) at = n; rest(); }, get at() { return at; } };
}

function openYear(stage, year, given) {
  let b = given || null, P = [], book = null, err = null;
  return stage.push((v) => {
    v.title(String(year)); let st = 0; const store = () => { clearTimeout(st); st = setTimeout(() => (st = 0, keep(b)).catch((e) => v.alive && stage.fail(e)), 900); }; v.on(async () => { if (st) { clearTimeout(st); await keep(b).catch(() => {}); } shelf?.(); });
    const count = h('span'), turned = (i) => { count.textContent = i + 1 + ' / ' + P.length; }, desk = h('div.mr-desk', { tabindex: '0', role: 'group', 'aria-label': '年度回顧，左右翻頁', 'data-no-press': '', onkeydown: (e) => { if (e.key === 'ArrowRight') book.move(1); if (e.key === 'ArrowLeft') book.move(-1); } });
    const lay = (n) => { P = pages(b); book.fresh(n); }, change = (x, n) => { Object.assign(b, x); lay(n); v.redraw(); store(); };
    const fit = () => { const H = v.body.clientHeight, W = desk.clientWidth || 350, k = Math.max(.7, Math.min(W / PW, (H - 210) / PH, 1.9)); desk.style.setProperty('--k', k.toFixed(4)); };
    const more = async () => { const k = await stage.choose({ title: b.title, items: [{ id: 'pick', icon: 'list-checks', title: '重新挑選' }, { id: 'words', icon: 'edit', title: '文字與數字' }, b.picks.some((x) => x.pic) && { id: 'star', icon: 'image', title: '封面照片' }, { id: 'drop', icon: 'trash', title: '刪除這本', bad: true }] });
      if (k === 'pick') { const r = await openPick(stage, year, b).done; if (r) change(r, 0); } if (k === 'words') words(); if (k === 'star') star(); if (k === 'drop' && await stage.confirm({ title: '刪除這本年冊？', text: '只刪除冊子，原本的動態、日記與照片不受影響。', ok: '刪除', danger: true })) { clearTimeout(st); st = 0; try { await vault.del('kv', slot(year)); await rpc('yearbook_save', { p_year: year, p_data: null, p_media: [] }).catch((e) => { if (e.code !== 'MISSING') throw e; }); stage.toast('已刪除'); v.close(); } catch (e) { stage.fail(e); } } };
    const words = () => { const F = facts(b); stage.sheet({ title: '文字與數字', full: true, body: (l) => [field('書名', input({ value: b.title, max: 24, placeholder: '這一年', oninput: (t) => change({ title: t || '這一年' }) })), field('署名', input({ value: b.by, max: 24, raw: true, placeholder: '選填', oninput: (t) => change({ by: t }) })), field('開場', area({ value: b.say, max: 120, rows: 2, placeholder: '選填', oninput: (t) => change({ say: t }) })), field('最後一頁', area({ value: b.end, max: 80, rows: 2, placeholder: '明年見。', oninput: (t) => change({ end: t }) })), F.length > 0 && section('放進哪些數字', { note: '最多顯示 4 句。' }, list(F.map((f) => switchRow({ key: f[0], title: f.slice(1).filter(Boolean).join(''), on: !b.off?.includes(f[0]), onchange: (x) => { change({ off: x ? (b.off || []).filter((k) => k !== f[0]) : [...(b.off || []), f[0]] }); } }))))] }); };
    const star = () => { const l = stage.sheet({ title: '封面照片', body: () => h('div.mr-ph', b.picks.filter((x) => x.pic).map((x) => h('button', { key: x.id, role: 'radio', 'aria-checked': b.star === x.id, 'aria-label': x.d, onclick: () => { change({ star: x.id }, 0); l.close(); } }, h('img', { alt: '', ref: (el) => { if (!el.__k) { el.__k = 1; picURL(x.pic).then((u) => { el.src = u; }, () => {}); } } }), h('i.mr-ck', icon('check')))))}); };
    /** 一頁畫成圖 */
    const shoot = async (i) => { const { snap } = await import('../social/snap.mjs'), page = P[i].draw(), off = h('div.mr-off', { 'aria-hidden': 'true' }, page); v.el.parentNode.append(off);   // 掛在外層：上面蓋著發布頁時，這一頁本身是藏起來的
      try { const t0 = Date.now(); while ([...page.querySelectorAll('.im:not(.no) img')].some((im) => !im.complete || !im.naturalWidth) && Date.now() - t0 < 8000) await new Promise((r) => setTimeout(r, 60)); return await snap(page, { scale: 3.6, width: PW, height: PH, type: 'image/jpeg', quality: .92 }); } finally { off.remove(); } };
    const saveOne = async () => { await save(await shoot(book.at), year + '-' + (book.at + 1) + '.jpg', 'image/jpeg'); stage.toast('已儲存這一頁'); };
    const saveAll = async () => { let at = 0; const l = stage.sheet({ title: '儲存整本', body: () => h('div.mr-go', h('b', at + ' / ' + P.length), h('i', { style: { width: at / P.length * 100 + '%' } })) }); let stop = false; l.done.then(() => { stop = true; }); try { const { Pack } = await import('../social/pack.mjs'), z = new Pack(); for (let i = 0; i < P.length && !stop; i++) { at = i + 1; l.redraw(); z.add(String(i + 1).padStart(2, '0') + '.jpg', new Uint8Array(await (await shoot(i)).arrayBuffer())); } if (!stop) { await save(z.blob(), year + '.zip', 'application/zip'); stage.toast('已儲存'); } } finally { l.close(); } };
    const choosePages = () => new Promise((ok) => { const on = new Set(Array.from({ length: Math.min(9, P.length) }, (_, i) => i)); if (P.length <= 9) return ok([...on]); const last = P.length - 1; on.delete(8); on.add(last); const l = stage.sheet({ title: '選擇頁面', full: true, body: () => h('div.mr-shelf.mr-pk', P.map((x, i) => h('button', { key: x.key, role: 'checkbox', 'aria-checked': on.has(i), 'aria-label': '第 ' + (i + 1) + ' 頁', onclick: () => { on.has(i) ? on.delete(i) : on.size < 9 ? on.add(i) : stage.toast('最多 9 頁'); l.redraw(); foot(); } }, h('span.th', { ref: (el) => requestAnimationFrame(() => el.isConnected && el.style.setProperty('--k', el.offsetWidth / PW)) }, x.draw()), h('i.mr-ck', icon('check'))))) }); const foot = () => l.foot(btn('選好了・' + on.size + ' 頁', () => l.close([...on].sort((a, c) => a - c)), { kind: 'main', block: true, disabled: !on.size })); foot(); l.done.then((r) => ok(Array.isArray(r) ? r : null)); });
    const post = async () => { const L = await choosePages(); if (!L) return; openPost(stage, b, L, shoot); };
    const send = async () => { const to = await pickRooms(stage, { title: '傳給誰' }); if (!to) return; stage.toast('正在傳送…', { ms: 9000 }); const blob = await shoot(0), i = book.at || 0, more = i ? await shoot(i) : null; for (const f of [blob, more].filter(Boolean)) { const s = await shrink(f, { side: 1440, bytes: 620000 }); for (const r of to) { await rpc('send', { p_room: r.id, p_kind: 'image', p_body: '', p_meta: { img: s.data, w: s.w, h: s.h }, p_client_id: uuid() }); } } stage.toast('已傳送'); };
    const out = async () => { const k = await stage.choose({ title: '分享', items: [{ id: 'post', icon: 'image', title: '發成動態' }, { id: 'send', icon: 'send', title: '傳給好友', sub: '封面與目前這一頁' }, { id: 'one', icon: 'download', title: '儲存這一頁' }, { id: 'all', icon: 'archive', title: '儲存整本' }] }); try { if (k === 'post') await post(); if (k === 'send') await send(); if (k === 'one') await saveOne(); if (k === 'all') await saveAll(); } catch (e) { stage.fail(e); } };
    const start = () => { v.right([iconBtn('edit', '文字與數字', words), iconBtn('more', '更多', more)]); fit(); if (!book) { book = flipper(desk, () => P, turned); lay(0); } v.redraw(); v.foot(btn('分享', out, { kind: 'main', block: true, icon: 'share' })); };
    v.draw(() => { if (!b) return err ? empty({ icon: 'book-open', title: year + ' 年還沒有做', action: { label: '開始挑選', onclick: () => { openPick(stage, year); stage.pop(v); } } }) : waiting();
      return [desk, h('div.mr-bar', iconBtn('chevron-left', '上一頁', () => book.move(-1)), count, iconBtn('chevron-right', '下一頁', () => book.move(1))), h('div.mr-looks', { role: 'radiogroup', 'aria-label': '版型' }, LOOKS.map((t, i) => h('button', { key: 'k' + i, role: 'radio', 'aria-checked': (b.look || 0) === i, onclick: () => change({ look: i }) }, h('span.th', { key: 'th' + b.at + b.title + b.star, keep: true }, pages({ ...b, look: i })[0].draw()), t)))]; });
    const R = new ResizeObserver(() => b && fit()); R.observe(v.body); v.on(() => R.disconnect());
    if (b) setTimeout(start); else load(year).then((x) => { if (!v.alive) return; b = x; if (b) start(); else { err = true; v.redraw(); } });
  });
}

// ---------- 發成動態 ----------
function openPost(stage, b, L, shoot) {
  let text = '', aim = { ...lastAim() }, circle = null, busy = 0; const key = uuid(); if (aim.see === 'private') aim = { see: 'friends', see_ids: [] };
  return stage.push((v) => {
    v.title('發成動態'); v.el.classList.add('mc'); const P = pages(b);
    const send = async () => { if (busy) return; busy = .02; foot(); try { const ids = []; for (const i of L) { const s = await shrink(await shoot(i), { side: 1440, bytes: 420000 }); ids.push(await putMedia(s.data, { name: '', w: s.w, h: s.h })); busy = ids.length / (L.length + 1); foot(); } await D.post({ type: 'year', text: text.trim(), data: { year: b.year, title: b.title }, media: ids, see: aim.see, see_ids: aim.see_ids, key }); stage.toast('已發布'); v.close(); } catch (e) { busy = 0; foot(); stage.fail(e); } };
    function foot() { const t = tell(aim, circle); v.foot(h('button.mc-aim', { 'aria-label': '誰可以看：' + t.text, onclick: async () => { const a = await pickAim(stage, aim, { ai: false }); if (a) { aim = a; foot(); } } }, icon(aim.see === 'public' ? 'globe' : aim.see === 'private' ? 'lock' : 'eye'), h('span', h('b', t.text)), icon('chevron-right', 16)), btn(busy ? Math.round(busy * 100) + '%' : '發布', send, { kind: 'main', class: 'mc-go', disabled: !!busy })); }
    v.draw(() => [h('textarea.mc-text', { key: 'text', value: text, maxlength: 1000, rows: 1, placeholder: '寫點什麼', 'aria-label': '內容', oninput: (e) => { text = e.currentTarget.value; } }), h('div.mr-looks', L.map((i) => h('div', { key: 'p' + i }, h('span.th', P[i].draw())))), h('p.so-note', '發布的是圖片，看得到的人都能儲存。')]);
    foot(); D.circle((c) => { circle = c; }).then((c) => { circle = c; if (v.alive) foot(); }, () => {});
  });
}
