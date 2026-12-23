// 長圖：挑好的訊息排成一張像樣的圖（不是畫面截圖）。聊天室的多選列會開它，別的地方有「一串誰說了什麼」也可以用。
//
//   openShot(stage, { items, people })    people＝聊天室裡的人 [{ who, mine, names }]：沒被選到的人，名字出現在別人的話裡也要換掉
//   items = [{ id, who, name, avatar, mine, bot, at, kind:'text'|'image'|'sticker'|'voice'|'note'|'card'|'gift', text, src, w, h, secs, icon, label, gift, quote:{ who, name, text } }]
//     src 可以是網址或回傳網址的函式（檔案要先抓）；note＝檔案，只寫一行；card＝卡片，兩行（label、text）
//
// 一定要成立的事：
// · 預設遮住別人：頭像變圓點、名字變甲乙丙，連內文與引用裡提到的名字一起換掉；圖片也可以遮。
// · 一段一段畫（snap.mjs），畫完就丟，最後才接起來；一張最多一千六百萬個點，放不下就先降一點解析度，再不行才分成幾張。
import { h, svg, icon, btn, segmented, input, avatar, okImg, time, css } from './kit.mjs';
import { prefs } from './net.mjs';
import { snap } from './snap.mjs';
import { save } from './media.mjs';
import { body } from '../link/rich-body.mjs';
import { mdReady } from './markdown.mjs';
import { art, wrap, giftName } from '../link/gift-art.mjs';
await Promise.all([css(import.meta.url, '../link/gifts.css'), css(import.meta.url, './shot.css')]);

const WIDTHS = [[360, '窄'], [420, '標準'], [560, '寬']], NAMES = [['others', '遮住別人'], ['all', '全部遮住'], ['none', '顯示']];
export const BGS = [['mist', '霧', ['#F6F9FD', '#E2EAF6']], ['night', '夜', ['#0A1124', '#152040']], ['paper', '紙', ['#FCFBF7', '#F2EEE4']], ['pink', '粉', ['#FEF6F8', '#F5E2EA']]];
const DOODLE = { mist: 'plane', night: 'moon', paper: 'boat', pink: 'flower' };   // 右上角的小插畫
const STEMS = '甲乙丙丁戊己庚辛壬癸'; const stem = (i) => STEMS[i % 10] + (i >= 10 ? Math.floor(i / 10) + 1 : '');
const MAXPX = 15.5e6, MAXH = 16000, PER = 8;

/** 每個人在圖上叫什麼：{ who: 名字 }，跟要換掉的 [[原名, 新名]…]（長的先換，不會只換到一半） */
export function aliases(items, mode, people = []) {
  const map = new Map(), swap = []; let n = 0;
  for (const x of items) { if (map.has(x.who)) continue; const hide = !x.bot && (mode === 'all' || (mode === 'others' && !x.mine)); map.set(x.who, hide ? (x.mine ? '我' : stem(n++)) : x.name); if (hide) for (const nm of new Set([x.name, ...(x.names || [])])) if (nm && nm.length > 1) swap.push([nm, map.get(x.who)]); }
  const cover = (x) => { if (map.has(x.who) || x.bot || !(mode === 'all' || (mode === 'others' && !x.mine))) return; const to = x.mine ? '我' : stem(n++); map.set(x.who, to); for (const nm of new Set([x.name, ...(x.names || [])])) if (nm && nm.length > 1) swap.push([nm, to]); };
  for (const x of items) if (x.quote) cover(x.quote); people.forEach(cover);
  swap.sort((a, b) => b[0].length - a[0].length);
  return { map, clean: (t) => swap.reduce((s, [a, b]) => s.replaceAll(a, b), String(t || '')) };
}
/** 高度排成幾張、每張用多大的倍率：parts＝每一段的高度 */
export function plan(parts, width, { top = 0, bottom = 0 } = {}) {
  const fit = (H) => Math.min(2, MAXPX / (width * H), MAXH / H, Math.sqrt(MAXPX / (width * H))), total = parts.reduce((a, b) => a + b, top + bottom); let k = Math.min(2, fit(total));
  if (k >= 1.25) return { k, pages: [parts.map((_, i) => i)] };
  k = 1.5; const cap = Math.min(MAXPX / (width * k * k), MAXH / k) - top - bottom, pages = [[]]; let y = 0;
  parts.forEach((p, i) => { if (y && y + p > cap) { pages.push([]); y = 0; } pages.at(-1).push(i); y += p; });
  return { k, pages };
}

const wave = () => svg('svg.sh-wave', { viewBox: '0 0 64 10', 'aria-hidden': 'true', 'data-so': '' }, svg('path', { d: 'M2 6c5-6 9 3 14-1s9 4 14 0 9 3 14-1 9 3 14 0' }), svg('path', { d: 'M61 2l1.6 1.6' }));
const dot = (name, who, mine) => { let n = 0; for (const c of String(who)) n = (n * 31 + c.codePointAt(0)) >>> 0; return h('span.sh-dot', { class: mine ? 'me' : 'c' + (n % 5) }, name.slice(0, 1)); };

export function openShot(stage, { items, people = [] }) {
  return stage.push((v) => {
    const o = { names: 'others', bg: 'mist', width: 420, foot: '餘溫', pics: true, ...prefs.peek('shot') }; let tab = 'names', busy = '', dead = false; v.on(() => { dead = true; });
    const set = (patch) => { Object.assign(o, patch); prefs.set('shot', { names: o.names, bg: o.bg, width: o.width, foot: o.foot, pics: o.pics }); v.redraw(); feet(); };
    const src = new Map(); let left = 0;   // 檔案裡的圖要先抓下來；一次三張
    const load = items.filter((x) => typeof x.src === 'function'); const pull = async () => { for (let x; (x = load.shift());) { left++; try { src.set(x.id, await x.src()); } catch { src.set(x.id, ''); } left--; if (!dead) v.redraw(); } }; const pulled = Promise.all([pull(), pull(), pull()]);
    mdReady.then(() => !dead && v.redraw(), () => {});
    v.title('長圖', { sub: items.length + ' 則' });

    const pic = (x) => { const u = typeof x.src === 'function' ? src.get(x.id) : x.src, r = Math.max(.5, Math.min(2.2, (x.w || 4) / (x.h || 3))); if (!o.pics) return h('span.sh-note', icon('eye-off', 16), '圖片'); if (u === undefined) return h('span.sh-pic', { style: { aspectRatio: r } }); if (!u || !(u.startsWith('blob:') || okImg(u))) return h('span.sh-note', icon('image', 16), '圖片'); return h('span.sh-pic', { style: { aspectRatio: r, width: (r >= 1 ? 230 : Math.round(230 * Math.max(.62, r))) + 'px' } }, h('img', { src: u, alt: '' })); };
    const said = (q, map, clean) => (map.get(q.who) || clean(q.name)) + '：' + clean(q.text);
    const what = (x, map, clean) => x.kind === 'text' ? h('div.sh-bub', x.quote && h('small', { 'data-no-hans': '' }, said(x.quote, map, clean)), body(clean(x.text)))
      : x.kind === 'image' ? pic(x) : x.kind === 'sticker' ? (x.src && okImg(x.src) ? h('span.sh-stk', h('img', { src: x.src, alt: '' })) : h('span.sh-emo', x.text))
        : x.kind === 'voice' ? h('div.sh-bub', h('span.sh-voice', icon('play', 15), h('i', Array.from({ length: 18 }, (_, i) => h('b', { style: { height: 4 + (Math.imul(Number(x.id) || x.secs, 2654435761) >>> i & 15) * .95 + 'px' } }))), h('span', x.secs + '″')), x.text && h('p', { 'data-no-hans': '' }, clean(x.text)))
          : x.kind === 'gift' ? h('span.sh-gift', x.gift ? art(x.gift) : wrap(), h('b', x.gift ? giftName(x.gift) : '一份小禮物'))
            : x.kind === 'card' ? h('span.sh-card', h('i', icon(x.icon || 'layers', 19)), h('span', h('small', x.label), (!x.person || o.names === 'none') && x.text && h('b', { 'data-no-hans': '' }, clean(x.text))))
              : h('span.sh-note', icon(x.icon || 'file', 16), h('span', { 'data-no-hans': '' }, clean(x.text)));

    /** 一段一段的節點：頭、每八則一段、尾 */
    const parts = () => {
      const { map, clean } = aliases(items, o.names, people), out = [], many = new Set(items.map((x) => x.who)).size > 2 || items.every((x) => !x.mine), face = o.names === 'none', first = items[0], last = items.at(-1), sameDay = time.dayKey(first.at) === time.dayKey(last.at); let prev = null, box = [];
      out.push(h('header.sh-part.sh-head', { key: 'head' }, h('h2', time.fullDate(first.at)), h('p', sameDay ? time.weekday(first.at) + '・' + time.clock(first.at) + (time.clock(last.at) !== time.clock(first.at) ? '–' + time.clock(last.at) : '') : '到 ' + time.fullDate(last.at)), wave(), h('i.sh-doodle', art(DOODLE[o.bg] || 'plane'))));
      items.forEach((x, i) => {
        const newDay = prev && time.dayKey(prev.at) !== time.dayKey(x.at), gap = !prev || newDay || x.at - prev.at > 18e5, same = !gap && prev?.who === x.who && prev?.kind === x.kind || (!gap && prev?.who === x.who), nm = map.get(x.who), hid = o.names === 'all' || (o.names === 'others' && !x.mine);
        box.push(h('article.sh-row', { key: x.id, class: [x.mine && 'me', same && 'same'] }, gap && prev && h('time', newDay ? time.date(x.at) + ' ' + time.clock(x.at) : time.clock(x.at)),
          h('div', !x.mine && h('span.sh-face', !same && (x.bot || (face && !hid) ? avatar({ id: x.who, nickname: x.name, avatar: x.avatar }, 34, { plain: true }) : dot(nm, x.who, false))), h('div.sh-col', !same && !x.mine && many && !hid && h('b.sh-name', { 'data-no-hans': '' }, nm), what(x, map, clean)))));
        prev = x; if (box.length === PER || i === items.length - 1) { out.push(h('div.sh-part', { key: 'p' + out.length }, box)); box = []; }
      });
      out.push(h('footer.sh-part.sh-foot', { key: 'foot' }, o.foot && h('span', { 'data-no-hans': '' }, o.foot)));
      return out;
    };
    v.el.classList.add('sh-view');
    v.draw(() => h('div.sh-hold', { key: 'hold' }, h('div.sh-page', { key: 'page', class: 'bg-' + o.bg, style: { width: o.width + 'px' } }, parts())));
    const fit = () => { const hold = v.el.querySelector('.sh-hold'), page = hold?.firstElementChild; if (!page) return; const k = Math.min(1, (v.body.clientWidth - 40) / o.width); page.style.transform = 'scale(' + k + ')'; hold.style.width = o.width * k + 'px'; hold.style.height = page.offsetHeight * k + 'px'; };
    const ro = new ResizeObserver(fit); ro.observe(v.body); setTimeout(() => { const p = v.el.querySelector('.sh-page'); if (p) ro.observe(p); fit(); }, 0); v.on(() => ro.disconnect());

    // ---------- 畫 ----------
    async function make() {
      await pulled; await document.fonts?.ready; await Promise.all([...v.el.querySelectorAll('.sh-page img')].map((im) => (im.complete ? 0 : new Promise((r) => { im.onload = im.onerror = r; setTimeout(r, 8000); }))));
      const page = v.el.querySelector('.sh-page'), all = [...page.children], head = all[0], tail = all.at(-1), mid = all.slice(1, -1), H = (n) => n.offsetHeight, W = o.width, box = { top: H(head), bottom: H(tail) }, { k, pages } = plan(mid.map(H), W, box), blobs = []; let done = 0;
      for (const [pi, list] of pages.entries()) {
        const nodes = [head, ...list.map((i) => mid[i]), tail], h1 = nodes.reduce((a, n) => a + H(n), 0), c = document.createElement('canvas'); c.width = Math.round(W * k); c.height = Math.round(h1 * k); const g = c.getContext('2d'); if (!g) throw new Error('這台裝置的記憶體不夠，少選幾則再試。');
        const [a, b] = BGS.find((x) => x[0] === o.bg)[2], bg = g.createLinearGradient(0, 0, 0, c.height); bg.addColorStop(0, a); bg.addColorStop(1, b); g.fillStyle = bg; g.fillRect(0, 0, c.width, c.height); let y = 0;
        for (const n of nodes) {
          if (dead) return null; const s = await snap(n, { scale: k, canvas: true }); g.drawImage(s, 0, Math.round(y * k)); s.width = s.height = 0; y += H(n); done++;   // 這一段的畫布馬上還回去
          busy = '製作中 ' + Math.min(99, Math.round(done / (mid.length + 2 * pages.length) * 100)) + '%'; feet(); await new Promise((r) => setTimeout(r, 0));
        }
        frame(g, c.width, c.height, k); void pi;
        blobs.push(await new Promise((ok, no) => c.toBlob((x) => (x ? ok(x) : no(new Error('這張圖太大了，少選幾則再試。'))), 'image/png'))); c.width = c.height = 0;
      }
      return blobs;
    }
    const go = async () => {
      if (busy) return; busy = '製作中'; feet(); let blobs = null; try { blobs = await make(); } finally { busy = ''; if (!dead) feet(); } if (!blobs || dead) return;
      const urls = blobs.map((b) => URL.createObjectURL(b)), nm = '聊天長圖 ' + time.dayKey(items[0].at), n = blobs.length;
      stage.sheet({ title: n > 1 ? '共 ' + n + ' 張' : '長圖完成', full: true, onClose: () => urls.forEach((u) => URL.revokeObjectURL(u)), body: h('div.sh-out', urls.map((u, i) => h('img', { src: u, alt: '長圖' + (n > 1 ? '第 ' + (i + 1) + ' 張' : '') }))),
        foot: btn(navigator.canShare && matchMedia('(pointer:coarse)').matches ? '儲存或分享' : '下載圖片', stage.run(async () => { for (const [i, b] of blobs.entries()) await save(b, nm + (n > 1 ? ' ' + (i + 1) : '') + '.png', 'image/png'); }), { kind: 'main', block: true, icon: 'download' }) });
    };

    // ---------- 下面的樣式列 ----------
    const TABS = [['names', '名字'], ['bg', '背景'], ['width', '寬度'], ['foot', '頁尾']];
    function feet() {
      const pane = tab === 'names' ? h('div.sh-pane', { key: 'names' }, segmented(NAMES, o.names, (x) => set({ names: x }), { label: '名字與頭像', key: 'n' }), items.some((x) => x.kind === 'image') && h('button.so-chip', { key: 'pics', class: !o.pics && 'on', 'aria-pressed': !o.pics, onclick: () => set({ pics: !o.pics }) }, '遮圖片'))
        : tab === 'bg' ? h('div.sh-pane.sh-bgs', { key: 'bg', role: 'radiogroup', 'aria-label': '背景' }, BGS.map(([k, n, [a, b]]) => h('button', { key: k, role: 'radio', 'aria-checked': o.bg === k, class: o.bg === k && 'on', onclick: () => set({ bg: k }) }, h('i', { style: { background: 'linear-gradient(' + a + ',' + b + ')' } }), n)))
          : tab === 'width' ? h('div.sh-pane', { key: 'width' }, segmented(WIDTHS, o.width, (x) => { set({ width: +x }); setTimeout(fit, 0); }, { label: '寬度', key: 'w' }))
            : h('div.sh-pane', { key: 'foot' }, input({ value: o.foot, max: 30, raw: true, placeholder: '頁尾小字', label: '頁尾小字', oninput: (t) => set({ foot: t.trim() }) }));
      v.foot(h('div.sh-tools', { key: 'tools' }, h('div.sh-tabs', { role: 'tablist' }, TABS.map(([k, n]) => h('button', { key: k, role: 'tab', 'aria-selected': tab === k, onclick: () => { tab = k; feet(); } }, n))), pane, btn(busy || '做成圖片', stage.run(go), { key: 'go', kind: 'main', block: true, disabled: !!busy })));
    }
    feet();
  });
}
/** 一圈很細的虹彩線 */
function frame(g, W, H, k) {
  const m = 12 * k, r = 20 * k, s = g.createLinearGradient(0, 0, W, Math.min(H, W * 3)); ['#9DB8F2', '#C9B6F0', '#F2C1D8', '#BFE0EE', '#9DB8F2'].forEach((c, i) => s.addColorStop(i / 4, c));
  g.strokeStyle = s; g.globalAlpha = .75; g.lineWidth = Math.max(1, k * .9); g.beginPath(); if (g.roundRect) g.roundRect(m, m, W - 2 * m, H - 2 * m, r); else g.rect(m, m, W - 2 * m, H - 2 * m); g.stroke(); g.globalAlpha = 1;
}
