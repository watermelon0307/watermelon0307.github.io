// 長截圖：挑一段對話，重新排成一張乾淨的長圖。不是把螢幕拍下來：收起來的長文和表格整個攤開，收回的訊息不會出現。
//   openPick(X, C, 那一則)       先挑從哪裡到哪裡
//   openShot(X, C, stage, 訊息)  看成品，存圖、分享、傳到聊天（多選之後直接到這裡）
//   openLong(stage, 圖)          在 App 裡看一張很長的圖
import { h, icon, avatar, btn, iconBtn, chips, empty, time, okImg, name } from '../../social/kit.mjs';
import { cache, rpc, uuid } from '../../social/net.mjs';
import { snap } from '../../social/snap.mjs';
import { save, readData } from '../../social/media.mjs';
import { pickRooms } from '../../social/share.mjs';
import { rich, plain, parse, ready } from './view.mjs';
import { isVoice, strip, words } from './voice.mjs';

const W = 360, MOST = 200;                 // 圖寬 360 點：三倍就是 1080 像素
const ONE = 4900, TALL = 7800, SEND = 2600; // 一張最高幾點：三倍畫得下的、兩倍畫得下的、傳到聊天室看得清楚的
const LET = 'ABCDEFGHIJKLMNOPQRSTUVWXYZ', DAY = 864e5;
const FAMILY = /^[陳林黃張李王吳劉蔡楊許鄭謝郭洪邱曾廖賴徐周葉蘇莊呂江何蕭羅高潘簡朱鍾游彭詹胡施沈余盧梁趙顏柯翁魏孫戴范方宋鄧杜侯曹薛傅丁溫紀蔣卓藍馮姚石連董唐馬田康鄒湯尤韓龔嚴袁程夏金姜童白][\u4e00-\u9fff]{2}$/;   // 有姓的三個字：叫後面兩個字也是在叫他
const ok = (m) => m.id && !m.recalled && !(m.kind === 'system' && (m.meta?.recall || !m.body));
const size = (n) => (n >= 1048576 ? (n / 1048576).toFixed(1) + ' MB' : Math.max(1, Math.round((n || 0) / 1024)) + ' KB');

// ---------- 一則訊息在圖上的樣子 ----------
/** who(C, m) → { id, nick, avatar }。hide＝匿名：名字換成代號，名片和主頁這種卡片只留種類 */
function maker(X, C, who) {
  const peers = C.info?.kind === 'group';
  /** 自訂的氣泡：照聊天室裡同一邊的氣泡穿一樣的（類別 sk-、變數 --sk-） */
  const worn = new Map(); const dress = (bub, m) => {
    const side = m.kind === 'bot' ? 'bot' : X.isMine(m) ? 'me' : 'you'; if (!worn.has(side)) { const like = (C.nodes['m' + m.id]?.node || C.dom?.list.querySelector('.lk-msg' + (side === 'me' ? '.me' : side === 'bot' ? '.bot' : ':not(.me, .bot)')))?.querySelector('.lk-bub:not(.lk-invite)'); worn.set(side, like ? [[...like.classList].filter((c) => /^sk-/.test(c)), [...like.style].filter((p) => p.startsWith('--sk')).map((p) => [p, like.style.getPropertyValue(p)])] : [[], []]); }
    const [cls, vars] = worn.get(side); bub.classList.add(...cls); for (const [p, v] of vars) bub.style.setProperty(p, v); return bub;
  };
  const drawn = (m) => { const n = X.buildMsg(m, false, 'shot').querySelector('.lk-col > :not(.lk-who, .lk-quote, .lk-directed, .lk-reactions, .lk-st)'); if (!n) return null; for (const x of [n, ...n.querySelectorAll('[data-a]')]) x.removeAttribute('data-a'); n.removeAttribute('data-menu'); return n; };
  const tile = (glyph, a, b) => h('div.lk-bub.ri-file', icon(glyph), h('span', h('b', a), b && h('small', b)));
  function body(m, hide) {
    const g = m.meta || {}, k = m.kind;
    if (k === 'text' || k === 'bot') { const ast = parse(m.body, { act: k === 'bot' }); return { el: dress(h('div.lk-bub', rich(m.body, { ast, act: k === 'bot', still: true })), m), wide: !ast.plain && ast.wide }; }
    if (isVoice(m)) { const t = words(C, m); return { el: dress(h('div.lk-bub.ri-vo', { class: t && 'cap', style: { '--w': '190px' } }, strip(X, m, undefined, { still: true, n: t && 32 }), t && h('p.ri-vc', t)), m) }; }
    if (k === 'voice') return { el: dress(h('div.lk-bub.ri-tts', icon('volume'), h('p', m.body)), m) };
    if (k === 'sticker') { const u = X.L.okImg(g.img), c = X.stickerChar(g.id); return { el: u ? h('div.lk-stk', h('img', { src: u })) : c ? h('div.lk-stk.emo', c) : tile('sticker', g.name || '表情') }; }
    if (k === 'image') { const u = X.L.okImg(g.img), r = Math.max(.42, Math.min(2.4, (Number(g.w) || 4) / (Number(g.h) || 3))); return { el: u ? h('div.lk-img', { style: { width: Math.round(r >= 1 ? 236 : Math.max(120, 252 * r)) + 'px', aspectRatio: r.toFixed(3) } }, h('img', { src: u })) : tile('image', '圖片') }; }
    if (k === 'asset') {
      const label = X.media.label(g), type = String(g.mime || ''); if (!type.startsWith('image/') || g.size > 3e6) return { el: tile(type.startsWith('video/') ? 'film' : type.startsWith('image/') ? 'image' : 'file-text', label, size(g.size)) };
      const box = h('div.lk-img', { data: { wait: 1 } }, icon('image')); X.media.asset(m.id).then(async (a) => { const im = h('img', { src: a.url }); await im.decode(); const r = Math.max(.42, Math.min(2.4, im.naturalWidth / im.naturalHeight)); box.style.width = Math.round(r >= 1 ? 236 : Math.max(120, 252 * r)) + 'px'; box.style.aspectRatio = r.toFixed(3); box.replaceChildren(im); }).catch(() => box.replaceWith(tile('image', label, size(g.size)))).finally(() => box.removeAttribute('data-wait')); return { el: box };
    }
    if (hide && k === 'card' && /^(person|intro|home|anon|moment|oshi)$/.test(g.card?.t)) return { el: tile('id-card', { person: '名片', intro: '自我介紹卡', home: '個人主頁', anon: '匿名箱', moment: '動態', oshi: '推角' }[g.card.t], '內容藏起來了') };
    return { el: drawn(m) || tile('message', plain(m.body, 60) || '訊息') };
  }
  /** 引用：說的人、說了什麼（最多兩行）。原文不在載入的範圍就用伺服器附的那一句（m.ref） */
  const quote = (m) => { if (!m.reply) return null; const from = C.msgs.find((x) => x.id === m.reply), old = from ? !from.recalled && { by: who(C, from).nick, t: ['text', 'bot'].includes(from.kind) ? from.body : X.summary(from) } : m.ref && { by: m.ref.name, t: m.ref.text }; return h('div.ri-sq', old ? [h('b', old.by), plain(old.t, 90)] : '引用的訊息看不到了'); };
  return (m, { hide = false, first = true, letter } = {}) => {
    if (m.kind === 'system') return h('div.lk-sys', h('span', m.body)); const mine = X.isMine(m), bot = m.kind === 'bot', p = who(C, m), { el, wide } = body(m, hide);
    const face = mine ? null : first ? (hide ? h('span.ri-mask', { class: 't' + (LET.indexOf(letter?.[0]) % 8), 'data-no-hans': '' }, letter || '？') : avatar(p, 36)) : h('span.ri-gap');
    const to = m.meta?.to_guest?.name, tr = C.ch?.tr?.[m.id]; if (tr?.on && tr.text) el.append(h('p.ri-str', { lang: tr.to }, tr.text));   // 正開著翻譯：一起留下來
    return h('div.lk-msg', { class: [mine && 'me', bot && 'bot', wide && 'ri-wide', !first && 'on'] }, face, h('div.lk-col', first && !mine && !hide && (peers || bot) && h('div.lk-who', h('b', name(p.nick)), bot && h('span', 'AI 角色')), quote(m), to && h('div.ri-sq', '點名 ' + to), el,
      m.reactions?.length > 0 && h('div.ri-sr', m.reactions.map((r) => h('span', r.emoji, r.n > 1 && h('i', r.n))))));
  };
}
/** 一串訊息 → 每一則怎麼接：隔太久、換一天要寫時間；同一個人連著說的靠在一起。lead：第一則前面也寫日期 */
function flow(list, mine, who, lead) {
  let last = null, run = ''; return list.map((m) => {
    const t = +new Date(m.at), gap = !last && !lead ? '' : !last || time.dayKey(t) !== time.dayKey(last) ? time.date(t) + ' ' + time.weekday(t) + ' ' + time.clock(t) : t - last > 6e5 ? time.clock(t) : '', k = m.kind === 'system' ? '' : mine(m) ? 'me' : who(m).id; last = t;
    const first = !!gap || !k || k !== run; run = k; return { m, gap, first };
  });
}
/** 匿名：出場順序是 A、B、C…；沒說話但被提到的人接在後面。回傳 代號 和 要換掉的字（長的先換） */
function cast(X, C, list, who) {
  const code = new Map(), swap = new Map(), next = (id) => { if (!code.has(id)) code.set(id, LET[code.size % 26] + (code.size > 25 ? Math.floor(code.size / 26) : '')); return code.get(id); }, note = (t, l) => { t = String(t || '').trim(); if (t.length > 1) swap.set(t, l); if (FAMILY.test(t) && !swap.has(t.slice(1))) swap.set(t.slice(1), l); };
  for (const m of list) if (m.kind !== 'system' && !X.isMine(m)) { const p = who(C, m); note(p.nick, next(p.id)); }
  for (const p of Object.values(C.mem || {})) for (const t of [p.remark, p.nick, p.nickname]) note(t, p.me ? '我' : next(p.id)); for (const g of C.info?.guests || []) note(g.name, next(g.key));
  if (C.info?.kind === 'group') note(X.chatTitle(), '群聊'); return { code, swap: [...swap].sort((a, b) => b[0].length - a[0].length) };
}
function mask(root, swap) {
  const w = document.createTreeWalker(root, NodeFilter.SHOW_TEXT);
  while (w.nextNode()) { const at = w.currentNode, sys = at.parentElement.closest('.lk-sys'); let t = at.data; for (const [n, l] of swap) if (t.includes(n)) t = (sys && l === '我' ? t.replaceAll(n + ' ', n).replaceAll(' ' + n, n) : t).split(n).join(l); if (t !== at.data) at.data = t; }   // 系統訊息的名字前後有空格，換成「我」就不用了
}

// ---------- 整張紙 ----------
const range = (list) => { const t = list.map((m) => +new Date(m.at)), a = new Date(Math.min(...t)), z = new Date(Math.max(...t)); return { a, z, one: time.dayKey(a) === time.dayKey(z), same: a.getMonth() === z.getMonth() && a.getFullYear() === z.getFullYear() }; };
/** 標題、星期幾幾點，右邊用數字寫日期（12.23、12.22–23）；不放名稱的時候日期就是標題 */
function head(X, C, list, o) {
  const { a, z, one, same } = range(list), dot = (d) => d.getMonth() + 1 + '.' + d.getDate(), days = Math.round((time.fromKey(time.dayKey(z)) - time.fromKey(time.dayKey(a))) / DAY) + 1, year = a.getFullYear() !== new Date().getFullYear() && a.getFullYear() + ' 年';
  const when = one ? [time.weekday(a), time.clock(a) + (time.clock(a) === time.clock(z) ? '' : ' 到 ' + time.clock(z))] : [days < 7 ? time.weekday(a) + '到' + time.weekday(z) : days + ' 天', list.length + ' 則'];
  return h('header', h('div', h('h2', !o.name ? (one ? time.date(a) : time.date(a) + '到' + (same ? '' : ' ') + (same ? z.getDate() + ' 日' : time.date(z))) : o.anon ? '聊天紀錄' : X.chatTitle()), h('p', o.name && year && h('span', year), when.map((t) => h('span', t)))), o.name && h('b', { class: !one && 'two' }, dot(a), !one && '–' + (same ? z.getDate() : dot(z))));
}
export function paper(X, C, list, o, who) {
  const make = maker(X, C, who), parts = o.anon ? cast(X, C, list, who) : null, el = h('div.ri-shot', { class: X.main.classList.contains('custom-bubbles') && 'custom-bubbles', 'data-no-hans': '', 'data-audit': 'off' }, head(X, C, list, o),
    h('div.ri-rows', flow(list, X.isMine, (m) => who(C, m), !range(list).one).map(({ m, gap, first }) => h('div', { data: { first: first || undefined } }, gap && h('p.ri-gapt', gap), make(m, { hide: !!o.anon, first, letter: parts?.code.get(who(C, m).id) })))), h('footer', o.mark && h('span.w', 'WARMTH')));
  for (const p of X.main.style) if (p.startsWith('--bubble')) el.style.setProperty(p, X.main.style.getPropertyValue(p));
  if (parts) mask(el, parts.swap); return el;
}
/** 圖都到齊、公式縮到放得下，高度才算數 */
async function settle(el) {
  await document.fonts?.ready; const t = Date.now(), wait = (ms) => new Promise((r) => setTimeout(r, ms));
  while (Date.now() - t < 9000 && ([...el.querySelectorAll('img')].some((i) => !i.complete) || el.querySelector('[data-wait]') || (Date.now() - t < 1500 && el.querySelector('.pc-mini > .pc-box:empty, .so-tile.cv:not(:has(img))')))) await wait(80);
  // 不能左右捲了：太寬的公式縮小，太寬的表格先換行、再把字縮小
  for (const x of el.querySelectorAll('.ri-math, .ri-mi1')) { const m = x.querySelector('math'), big = x.matches('.ri-math, .d'), pad = big ? 2 * (parseFloat(getComputedStyle(x).paddingLeft) || 0) : 0, k = m && ((big ? x : x.closest('p') || x).clientWidth - pad) / m.getBoundingClientRect().width * (x.getBoundingClientRect().width / (x.offsetWidth || 1) || 1); if (k && k < .995) m.style.fontSize = 'calc(' + (big ? 1.24 : 1.12) + 'em * ' + Math.max(.4, k).toFixed(3) + ')'; }
  for (const x of el.querySelectorAll('.ri-tb')) for (let k = .94; k > .5 && x.firstChild.offsetWidth > x.clientWidth + 1; k -= .06) x.style.setProperty('--tk', k.toFixed(2));
  // 畫圖的時候是照算好的寬度重排一次，小數點後面會少一點點，剛好放得下的字就被擠到下一行：寬度先進位，只有一行的格子不換行
  const px = (x, p) => parseFloat(getComputedStyle(x)[p]) || 0, wide = [...el.querySelectorAll('.lk-bub, .lk-col')].map((x) => [x, px(x, 'width')]), one = [...el.querySelectorAll('.ri-tb p')].filter((p) => p.offsetHeight < 1.8 * px(p, 'lineHeight'));
  for (const [x, w] of wide) if (w % 1) x.style.width = Math.ceil(w) + 'px'; for (const p of one) p.style.whiteSpace = 'nowrap';
}
/** 只在兩則訊息中間切，盡量切在換人說話的地方，每一張差不多長。回傳每一張是第幾則到第幾則 */
function cut(el, limit) {
  const rows = [...el.querySelector('.ri-rows').children], all = el.offsetHeight, tall = rows.map((r) => r.offsetHeight), out = []; if (all <= limit || rows.length < 2) return [[0, rows.length]];
  const most = Math.min(limit, all / Math.ceil(all / limit) * 1.1); let from = 0, sum = rows[0].offsetTop + 60;
  for (let i = 0; i < rows.length; i++) {
    if (i > from && sum + tall[i] > most) { let c = i, back = 0; while (c > from + 1 && !rows[c].dataset.first && back < most * .3) back += tall[--c]; if (!rows[c].dataset.first) c = i; out.push([from, c]); from = c; sum = 80; for (let j = c; j < i; j++) sum += tall[j]; }
    sum += tall[i];
  }
  out.push([from, rows.length]); return out;
}
/** 複製一份：畫布上的東西不會跟著複製，要重畫一次 */
const twin = (node) => { const c = node.cloneNode(true), to = c.querySelectorAll('canvas'); node.querySelectorAll('canvas').forEach((x, i) => { try { to[i].getContext('2d').drawImage(x, 0, 0); } catch { /* 那一格留白 */ } }); return c; };
/** 一張一張的節點，放在看不到的地方等著畫 */
function pages(el, limit, bench) {
  const at = cut(el, limit); if (at.length === 1) return [el]; const rows = [...el.querySelector('.ri-rows').children];
  return at.map(([a, b], i) => { const p = el.cloneNode(false), box = h('div.ri-rows'), f = twin(el.querySelector('footer')); if (!i) p.append(twin(el.querySelector('header'))); else p.classList.add('on'); box.append(...rows.slice(a, b).map(twin)); f.append(h('span.n.so-num', i + 1 + ' / ' + at.length)); p.append(box, f); bench.append(p); return p; });
}

// ---------- 挑範圍 ----------
export function openPick(X, C, id, who) {
  // 一開始先選現在螢幕上看得到的那幾則；從某一則的選單進來，就從那一則開始
  const box = C.dom.list.getBoundingClientRect(), onscreen = [...C.dom.list.querySelectorAll('[data-id]:is(.lk-msg, .lk-sys)')].filter((n) => { const r = n.getBoundingClientRect(); return r.top + r.height * .4 >= box.top && r.bottom - r.height * .4 <= box.bottom; }).map((n) => +n.dataset.id);
  const near = (list, i, j) => list.slice(Math.max(0, i - 80), j + 81);   // 載入了幾千則的話只排附近的，往外再拿
  let all = C.msgs.filter(ok), busy = false, a = id || onscreen[0] || all.at(-1)?.id, z = id || onscreen.at(-1) || a; if (!all.length) { X.toast('這裡還沒有可以截的訊息'); return; }
  const whole = all, ia = Math.max(0, all.findIndex((m) => m.id === a)), iz = Math.max(ia, all.findIndex((m) => m.id === z)); all = near(all, ia, iz); let more = C.more || all[0] !== whole[0], newer = !!C.isle || all.at(-1) !== whole.at(-1);
  X.over.open(async (stage) => { await ready(); stage.push((v) => {
    const make = maker(X, C, who), nodes = new Map(), at = (x) => all.findIndex((m) => m.id === x); if (at(a) < 0) a = all[0].id; if (at(z) < 0) z = all.at(-1).id;
    const picked = () => all.slice(at(a), at(z) + 1), say = () => { const n = picked().length; v.title('選範圍', { sub: a === z ? '再點一則，中間的都會選起來' : n + ' 則，點訊息改開頭或結尾' }); v.foot(btn('看長截圖', () => go(), { kind: 'main', block: true })); };
    const go = () => { const l = picked(); if (l.length > MOST) { stage.toast('一次最多 ' + MOST + ' 則，範圍選小一點'); return; } openShot(X, C, stage, l, who); };
    /** 點外面的＝伸到那裡；點裡面的＝比較近的那一頭縮過來 */
    const tap = (m) => { const i = at(m.id), p = at(a), q = at(z); if (i < p) a = m.id; else if (i > q) z = m.id; else if (p === q) return; else if (i - p <= q - i) a = m.id; else z = m.id; v.redraw.now(); say(); };
    /** 往前（或在很久以前的那一段往後）多拿四十則；往前拿的時候眼前的東西不動 */
    const pull = (back) => stage.run(async () => { if (busy) return; busy = true; try { const r = await X.L.messages(C.id, back ? { before: all[0].id, limit: 40 } : { after: all.at(-1).id, limit: 40 }), got = r.messages.filter(ok), h0 = v.body.scrollHeight, y = v.body.scrollTop; if (!v.alive) return; if (back) { more = !!r.more; all = [...got, ...all]; } else { newer = r.messages.length >= 40; all = [...all, ...got]; } v.redraw.now(); if (back) v.body.scrollTop = y + v.body.scrollHeight - h0; } finally { busy = false; } });
    const older = pull(true), later = pull(false);
    v.el.classList.add('ri-pickv'); say();
    v.draw(() => { const p = at(a), q = at(z); return h('div.ri-pick', { role: 'group', 'aria-label': '訊息' }, more && h('button.ri-older', { key: 'more', onclick: older }, '更早的訊息'),
      flow(all, X.isMine, (m) => who(C, m), true).map(({ m, gap, first }, i) => { const k = m.id + (first ? 'f' : ''); if (!nodes.has(k)) nodes.set(k, make(m, { first })); return h('div.ri-r', { key: m.id, class: [i >= p && i <= q && 'on', i === p && 'a', i === q && 'z'], role: 'button', tabindex: '0', 'aria-pressed': i >= p && i <= q, 'aria-label': (m.kind === 'system' ? '' : who(C, m).nick + '，') + time.clock(m.at) + '，' + plain(X.summary(m), 40), onclick: () => tap(m), onkeydown: (e) => { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); tap(m); } } }, gap && h('p.ri-gapt', gap), h('div.ri-cutoff', { key: 'n', inert: true, 'data-audit': 'off' }, nodes.get(k))); }),
      newer && h('button.ri-older', { key: 'new', onclick: later }, '更晚的訊息')); });
    requestAnimationFrame(() => { const n = v.body.querySelector('.ri-r.z'), f = v.body.querySelector('.ri-r.a'); if (n) v.body.scrollTop = Math.max(0, Math.min(f.offsetTop - 60, n.offsetTop + n.offsetHeight - v.body.clientHeight + 40)); });
  }); });
}

// ---------- 成品 ----------
export async function openShot(X, C, stage, list, who) {
  await ready(); list = list.filter(ok); if (!list.length) { stage.toast('選到的訊息都收回了，沒有可以截的'); return null; }
  return stage.push((v) => {
    const mem = cache('ri.shot'), o = { name: true, anon: false, mark: false, ...mem.get() }, desk = h('div.ri-desk'), bench = h('div.ri-bench', { 'aria-hidden': 'true', inert: true }); let el = null, turn = 0, ready_ = null;
    const file = (i, n, ext) => '聊天紀錄 ' + time.dayKey(list[0].at) + (n > 1 ? ' ' + (i + 1) : '') + '.' + ext, share = (() => { try { return !!navigator.canShare?.({ files: [new File([new Blob(['x'], { type: 'image/png' })], 'x.png', { type: 'image/png' })] }); } catch { return false; } })(), touch = matchMedia('(pointer: coarse)').matches;
    v.el.classList.add('ri-shotv'); v.el.append(bench); v.title('長截圖');
    const lay = () => { const my = ++turn; el = paper(X, C, list, o, who); desk.replaceChildren(h('div.ri-lift', el)); ready_ = settle(el).then(() => { if (my !== turn || !v.alive) return; const at = cut(el, el.offsetHeight <= ONE ? ONE : TALL), rows = el.querySelector('.ri-rows').children; v.title('長截圖', { sub: list.length + ' 則' + (at.length > 1 ? '，會分成 ' + at.length + ' 張' : '') }); desk.querySelectorAll('.ri-snip').forEach((x) => x.remove()); at.slice(1).forEach(([i], n) => desk.firstChild.append(h('p.ri-snip', { style: { top: rows[i].offsetTop + 'px' } }, h('span', '第 ' + (n + 2) + ' 張')))); }); };
    const pick = (keys) => { for (const k of ['name', 'anon', 'mark']) o[k] = keys.includes(k); mem.set({ ...o }); lay(); foot(); };
    /** 畫成圖檔。一張一張來，手機的記憶體才夠 */
    async function shoot(limit, scale, out) { await ready_; if (!v.alive) return []; const ps = pages(el, limit, bench), got = []; try { for (const [i, p] of ps.entries()) { if (ps.length > 1) stage.toast('正在畫第 ' + (i + 1) + ' 張，共 ' + ps.length + ' 張'); got.push(await out(await snap(p, { scale: Math.min(scale, 16000 / p.offsetHeight), canvas: true }), i, ps.length, p)); if (!v.alive) break; } } finally { bench.replaceChildren(); } return got; }
    const blob = (c, type, q) => new Promise((yes, no) => c.toBlob((b) => (b ? yes(b) : no(new Error('這張圖太大了，選少一點再試。'))), type, q));
    const png = () => { const one = el.offsetHeight <= ONE; return shoot(one ? ONE : TALL, one ? 3 : 2, async (c, i, n) => new File([await blob(c, 'image/png')], file(i, n, 'png'), { type: 'image/png' })); };
    const hand = async (fs) => { try { await navigator.share({ files: fs }); } catch (e) { if (e?.name === 'NotAllowedError') { stage.toast('圖畫好了', { action: { label: '分享', run: () => navigator.share({ files: fs }).catch(() => {}) } }); } else if (e?.name !== 'AbortError') throw e; } };   // 畫太久，瀏覽器會忘記剛剛有點過：再點一次就好
    const keep = async () => { const fs = await png(); if (!fs.length) return; if (touch && share) await hand(fs); else { for (const f of fs) await save(f, f.name); stage.toast(fs.length > 1 ? '存好 ' + fs.length + ' 張了' : '存好了'); } };
    /** 聊天室的圖片有大小上限：先降一點畫質，還是太大才改成附件 */
    async function squeeze(c, i, n, p) { for (const q of [.86, .76, .66, .56]) { const u = c.toDataURL('image/jpeg', q); if (u.length < 402000) return ['image', { img: u, w: W, h: Math.min(8000, p.offsetHeight) }]; } const b = await blob(c, 'image/jpeg', .8); return ['asset', { name: file(i, n, 'jpg'), mime: 'image/jpeg', data: (await readData(b)).split(',')[1] }]; }
    const send = async () => {
      const to = await pickRooms(stage, { title: '傳到哪個聊天', note: true }); if (!to || !v.alive) return; stage.toast('正在畫圖'); const ms = await shoot(SEND, 2, squeeze); let last = null, n = 0;
      for (const r of to) { try { for (const [kind, meta] of ms) await rpc('send', { p_room: r.id, p_kind: kind, p_body: '', p_meta: meta, p_client_id: uuid() }); if (to.note) await rpc('send', { p_room: r.id, p_kind: 'text', p_body: to.note, p_meta: {}, p_client_id: uuid() }); n++; } catch (e) { last = e; } }
      if (last) stage.fail(last); else stage.toast(n > 1 ? '傳給 ' + n + ' 個聊天了' : '傳到「' + to[0].name + '」了');
    };
    v.right(share && !touch && iconBtn('share', '分享', stage.run(async () => hand(await png()))));
    const foot = () => v.foot(h('div.ri-sf', chips([['name', '標題'], ['anon', '匿名'], ['mark', '浮水印']], ['name', 'anon', 'mark'].filter((k) => o[k]), pick, { multi: true, label: '圖上要有什麼' }), o.anon && h('p', '照片裡和話裡提到的事不會遮，傳出去之前再看一次。'), h('div', btn('傳到聊天', stage.run(send), { icon: 'send' }), btn(touch && share ? '存圖或分享' : '存圖', stage.run(keep), { kind: 'main', icon: 'download' }))));
    v.draw(() => desk); foot(); lay();
  });
}

// ---------- 看長圖 ----------
/** 很長的圖塞進一個畫面會小到看不清楚：寬度佔滿、往下捲，點一下放大 */
export const openLong = async (stage, src) => { await ready(); return stage.push((v) => {
  let big = false; const im = h('img', { src: okImg(src) ? src : '', alt: '長圖' }), box = h('button.ri-long', { 'aria-label': '放大或縮小', onclick: (e) => { const r = im.getBoundingClientRect(), x = (e.clientX - r.left) / r.width, y = (e.clientY - r.top) / r.height; big = !big; box.classList.toggle('big', big); const n = im.getBoundingClientRect(); v.body.scrollLeft = big ? x * n.width - v.body.clientWidth / 2 : 0; v.body.scrollTop = y * im.offsetHeight - v.body.clientHeight / 2; } }, im);
  v.el.classList.add('ri-longv'); v.title('長圖'); v.right(iconBtn('download', '存圖', stage.run(() => save(src, '長圖.' + (/^data:image\/(\w+)/.exec(src)?.[1] || 'png').replace('jpeg', 'jpg'))))); v.draw(() => (okImg(src) ? box : empty({ icon: 'image', title: '這張圖打不開' })));
}); };
