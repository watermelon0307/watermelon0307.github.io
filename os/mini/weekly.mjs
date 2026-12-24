// 共同週報：每個禮拜出一張自己的報紙。先照這一週真的發生過的事排好一份校樣，誰都可以改；都看過了就付印，付印之後不再動。
//   week { slot '2026-W52', title 頭條, body 內文, data: { name 報名, face 報頭字體, ink 套色, no 期數, sub 副題, pic 頭條照片 { b,w,h,s,by,m },
//          'n:編號' 這週一起做的 { d 哪天, s, a 哪個小程式, i 那一筆 }, 'p:編號' 照片, 'say:人' 一人一句, 'u:名稱' 數字 { l,v,u,off }, bar 每天幾則訊息,
//          'x:編號' 下週預告 { d,s,t }, 'ad:編號' 啟事 { k,s,by }, tint 'c'＝彩色, ask { by, at } 送印了, need 誰要看過 } }，標記 agree＝可以付印
//   標記 agree 在內容改過之後由伺服器清掉（只留改的人），所以「可以付印」一定是看過最後的樣子。
//   字怎麼排在 collage/press.mjs，事情從哪裡來在 collage/facts.mjs。給別的小程式用：weeklyShot(app, x) → 畫布
import { h, icon, btn, iconBtn, row, list, section, field, input, area, chips, segmented, switchRow, pic, css, time, empty } from '../social/kit.mjs';
import { prefs } from '../social/net.mjs';
import { blobURL, save as saveFile } from '../social/media.mjs';
import { snap } from '../social/snap.mjs';
import { askConsent, runAction } from '../social/actions.mjs';
import { marks } from './store.mjs';
import { APPS } from './apps.mjs';
import { plus } from './calendar/days.mjs';
import { pdf } from './diary/pdf.mjs';
import { press, weekOf, weekFrom, spanOf, parts, sayOf, SPOTS, LETTERS, NOTICE } from './collage/press.mjs';
import { facts, cn } from './collage/facts.mjs';
import { choosePhotos, photoImg } from './collage/photos.mjs';
import { outSheet, jpegOf } from './collage/out.mjs';
import { idFor } from './collage/sources.mjs';
import { newId } from './collage/desk.mjs';
import { edits } from './merge.mjs';

css(import.meta.url, './weekly.css');
const PICS = 6, EVENTS = 21, WEEK = 7 * 864e5, cap = (s, n) => [...String(s || '').replace(/\s+/g, ' ').trim()].slice(0, n).join('');

// ---------- 這一期到哪了 ----------
const people = (app) => app.room.people.map((p) => p.id), frozen = (app) => app.room.direct && app.room.info?.peer?.friend === false;
const agreed = (app, x) => marks(x, 'agree').map((m) => m.p).filter((p) => people(app).includes(p));
const needs = (app, x) => (x.data.need || []).filter((p) => people(app).includes(p));
/** 出刊了：送印之後，該看的人都看過，而且至少兩個人 */
export const isOut = (app, x) => { if (!x?.data.ask) return false; const a = agreed(app, x); return a.length >= Math.min(2, people(app).length) && needs(app, x).every((p) => a.includes(p)); };
const waitingFor = (app, x) => needs(app, x).filter((p) => !agreed(app, x).includes(p)), outAt = (x) => Math.max(0, ...marks(x, 'agree').map((m) => m.at));
const who = (app, p) => (p === app.me ? '我' : app.room.nameOf(p)), names = (app, ps) => ps.slice(0, 3).map((p) => app.room.nameOf(p)).join('、') + (ps.length > 3 ? '等 ' + ps.length + ' 個人' : '');
const issues = (app) => app.store.list('week').sort((a, b) => (a.slot < b.slot ? 1 : a.slot > b.slot ? -1 : b.made - a.made));
const nextNo = (app, id) => Math.max(0, ...issues(app).filter((x) => x.id !== id).map((x) => x.data.no || 0)) + 1;
const issueName = (app, x) => '第 ' + (x.data.no || nextNo(app, x.id)) + ' 期';

// ---------- 排第一份校樣：只用真的留下來的東西，不用 AI ----------
/** 報名：沿用上一期的；第一期用兩個人名字的最後一個字 */
function paperName(app) {
  const old = issues(app).find((x) => x.data.name); if (old) return { name: old.data.name, face: old.data.face };
  if (!app.room.direct) return { name: cap(app.room.title, 8) + '週報' }; const c = app.room.people.map((p) => p.id).sort().map((p) => [...(app.room.person(p).nickname || '')].filter((s) => /\p{Script=Han}/u.test(s)).at(-1)); return { name: c.length === 2 && c.every(Boolean) && c[0] !== c[1] ? c.join('') + '週報' : '我們的週報' };
}
const VERB = new Set(['travel', 'watch', 'wish', 'cinema', 'capsule']);   // 這幾種的句子本來就是一個動作，其他的是名稱
const tell = (e) => { const w = time.weekday(e.at); return VERB.has(e.app) ? w + e.text : e.app === 'memory' ? w + '留下了「' + e.text + '」' : e.app === 'calendar' || e.app === 'trail' ? w + '有「' + e.text + '」' : e.text; };
const spread = (all, n) => (all.length <= n ? all : Array.from({ length: n }, (_, i) => all[Math.round(i * (all.length - 1) / (n - 1))]));
const picOf = (p) => ({ b: p.b, w: p.w || 1200, h: p.h || 900, s: cap(p.cap, 40), by: p.by || null });
function numbers(f) { const out = {}; f.nums.slice(0, 8).forEach((u, i) => { out['u:' + u.k] = u.u === 'day' ? { l: u.l, v: '星期' + time.weekShort(time.fromKey(u.v)), u: '', z: i } : { l: u.l, v: u.v, u: u.u, z: i }; }); return out; }
const eventsOf = (f) => Object.fromEntries([...f.news].sort((a, b) => b.w - a.w).slice(0, EVENTS).map((e) => ['n:' + shortId(e.id), { d: e.day, s: cap(e.text, 40), a: e.app, i: itemOf(e) }]));
const shortId = (s) => idFor(s).slice(0, 8), itemOf = (e) => (/[0-9a-f]{8}-[0-9a-f-]{27}/.exec(e.id) || [])[0] || null;
const aheadOf = (f, wk) => Object.fromEntries(f.next(wk.to, wk.to + WEEK).slice(0, 6).map((e) => ['x:' + shortId(e.id), { d: e.day, s: cap(e.text, 40), t: e.clock || null }]));
async function draft(app, wk) {
  const f = await facts(app, wk.from, Math.min(wk.to, Math.max(Date.now(), wk.from + 1))), top = [...f.news].sort((a, b) => b.w - a.w || a.at - b.at)[0], lead = top?.w > 1 ? top : null, near = lead ? [...f.photos].sort((a, b) => Math.abs(a.at - lead.at) - Math.abs(b.at - lead.at))[0] : f.photos[f.photos.length >> 1], rest = spread(f.photos.filter((p) => p !== near), 4);
  const own = lead?.app === 'memory' ? f.stores.memory?.get(itemOf(lead))?.body : '', big = f.news.filter((e) => e.w > 1), lines = (big.length ? big : f.news).slice(0, 5).map(tell), sum = [f.total && '這一週說了 ' + f.total + ' 句話', f.photos.length && '拍了 ' + f.photos.length + ' 張照片'].filter(Boolean).join('，');
  const second = big.filter((e) => e !== lead).sort((a, b) => b.w - a.w)[0], body = [own && '〔本報訊〕' + own.trim(), !own && lines.length && '〔本報訊〕' + lines.join('；') + '。', own && lines.length > 1 && lines.filter((s) => !s.includes(lead.text)).join('；') + '。', sum && sum + '。'].filter((s) => s && s !== '。').join('\n');
  const data = { ...paperName(app), ink: Math.floor(Date.parse(wk.days[0]) / WEEK) % 5, sub: second ? cap(second.text, 24) : f.news.length > 2 ? '一週大事共 ' + f.news.length + ' 件' : null, ...eventsOf(f), ...numbers(f), ...aheadOf(f, wk) };
  if (near) data.pic = picOf(near); rest.forEach((p, i) => { data['p:' + newId()] = { ...picOf(p), z: i }; }); const bar = wk.days.map((k) => f.days[k] || 0); if (bar.some(Boolean)) data.bar = bar;
  return { slot: wk.slot, title: lead ? cap(lead.text, 24) : f.total ? '平靜的一週' : '', body: body.slice(0, 2000), data };
}
/** 開一期：編號由聊天室和那一週算出來，兩個人同時按也只會有一份 */
async function start(app, wk) {
  const have = issues(app).find((x) => x.slot === wk.slot); if (have) return have.id; const patch = await draft(app, wk);
  for (let n = 0; ; n++) { const id = idFor(app.room.id, 'week', wk.slot, n); try { await app.store.add('week', patch, id); return id; } catch (e) { if (e.code !== 'LINK_GONE' || n > 20) throw e; } }
}

// ---------- 架上 ----------
/** 折起來的一份：看得到上半版 */
function folded(app, x, w, tall = 1.14) { const base = 366, k = w / base; return h('span.wk-pile', { style: { width: w + 'px' } }, h('span.wk-fold', { style: { width: w + 'px', height: Math.round(w * tall) + 'px' } }, sheetOf(app, x, { w: base, k: Math.max(.5, k), front: true, zoom: k }))); }
function sheetOf(app, x, o) { const n = press(app, x, o); if (o.zoom) { n.style.transform = 'scale(' + o.zoom + ')'; n.setAttribute('aria-hidden', 'true'); } return n; }
/** 還沒開始的那一份：報頭印好了，其他是空的 */
const blank = (app, wk) => ({ id: 'blank' + wk.slot, slot: wk.slot, title: '', body: '', data: { ...paperName(app), no: nextNo(app), ink: Math.floor(Date.parse(wk.days[0]) / WEEK) % 5 }, marks: [] });

function rack(app) {
  const s = app.store, ro = frozen(app); let shown = 12, busy = false;
  return app.page((v) => {
    v.el.classList.add('wk-rack'); const begin = async (wk) => { if (busy) return; busy = true; v.redraw(); try { const id = await start(app, wk); if (v.alive) issue(app, id); } catch (e) { app.stage.fail(e); } finally { busy = false; v.redraw(); } };
    v.right(app.more(() => [!ro && { icon: 'history', label: '補一期以前的', run: () => back(app, begin) }].filter(Boolean)));
    v.draw(() => {
      const all = issues(app), now = weekOf(s.now()), last = weekOf(now.from - 1), done = (slot) => { const x = all.find((y) => y.slot === slot); return x && isOut(app, x); }, early = (new Date(s.now()).getDay() + 6) % 7 < 3 && !done(last.slot) && (all.length || (Date.parse(app.room.info?.created_at) || 0) < last.to), wk = early ? last : now;
      const x = all.find((y) => y.slot === wk.slot), W = v.body.clientWidth || app.stage.root.offsetWidth, wide = W >= 560, fw = wide ? 330 : Math.min(300, W - 72), rest = all.filter((y) => y !== x), side = wide ? 32 : 20, n = W >= 900 ? 4 : wide ? 3 : 2, gap = wide ? 28 : 20, w = Math.floor((W - side * 2 - gap * (n - 1)) / n);
      v.title('共同週報', { sub: app.room.title });
      if (ro && !all.length) return empty({ icon: 'newspaper', title: '還沒有出過週報', text: '你們現在不是好友，不能再排新的一期。' });
      const first = !all.length, open = () => issue(app, x.id), hero = h('div.wk-now', { key: 'now' + wk.slot }, x ? h('button', { key: 'b', onclick: open, 'aria-label': '打開' + issueName(app, x) }, folded(app, x, fw)) : h('div', { key: 'b' }, folded(app, blank(app, wk), fw)),
        h('div.wk-tell', { key: 't' }, h('h2', first ? '每個禮拜，出一份自己的報紙' : x ? issueName(app, x) : '第 ' + nextNo(app) + ' 期還沒開始'), h('p', first ? '一起做的事、照片和數字會先排好。改到都滿意，再一起付印。' : spanOf(wk) + (x ? '\n' + stateLine(app, x) : '')),
          x ? btn(isOut(app, x) ? '打開來看' : agreed(app, x).includes(app.me) || !x.data.ask ? '繼續排' : '看校樣', open, { kind: isOut(app, x) ? 'soft' : 'main', key: 'go' }) : !ro && btn(busy ? '正在找這一週的事…' : first ? '排第一期' : '排這一期', () => begin(wk), { kind: 'main', key: 'go', disabled: busy })));
      return [hero, rest.length > 0 && h('section.wk-old', { key: 'old', style: { '--side': side + 'px' } }, h('h2', '以前的'), h('div.wk-shelf', { style: { gridTemplateColumns: `repeat(${n}, minmax(0, 1fr))`, gap: '28px ' + gap + 'px' } }, rest.slice(0, shown).map((y) => h('button.wk-issue', { key: y.id, onclick: () => issue(app, y.id) }, folded(app, y, w, 1.2), h('b', isOut(app, y) || y.data.no ? issueName(app, y) : '還在排'), h('small', spanOf(weekFrom(y.slot)))))), rest.length > shown && h('div', { style: { marginTop: '20px', textAlign: 'center' } }, btn('再看一些', () => { shown += 12; v.redraw(); }, { kind: 'text' })))];
    });
  });
}
const stateLine = (app, x) => { if (isOut(app, x)) return time.date(outAt(x)) + '出刊'; if (!x.data.ask) return '還在排，' + who(app, x.editor || x.author) + ' ' + time.ago(x.changed) + '改過'; const w = waitingFor(app, x); return w.includes(app.me) ? '等你看過，就可以付印' : w.length ? '等' + names(app, w) + '看過' : '再一個人看過，就可以付印'; };
/** 補以前的：最近十二週裡沒有的 */
async function back(app, begin) {
  const have = new Set(issues(app).map((x) => x.slot)), list2 = []; let t = weekOf(app.store.now()).from; for (let i = 0; i < 26 && list2.length < 12; i++) { const wk = weekOf(t); if (!have.has(wk.slot)) list2.push(wk); t = wk.from - 864e5; }
  const got = await app.stage.choose({ title: '補哪一週', items: list2.map((wk, i) => ({ value: wk.slot, title: spanOf(wk), sub: i === 0 && wk.slot === weekOf(app.store.now()).slot ? '這一週' : '' })) }); if (got) begin(weekFrom(got));
}

// ---------- 一期 ----------
function issue(app, id, { instant } = {}) {
  const s = app.store, stage = app.stage, get = () => s.get(id), ro = frozen(app); let was = null;
  const change = async (patch, o) => { const x = get(); if (!x) { app.toast('這一期已經拿掉了'); return false; } if (isOut(app, x)) { app.toast('這一期剛剛出刊了，要改的話先重新打開'); return false; } await s.save(id, patch, o); return true; };
  const undoable = async (say, data) => { const x = get(), old = {}; for (const k in data) old[k] = x.data[k] ?? null; if (await change({ data })) app.toast(say, { action: { label: '復原', run: () => change({ data: old }).catch(stage.fail) } }); };
  const ctx = { app, id, get, change, undoable };
  return app.push((v) => {
    v.on(s.on(() => v.redraw?.())); v.el.classList.add('wk-view');
    let W = 0; const ob = new ResizeObserver(() => { const w = v.el.clientWidth; if (w && w !== W) { W = w; v.redraw?.(); } }); ob.observe(v.el); v.on(() => ob.disconnect());
    const ask = stage.run(async () => { if (await toPrint(ctx)) v.redraw(); }), sign = stage.run(async () => { await s.mark(id, 'agree'); const x = get(); if (isOut(app, x)) { v.body.scrollTo?.({ top: 0 }); app.toast(issueName(app, x) + '出刊了', { action: { label: '傳出去', run: () => shareOut(app, x) } }); } else app.toast('你看過了'); });
    v.draw(() => {
      const x = get(); if (!x) { v.title('共同週報'); v.right(null); v.foot(null); return empty({ icon: 'newspaper', title: '這一期已經拿掉了', text: '可能是剛剛被刪掉的。', action: { label: '回到架上', onclick: () => v.close(), kind: 'soft' } }); }
      const wk = weekFrom(x.slot), out = isOut(app, x), edit = !out && !ro, w = Math.min(720, (W || v.el.clientWidth || 390) - (edit ? 24 : 16)), left = waitingFor(app, x), mine = agreed(app, x).includes(app.me), more = [];
      v.title(issueName(app, x), { sub: spanOf(wk) }); if (was === false && out) v.el.classList.add('fresh'); was = out;
      if (edit) more.push({ icon: 'refresh', label: '補上新的事', sub: '再找一次這一週的紀錄', run: stage.run(() => refresh(ctx)) }, { icon: 'sparkles', label: '請 AI 寫頭條', run: stage.run(() => byAI(ctx)) });
      if (out && !ro) more.push({ icon: 'undo', label: '重新打開這一期', sub: '改好之後，要再一起看過', run: stage.run(async () => { await s.save(id, { data: { ask: null, need: null } }); app.toast('可以改了'); }) });
      if (!ro && (app.lead || x.author === app.me)) more.push({ icon: 'trash', label: '刪掉這一期', bad: true, run: stage.run(async () => { if (!(await stage.confirm({ title: '刪掉' + issueName(app, x) + '？', text: '大家那邊也會一起不見。', ok: '刪掉', danger: true }))) return; await s.drop(id); v.close(); app.toast('刪掉了', { action: { label: '復原', run: () => s.restore(id).catch(stage.fail) } }); }) });
      v.right(iconBtn('send', '傳出去', () => shareOut(app, x), { key: 'out' }), app.more(more));
      const paper = press(app, x, { w, proof: edit, on: edit ? (k, i) => EDIT[k]?.(ctx, i) : (k, i) => SEE[k]?.(ctx, i) });
      const page = h('div.wk-desk', { key: 'desk', class: edit && 'proof' }, edit && ['v t l', 'v t r', 'v b l', 'v b r', 'h t l', 'h t r', 'h b l', 'h b r'].map((c) => h('i.' + c.replace(/ /g, '.'), { key: c })), edit && target('t'), edit && target('b'), edit && h('span.wk-inks', { key: 'inks', 'aria-hidden': 'true' }, h('i', { style: { background: '#26221e' } }), h('i', { style: { background: SPOTS[x.data.ink ?? 0]?.[0] } })), paper);   // lint-ok 內容美術
      if (edit) v.foot(x.data.ask ? h('p.wk-seen', { key: 'who' }, mine ? [icon('hourglass'), h('span', left.length ? '等' + names(app, left) + '看過' : '再一個人看過就出刊')] : [icon('circle-check'), h('span', names(app, agreed(app, x)) + '看過了')]) : null, x.data.ask ? (mine ? btn('發一張卡片去提醒', stage.run(() => app.share(x, issueName(app, x) + '等你看過')), { kind: 'soft', block: true, key: 'nag' }) : btn('可以付印', sign, { kind: 'main', block: true, key: 'sign' })) : btn('付印', ask, { kind: 'main', block: true, key: 'ask' })); else v.foot(null);
      return [edit ? h('p.wk-say2', { key: 'say' }, x.data.ask && !mine ? '先看過一遍。要改也可以，改了大家會再看一次。' : '這是校樣，點哪一塊就改哪一塊。') : ro && !out ? h('p.wk-say2', { key: 'say' }, '你們現在不是好友，這一期停在這裡。') : null, page,
        edit && h('div.wk-tools', { key: 'tools' }, !x.data.pic && tool('照片', 'image-plus', () => EDIT.pic(ctx)), tool('內頁照片', 'images', () => EDIT.photos(ctx)), !parts(x, 'n:').length && tool('這週的事', 'calendar', () => EDIT.news(ctx)), !parts(x, 'x:').length && tool('下週預告', 'calendar-plus', () => EDIT.next(ctx)), !parts(x, 'u:').some((u) => !u.off) && tool('數字', 'chart', () => EDIT.nums(ctx)), tool('登一則啟事', 'megaphone', () => EDIT.ads(ctx))),
        out && h('p.wk-signed', { key: 'signed' }, names(app, agreed(app, x)) + '看過，' + time.fullDate(outAt(x)) + ' 出刊')];
    });
  }, null, { instant });
}
const tool = (label, glyph, fn) => btn(label, fn, { kind: 'soft', small: true, icon: glyph, key: label });
/** 套準標記 */
const target = (c) => h('span.wk-reg.' + c, { key: 'reg' + c, 'aria-hidden': 'true' }, svgTarget());
function svgTarget() { const ns = 'http://www.w3.org/2000/svg', s = document.createElementNS(ns, 'svg'), p = document.createElementNS(ns, 'path'); s.setAttribute('viewBox', '0 0 12 12'); s.setAttribute('width', '12'); s.setAttribute('height', '12'); p.setAttribute('d', 'M6 0v12M0 6h12M6 2.500a3.500 3.500 0 1 1 0 7 3.500 3.500 0 0 1 0-7z'); p.setAttribute('fill', 'none'); p.setAttribute('stroke', 'currentColor'); s.append(p); return s; }

// ---------- 傳出去 ----------
/** 一整張：1800 點寬，照片用同樣細的網點重印 */
export async function weeklyShot(app, x, w = 720, scale = 2.5) {
  const wait = [], node = press(app, x, { w, k: scale / Math.min(3, window.devicePixelRatio || 1), wait }), box = h('div.wk-probe', { 'aria-hidden': 'true' }, node); node.classList.add('shot'); app.stage.root.append(box);
  try { await Promise.all(wait); await new Promise((r) => setTimeout(r, 30)); return await snap(node, { scale, canvas: true }); } finally { box.remove(); }
}
const bytesOf = (data) => Uint8Array.from(atob(data.split(',')[1]), (c) => c.charCodeAt(0));
function shareOut(app, x) {
  const name = (x.data.name || '共同週報') + ' ' + issueName(app, x);
  return outSheet(app, { title: '傳出去', name, item: x, card: isOut(app, x) ? '點了可以打開這一期' : '點了可以一起改', make: () => weeklyShot(app, app.store.get(x.id) || x), more: [{ key: 'pdf', icon: 'printer', title: '存成 PDF', sub: 'A4 大小，可以印出來', run: async (c) => { const p = jpegOf(c, { side: 2900, bytes: 4e6 }); await saveFile(pdf([{ jpeg: bytesOf(p.data), w: p.w, h: p.h }], { title: name, size: [595.28, 841.89] }), name + '.pdf', 'application/pdf'); } }] });
}

// ---------- 付印 ----------
/** 誰要看過：兩個人就是兩個人；群組是這一期寫過東西的人 */
function readers(app, x) { if (app.room.direct || people(app).length < 3) return people(app); const all = new Set([app.me, x.author, x.editor, ...Object.keys(x.data).filter((k) => k.startsWith('say:')).map((k) => k.slice(4)), ...parts(x, 'ad:').map((a) => a.by)]); return people(app).filter((p) => all.has(p)); }
async function toPrint({ app, id, get, change }) {
  const x = get(); if (!x) return false; if (!x.title.trim()) { app.toast('先寫一個頭條標題'); EDIT.lead({ app, id, get, change }); return false; }
  const need = readers(app, x), rest = need.filter((p) => p !== app.me), quiet = need.filter((p) => !sayOf(x, p)); let card = true;
  const l = app.stage.sheet({ title: '付印' + issueName(app, x), body: () => [
    h('p.so-lead', rest.length ? names(app, rest) + '看過之後就出刊。出刊之後不再改。' : people(app).length > 1 ? '再一個人看過就出刊。出刊之後不再改。' : '出刊之後不再改。'), quiet.length ? h('p.so-note', { style: { margin: '8px 0 0' } }, (quiet.includes(app.me) ? '你' : names(app, quiet)) + '還沒有寫「一人一句」。') : null,
    h('div', { style: { marginTop: '16px' } }, list(switchRow({ title: '發一張卡片到聊天', sub: '點了就能打開校樣', on: card, onchange: (v) => { card = v; } })))
  ], foot: btn('付印', app.stage.run(async () => { if (!(await change({ data: { ask: { by: app.me, at: Date.now() }, need, no: x.data.no || nextNo(app, id) } }))) return; l.close('ok'); if (card) await app.share(get(), issueName(app, get()) + '的校樣，等你看過'); }), { kind: 'main', block: true }) });
  return (await l.done) === 'ok';
}
/** 再找一次：新的事補進來，數字重算；拿掉過的不會又跑回來，自己改過的字不動 */
async function refresh({ app, get, undoable }) {
  const x = get(), wk = weekFrom(x.slot), f = await facts(app, wk.from, Math.min(wk.to, Math.max(Date.now(), wk.from + 1))), data = {}, now = { ...eventsOf(f), ...aheadOf(f, wk) }; let n = 0;
  for (const k in now) if (!(k in x.data)) { data[k] = now[k]; n++; } const nums = numbers(f); for (const k in nums) { const old = x.data[k]; if (!old || (old.v !== nums[k].v && !old.own)) data[k] = { ...nums[k], off: old?.off || undefined }; } const bar = wk.days.map((k) => f.days[k] || 0); if (bar.some(Boolean) && JSON.stringify(bar) !== JSON.stringify(x.data.bar)) data.bar = bar;
  const have = new Set([x.data.pic?.b, ...parts(x, 'p:').map((p) => p.b)]), room = PICS - parts(x, 'p:').length, more = have.size < 3 ? spread(f.photos.filter((p) => !have.has(p.b)), Math.min(room, 3)) : []; more.forEach((p, i) => { data['p:' + newId()] = { ...picOf(p), z: Date.now() % 1e7 + i }; });
  if (!Object.keys(data).length) return app.toast('沒有新的'); await undoable(n ? '補上了 ' + n + ' 件事' : '數字更新了', data);
}
async function byAI({ app, id, get, change }) {
  const x = get(), wk = weekFrom(x.slot), room = app.host.at; if (!(await askConsent(app.stage, { room, feature: 'digest' }))) return;
  const r = await runAction(app.stage, 'weekly', { scope: room, title: '寫這一週的頭條', about: spanOf(wk), payload: { room, from: new Date(wk.from).toISOString(), to: new Date(Math.min(wk.to, Date.now())).toISOString() } }); if (!r) return;
  const d = r.data || {}, old = get(), patch = { title: cap(d.title || old.title, 24), body: String(d.text || r.text || '').slice(0, 2000) }; if (d.highlights?.[0]) patch.data = { sub: cap(d.highlights[0], 24) };
  if (await change(patch, { force: true })) app.toast('頭條寫好了', { action: { label: '換回原本的', run: () => change({ title: old.title, body: old.body, data: { sub: old.data.sub ?? null } }, { force: true }).catch(app.stage.fail) } }); void id;
}

// ---------- 改一塊一塊的東西 ----------
/** 長一點的字：打到一半離開，下次打開還在 */
const keep = (key) => ({ get: () => prefs.peek('draft:week:' + key), set: (v) => prefs.set('draft:week:' + key, v, 1500), drop: () => { if (prefs.peek('draft:week:' + key) != null) prefs.set('draft:week:' + key, null); } });
const sheet = (app, o) => { const l = app.stage.sheet(o); l.el?.classList.add('wk-sheet'); return l; };

const EDIT = {
  mast({ app, get, change }) {
    const x = get(); let name = x.data.name || '', face = x.data.face || 'kai', ink = x.data.ink ?? 0;
    const l = sheet(app, { title: '報頭', body: () => [field('報名', input({ value: name, max: 12, label: '報名', oninput: (v) => { name = v; } }), { hint: '下一期會沿用' }), field('字', segmented(LETTERS, face, (v) => { face = v; l.redraw(); }, { label: '報名的字體' })),
      field('套色', h('div.wk-spots', { role: 'group', 'aria-label': '套色' }, SPOTS.map(([c, n], i) => h('button', { key: i, style: { background: c }, 'aria-label': n, 'aria-pressed': i === ink, onclick: () => { ink = i; l.redraw(); } }))))],
    foot: btn('換上去', app.stage.run(async () => { if (!name.trim()) return app.toast('報名不能空著'); if (await change({ data: { name: name.trim(), face, ink } })) l.close(); }), { kind: 'main', block: true }) });
  },
  lead(c) {
    const { app, id, get, change } = c, x = get(), d = keep(id), saved = d.get(); let title = saved?.title ?? x.title, sub = saved?.sub ?? x.data.sub ?? '', body = saved?.body ?? x.body, other = null; const note = () => d.set({ title, sub, body });
    const l = sheet(app, { title: '頭條', full: true, body: () => [
      other && h('div', { key: 'other', style: { marginBottom: '20px' } }, h('p.so-note', who(app, other.editor) + '剛剛也改了這一篇。再存一次，會換成你的。'), h('p.wk-other', { 'data-no-hans': '' }, other.title + '\n' + other.body)),
      field('標題', input({ key: 't', value: title, max: 24, raw: true, label: '標題', placeholder: '這一週最想記得的事', oninput: (v) => { title = v; note(); } })), field('副題', input({ key: 's', value: sub, max: 24, raw: true, label: '副題', placeholder: '不寫也可以', oninput: (v) => { sub = v; note(); } })),
      field('內文', area({ key: 'b', value: body, max: 2000, rows: 9, tall: 420, raw: true, label: '內文', placeholder: '發生了什麼、當時在想什麼', oninput: (v) => { body = v; note(); } })), !get()?.data.pic && btn('放一張照片', () => { l.close(); EDIT.pic(c); }, { kind: 'soft', icon: 'image-plus', block: true })
    ], foot: btn('排上去', app.stage.run(async () => {
      try { if (await change(edits(x, { title: title.trim(), body: body.trim(), data: { sub: sub.trim() || null } }), { force: !!other, from: x })) { d.drop(); l.close(); } } catch (e) { if (e.code !== 'CONFLICT') throw e; other = e.item || get(); l.redraw(); }
    }), { kind: 'main', block: true }) });
    if (saved && (saved.title !== x.title || saved.body !== x.body)) app.toast('上次寫到一半的還在', { action: { label: '不要了', run: () => { d.drop(); l.close(); EDIT.lead(c); } } });
  },
  async pic(c) {
    const { app, get, change } = c, p = get()?.data.pic; if (!p) { const [n] = await choosePhotos(app, { max: 1, title: '頭條的照片', ok: '放上去' }); if (n) await change({ data: { pic: picOf(n) } }).catch(app.stage.fail); return; }
    onePhoto(c, 'pic', p);
  },
  photos(c, one) {
    const { app, get, change, undoable } = c, all = () => parts(get(), 'p:'), hit = one && all().find((p) => p.id === one); if (hit) return onePhoto(c, 'p:' + one, hit);
    const add = app.stage.run(async () => { const n = PICS - all().length, got = await choosePhotos(app, { max: n, title: '內頁的照片' }); if (!got.length) return; const data = {}; got.forEach((p, i) => { data['p:' + newId()] = { ...picOf(p), z: Date.now() % 1e9 + i }; }); if (await change({ data })) l.redraw(); });
    if (!all().length) return add(); const l = sheet(app, { title: '內頁的照片', body: () => [h('div.wk-pick', all().map((p) => h('button', { key: p.id, onclick: () => onePhoto(c, 'p:' + p.id, p, () => l.redraw()), 'aria-label': '改這張照片：' + (p.s || '沒有圖說') }, pic(() => blobURL(p.b), { key: p.b }), h('span', p.s || '沒有圖說')))),
      h('div', { style: { marginTop: '20px' } }, field('印成', segmented([['', '黑白'], ['c', '彩色']], get()?.data.tint || '', app.stage.run(async (v) => { await change({ data: { tint: v || null } }); l.redraw(); }), { label: '印成黑白或彩色' })))], foot: all().length < PICS ? btn('加照片', add, { kind: 'main', block: true, icon: 'image-plus' }) : null }); void undoable;
  },
  news: (c) => things(c, { pre: 'n:', title: '這週一起做的', add: '加一件事', most: EVENTS }), next: (c) => things(c, { pre: 'x:', title: '下週預告', add: '加一件', most: 10, clock: true }),
  say(c) {
    const { app, id, get, change } = c, me = app.me, d = keep('say:' + id); let t = d.get() ?? sayOf(get(), me); const had = sayOf(get(), me);
    const l = sheet(app, { title: '我的一句', body: () => field('', area({ value: t, max: 60, rows: 3, raw: true, label: '我的一句', placeholder: '這一週想說的，一句就好', oninput: (v) => { t = v; d.set(v); } }), { count: true }), foot: [had && btn('不寫了', app.stage.run(async () => { if (await change({ data: { ['say:' + me]: null } })) { d.drop(); l.close(); } }), { kind: 'ghost' }), btn('登上去', app.stage.run(async () => { const v = t.replace(/\s+/g, ' ').trim(); if (!v) return app.toast('先寫一句'); if (await change({ data: { ['say:' + me]: v } })) { d.drop(); l.close(); } }), { kind: 'main', block: true })].filter(Boolean) });
  },
  nums({ app, get, change }) {
    const all = () => parts(get(), 'u:').sort((a, b) => (a.z || 0) - (b.z || 0));
    const own = app.stage.run(async () => { let lab = '', v = '', u = ''; const m = sheet(app, { title: '自己加一個數字', body: () => [field('數什麼', input({ value: lab, max: 10, label: '數什麼', placeholder: '喝掉的珍奶', oninput: (x) => { lab = x; } })), field('多少', input({ value: v, max: 8, label: '多少', placeholder: '6', oninput: (x) => { v = x; } })), field('單位', input({ value: u, max: 3, label: '單位', placeholder: '杯', oninput: (x) => { u = x; } }))], foot: btn('加上去', app.stage.run(async () => { if (!lab.trim() || !v.trim()) return app.toast('名稱和數字都要寫'); if (await change({ data: { ['u:' + newId()]: { l: lab.trim(), v: v.trim(), u: u.trim(), z: 90 + all().length, own: 1 } } })) { m.close(); l.redraw(); } }), { kind: 'main', block: true }) }); });
    const l = sheet(app, { title: '本週數字', body: () => [all().length ? list(all().map((x) => switchRow({ key: x.id, title: x.l, sub: x.v + (x.u ? ' ' + x.u : ''), on: !x.off, onchange: (on) => { const { id: k, ...rest } = x; change({ data: { ['u:' + k]: on ? without(rest, 'off') : { ...rest, off: 1 } } }).then(() => l.redraw()).catch(app.stage.fail); } }))) : h('p.so-lead', '這一週還沒有可以數的東西。')], foot: btn('自己加一個', own, { kind: 'soft', block: true, icon: 'plus' }) });
  },
  ads(c) {
    const { app, get, undoable } = c, all = () => parts(get(), 'ad:'); if (!all().length) return notice(c);
    const l = sheet(app, { title: '啟事', body: () => list(all().map((a) => row({ key: a.id, title: NOTICE[a.k] || '啟事', sub: a.s, wrap: true, onclick: () => (a.by === app.me || app.lead ? notice(c, a, () => l.redraw()) : app.toast('這一則是' + app.room.nameOf(a.by) + '登的')) }))), foot: all().length < 4 ? btn('再登一則', () => notice(c, null, () => l.redraw()), { kind: 'main', block: true, icon: 'plus' }) : null }); void undoable;
  }
};
const without = (o, k) => { const { [k]: _, ...rest } = o; void _; return rest; };
/** 一則啟事 */
function notice({ app, change, undoable }, a = null, then) {
  let k = a?.k || 'thanks', t = a?.s || ''; const key = 'ad:' + (a?.id || newId());
  const l = sheet(app, { title: a ? '改啟事' : '登一則啟事', body: () => [chips(Object.entries(NOTICE), k, (v) => { k = v; l.redraw(); }, { label: '哪一種' }), h('div', { style: { marginTop: '16px' } }, field('', area({ value: t, max: 70, rows: 3, raw: true, label: '內容', placeholder: HINT[k], oninput: (v) => { t = v; } }), { count: true }))],
    foot: [a && btn('撤掉', app.stage.run(async () => { await undoable('撤掉了', { [key]: null }); l.close(); then?.(); }), { kind: 'ghost' }), btn(a ? '改好了' : '登上去', app.stage.run(async () => { const s = t.replace(/\s+/g, ' ').trim(); if (!s) return app.toast('先寫內容'); if (await change({ data: { [key]: { k, s, by: a?.by || app.me, z: a?.z || Date.now() % 1e9 } } })) { l.close(); then?.(); } }), { kind: 'main', block: true })].filter(Boolean) });
}
const HINT = { thanks: '感謝小棠星期三冒雨送來的熱湯。', sorry: '本人上週六遲到四十分鐘，特此致歉。', cheer: '恭賀阿凱考到駕照。', lost: '週二遺失黑色雨傘一把，拾獲者請我喝咖啡。', want: '徵求週末一起去看海的人，附早餐。', say: '冰箱裡的布丁不是我吃的。' };
/** 一張照片：圖說、黑白彩色、當頭條、拿掉 */
function onePhoto({ app, get, change, undoable }, key, p, then) {
  let s = p.s || '', m = p.m || ''; const lead = key === 'pic', put = { b: p.b, w: p.w, h: p.h, by: p.by, z: p.z, f: p.f };
  const l = sheet(app, { title: lead ? '頭條的照片' : '照片', body: () => [pic(() => blobURL(p.b), { key: p.b, class: 'wk-big', ratio: Math.max(1.1, p.w / p.h) }), h('div', { style: { marginTop: '20px' } }, field('圖說', input({ value: s, max: 40, raw: true, label: '圖說', placeholder: '在哪裡、誰拍的時候在笑', oninput: (v) => { s = v; } })), field('印成', segmented([['', get()?.data.tint === 'c' ? '照整份' : '黑白'], ['c', '彩色']], m, (v) => { m = v; l.redraw(); }, { label: '印成黑白或彩色' }))),
    h('div.so-btns', { style: { flexWrap: 'wrap' } }, btn('換一張', app.stage.run(async () => { const [n] = await choosePhotos(app, { max: 1, title: '換一張' }); if (n && await change({ data: { [key]: { ...picOf(n), z: p.z, m: m || undefined } } })) { l.close(); then?.(); } }), { kind: 'soft', small: true }), !lead && btn('放到頭條', app.stage.run(async () => { const old = get()?.data.pic, x = { ...put, s: s.trim(), m: m || undefined }; if (await change({ data: { pic: x, [key]: old ? { ...old, z: p.z } : null } })) { l.close(); then?.(); } }), { kind: 'soft', small: true }), btn('拿掉', app.stage.run(async () => { await undoable('拿掉了', { [key]: null }); l.close(); then?.(); }), { kind: 'soft', small: true }))],
  foot: btn('好了', app.stage.run(async () => { if (await change({ data: { [key]: { ...put, s: s.trim(), m: m || undefined } } })) { l.close(); then?.(); } }), { kind: 'main', block: true }) });
}
/** 一天一件的清單：這週一起做的、下週預告 */
function things(c, { pre, title, add, most, clock }) {
  const { app, get, change, undoable } = c, all = () => parts(get(), pre), wk = weekFrom(get().slot), days = clock ? Array.from({ length: 7 }, (_, i) => plus(wk.days[6], i + 1)) : wk.days, say = (k) => (Number(k.slice(5, 7)) + ' 月 ' + Number(k.slice(8)) + ' 日 ' + time.weekday(time.fromKey(k)));
  const one = (e) => { let s = e?.s || '', d = e?.d || days.find((k) => k >= time.dayKey()) || days[0], t = e?.t || ''; const key = pre + (e?.id || newId());
    const m = sheet(app, { title: e ? '改這一件' : add, body: () => [field('什麼事', input({ value: s, max: 40, raw: true, label: '什麼事', placeholder: clock ? '看牙醫、回阿嬤家' : '一起去了哪裡、做了什麼', oninput: (v) => { s = v; } })), field('哪一天', chips(days.map((k) => [k, time.weekShort(time.fromKey(k)) + ' ' + Number(k.slice(8))]), d, (v) => { d = v; m.redraw(); }, { label: '哪一天' })), clock && field('幾點', input({ type: 'time', value: t, label: '幾點', oninput: (v) => { t = v; } }), { hint: '不寫也可以' })],
      foot: [e && btn('拿掉', app.stage.run(async () => { await undoable('拿掉了', { [key]: e.i || e.a ? { x: 1 } : null }); m.close(); l.redraw(); }), { kind: 'ghost' }), btn(e ? '改好了' : '加上去', app.stage.run(async () => { const v = s.replace(/\s+/g, ' ').trim(); if (!v) return app.toast('先寫是什麼事'); if (await change({ data: { [key]: { d, s: v, t: t || undefined, a: e?.a, i: e?.i } } })) { m.close(); l.redraw(); } }), { kind: 'main', block: true })].filter(Boolean) }); };
  const l = sheet(app, { title, body: () => (all().length ? list(all().map((e) => row({ key: e.id, title: e.s, sub: say(e.d || days[0]) + (e.t ? ' ' + e.t : ''), wrap: true, onclick: () => one(e) }))) : h('p.so-lead', clock ? '下一週還沒有說好的事。' : '這一週還沒有記到什麼，自己寫一件。')), foot: all().length < most ? btn(add, () => one(), { kind: 'main', block: true, icon: 'plus' }) : null });
}

// ---------- 出刊之後：點照片放大，點一週大事去看原本那一筆 ----------
const SEE = {
  pic: (c) => look(c, 'pic'), photos: (c, i) => look(c, i),
  news({ app, get }) { const l = app.stage.sheet({ title: '這週一起做的', body: () => list(parts(get(), 'n:').map((e) => row({ key: e.id, icon: APPS[e.a]?.icon || 'calendar', tone: APPS[e.a]?.tone, title: e.s, sub: time.weekday(time.fromKey(e.d)) + (APPS[e.a] ? '，' + APPS[e.a].name : ''), wrap: true, onclick: e.i && APPS[e.a] ? () => { l.close(); app.open(e.a, e.i); } : null }))) }); }
};
async function look({ app, get }, at) { const x = get(), all = [x.data.pic && { ...x.data.pic, id: 'pic' }, ...parts(x, 'p:')].filter(Boolean); try { const src = await Promise.all(all.map(async (p) => ({ src: (await photoImg(p.b)).src, text: p.s || '' }))); app.stage.viewer(src, Math.max(0, all.findIndex((p) => p.id === at))); } catch (e) { app.stage.fail(e); } }

export default {
  async open(app, item) { rack(app); if (!item) return; if (app.store.get(item)) issue(app, item, { instant: true }); else app.toast('那一期已經拿掉了'); },
  brief(app) { const x = issues(app)[0]; return !x ? '還沒有出過' : isOut(app, x) ? '最近一期是第 ' + cn(x.data.no || 1) + '期' : waitingFor(app, x).includes(app.me) && x.data.ask ? issueName(app, x) + '等你看過' : issueName(app, x) + '還在排'; }
};
