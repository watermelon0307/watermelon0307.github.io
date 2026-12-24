// 主頁的模組：同一份資料、同一套內容，看主頁（home.mjs）和編輯器（homeedit.mjs）共用。外觀由 .hm.lay-版型 決定。
//
//   MODS[t]              { n 名稱, g 圖示, w 預設大小, one 只能放一個, blank 沒內容時說什麼, set 開哪一種設定 }
//   LAYS[k]              { n 名稱, s 一句話, head(ctx) 上半部 }
//   moduleView(m, ctx)   一個模組的內容節點；沒有內容回 null。m = { i, t, w, n, d, x }
//   sheetOf(doc, ctx)    整頁（封面＋上半部＋模組）
//
// ctx = { stage, who, mine, live 能不能按, w 內容寬, day 現在（測試用）, hush() }
// 別人寫的字只用 h()；圖片只從 mediaURL、den.imageURL 來；連結只收 https。
import { h, svg, icon, avatar, name, nameOf, pic, paint, css, time, copy } from '../social/kit.mjs';
import { mediaURL } from '../social/media.mjs';
import { go } from '../social/go.mjs';
import { badgeArt, badgeName, openBadge } from './badges.mjs';
import { skyOf } from './homesky.mjs';
import { hues } from './safecss.mjs';
await css(import.meta.url, './home.css');

export const still = () => matchMedia('(prefers-reduced-motion: reduce)').matches || document.documentElement.classList.contains('wk-lite');
const loaded = new Map(), soon = (key, make, el, put) => { let p = loaded.get(key); if (!p) { p = make(); loaded.set(key, p); p.then((v) => { p.v = v; }, () => loaded.delete(key)); } if (p.v) put(p.v); else p.then((v) => { if (el.isConnected !== false) put(v); }, (e) => console.warn('[profile] 主頁模組載不到', e)); };
const den = () => Promise.all([import('../den/covers.mjs'), import('../den/made.mjs'), import('../den/kinds.mjs'), css(import.meta.url, '../den/den.css')]).then(([c, m, k]) => ({ ...c, ...m, ...k }));
/** 要等別的檔案載入才畫得出來的一塊：先留位置，載到了換上去。sig 變了才重畫 */
const later = (sel, key, sig, make, draw, o = {}) => h(sel, { ...o, key: key + sig, keep: true, ref: (el) => { if (el.__s === sig) return; el.__s = sig; soon(key, make, el, (kit) => paint(el, draw(kit))); } });
const imgOf = (id) => () => mediaURL(id);
const pick = (ctx, label, run) => (ctx.live ? { onclick: run, 'aria-label': label } : {});
const tapTag = (ctx) => (ctx.live ? 'button' : 'div');
export const isHTTPS = (u) => { try { const x = new URL(u); return x.protocol === 'https:' && !x.username; } catch { return false; } };

// ---------- 關於我 ----------
function about(m, ctx) {
  const c = m.x; if (!c) return null;
  const big = m.w === 'b' ? 190 : m.w === 'h' ? 132 : 128, sig = [c.id, c.rev, c.n, big].join('.');
  return h(tapTag(ctx) + '.hm-about', { key: 'about', ...pick(ctx, '看自我介紹卡', () => go(ctx.stage, 'card', { user: ctx.who.id })) },
    later('span.th', 'card', sig, () => Promise.all([import('./render.mjs'), import('./brief.mjs')]), ([r, b]) => r.renderCard(b.coverOf(c), { size: 'thumb', width: big, now: true, face: ctx.who.avatar }), { style: { width: big + 'px' } }),
    m.w !== 'h' && h('span.x', h('b', { 'data-no-hans': '' }, c.name && c.name !== nameOf(ctx.who) ? c.name : c.title), c.line && h('span.l', { 'data-no-hans': '' }, c.line), c.intro && h('span.p.so-clip3', { 'data-no-hans': '' }, c.intro), !c.intro && c.tags?.length > 0 && h('span.p', { 'data-no-hans': '' }, c.tags.slice(0, 5).map((t) => t.t).join('　'))));
}

// ---------- 作品 ----------
export const WORK = { art: '插畫', oc: '角色', novel: '小說', project: '企劃', photo: '攝影', music: '音樂', craft: '手作', other: '作品' };
export const PROG = { going: '進行中', done: '已完成', rest: '暫停' };
export const progOf = (p) => (!p || (!p.n && !p.s) ? '' : p.s === 'done' ? '已完成' + (p.of || p.n ? '　' + (p.of || p.n) + (p.u || '') : '') : (p.s === 'rest' ? '暫停　' : '') + (p.n != null ? p.n + (p.of ? ' / ' + p.of : '') + ' ' + (p.u || '') : PROG[p.s] || ''));
const ratioOf = (f) => (f?.w && f?.h ? Math.max(.5, Math.min(2.4, f.w / f.h)) : .75);
const picWork = (w) => w.media?.find((f) => !f.gone && String(f.mime || 'image/').startsWith('image/'));
/** 用真的比例排成一列一列：同一列一樣高，左右剛好貼齊 */
export function justify(items, width, tall, ratio) {
  const out = []; let row = [], sum = 0;
  for (const x of items) { const r = ratio(x); row.push([x, r]); sum += r; if ((width - (row.length - 1) * 10) / sum <= tall) { out.push([row, sum]); row = []; sum = 0; } }
  if (row.length) { const last = out.at(-1); if (last && row.length === 1 && (width / sum) > tall * 1.7) { last[0].push(...row); last[1] += sum; } else out.push([row, sum]); }
  return out;
}
export const workFace = (w) => { const f = picWork(w); return f ? pic(imgOf(f.id), { ratio: ratioOf(f), key: f.id, keep: true, alt: '' }) : h('span.hm-word', { class: 'k' + (w.title.length % 4) }, h('i', WORK[w.kind]), h('b', { 'data-no-hans': '' }, w.title), w.prog?.n != null && h('small', progOf(w.prog))); };
export const openWork = (ctx, w) => import('./works.mjs').then((m) => m.openWork(ctx.stage, { id: w.id }), (e) => ctx.stage.fail(e));
function works(m, ctx) {
  const l = m.x?.l; if (!l?.length) return null; const f = tapTag(ctx);
  if (m.w === 'h') { const w = l[0]; return h(f + '.hm-work1', { key: w.id, ...pick(ctx, w.title, () => openWork(ctx, w)) }, workFace(w), picWork(w) && h('b.so-clip', { 'data-no-hans': '' }, w.title)); }
  if (l.length === 1) { const w = l[0], r = ratioOf(picWork(w)); return h(f + '.hm-solo', { key: w.id, class: r > 1.15 && 'wide', ...pick(ctx, w.title, () => openWork(ctx, w)) }, h('span.pp', workFace(w)), h('span.x', h('i', WORK[w.kind]), h('b', { 'data-no-hans': '' }, w.title), progOf(w.prog) && h('small', progOf(w.prog)), w.body && h('span.so-clip3', { 'data-no-hans': '' }, w.body))); }
  const width = ctx.w - (m.w === 'b' ? -28 : 0);
  return h('div.hm-wall', { key: 'wall' }, justify(l, width, m.w === 'b' ? 230 : 176, (w) => (picWork(w) ? ratioOf(picWork(w)) : .82)).map(([row, sum], n) => h('div', { key: n + ':' + row.map((x) => x[0].id).join() , style: { width: Math.min(1, sum * (m.w === 'b' ? 300 : 236) / width) * 100 + '%' } }, row.map(([w, r]) => h(f, { key: w.id, style: { flex: `${r} ${r} 0` }, ...pick(ctx, w.title, () => openWork(ctx, w)) }, h('span.pp', { style: { aspectRatio: String(r) } }, workFace(w)), picWork(w) && h('b.so-clip', { 'data-no-hans': '' }, w.title))))));
}

// ---------- 坑單、推角、收藏 ----------
function lists(m, ctx) {
  const l = m.x?.l; if (!l?.length) return null; const main = l.find((x) => x.main) || (l.length === 1 ? l[0] : null), rest = l.filter((x) => x !== main), sig = l.map((x) => x.id + x.n + (x.peek?.length || 0)).join() + m.w, f = tapTag(ctx), at = (x) => pick(ctx, x.title, () => go(ctx.stage, 'list', { id: x.id }));
  return later('div.hm-den', 'den', sig, den, (K) => [
    main && h(f + '.shelf', { key: main.id, ...at(main) }, h('span.sp', main.peek.slice(0, m.w === 'h' ? 5 : 12).map((p, i) => K.spine({ id: i, title: p.title || '', cat: p.cat, cover: p.cover }, { h: m.w === 'h' ? 104 : 128 }))),
      h('span.nums', h('b', { 'data-no-hans': '' }, main.title), [['done', '看完'], ['doing', '在看'], ['want', '想看']].filter(([k]) => main[k] > 0).map(([k, t]) => h('span', { key: k }, h('i', main[k]), t)))),
    rest.length > 0 && h('div.things', { key: 'things' }, rest.slice(0, m.w === 'h' ? 2 : 5).map((x) => h(f, { key: x.id, ...at(x) }, K.thing(x.kind, { tone: x.cover?.tone, n: x.n, img: x.cover?.img, size: 76 }), h('small.so-clip', { 'data-no-hans': '' }, x.title))))
  ]);
}
function oshi(m, ctx) {
  const l = m.x?.l; if (!l?.length) return null; const f = tapTag(ctx);
  return later('div.hm-oshi', 'den', l.map((x) => x.id + (x.cover || '') + (x.c || '')).join() + m.w, den, (K) => l.slice(0, m.w === 'h' ? 3 : 8).map((x) => { const p = K.asPerson({ id: x.id, title: x.title || '', cover: x.cover, state: x.state, f: { work: x.work }, x: { k: x.k, c: x.c, pair: x.pair, mem: x.mem } }); return h(f, { key: x.id, style: { '--c': K.colorOf(p) }, ...pick(ctx, x.title, () => go(ctx.stage, 'oshi', ctx.mine ? {} : { user: { id: ctx.who.id, nickname: nameOf(ctx.who) } })) }, h('span.pp', K.plate(p, { sub: false })), h('b.so-clip', { 'data-no-hans': '' }, K.cpName(p)), x.work && h('small.so-clip', { 'data-no-hans': '' }, x.work)); }));
}
const seeing = () => import('../den/vault.mjs');
function vault(m, ctx) {
  const l = m.x?.l; if (!l?.length) return null; const n = m.w === 'h' ? 1 : 6, size = m.w === 'h' ? 150 : 138, f = tapTag(ctx);
  return later('div.hm-vault', 'vault', l.map((x) => x.id).join() + m.w, () => Promise.all([seeing(), import('../den/store.mjs')]), ([V, S], el) => { const box = h('div.in'); V.showpieces(l.slice(0, n).map((x) => S.asItem({ id: x.id, v: x.v })), size).then((r) => paint(box, r.map((x) => h(f + '.fig', { key: x.id, ...pick(ctx, x.title, () => go(ctx.stage, 'vault', ctx.mine ? { id: x.id } : { user: { id: ctx.who.id, nickname: nameOf(ctx.who) }, id: x.id })) }, x.node, h('small.so-clip', { 'data-no-hans': '' }, x.title)))), (e) => console.warn('[profile]', e)); return box; });
}

// ---------- 正在聽 ----------
let playing = null;   // 整頁一次只放一首；一定是人自己按的，不會自動開始
export const hush = () => { playing?.stop(); playing = null; };
function player(d) {
  const t = { id: d.snd, on: false, busy: false, bad: false, at: 0, len: d.secs || 0, au: null, el: null };
  t.stop = () => { t.au?.pause(); t.on = false; t.put?.(); };
  t.flip = async () => {
    if (t.busy) return; if (t.on) return t.stop(); if (playing && playing !== t) playing.stop(); playing = t; t.bad = false;
    if (!t.au) { t.busy = true; t.put?.(); try { const a = new Audio(await mediaURL(d.snd)); a.ontimeupdate = () => { t.at = a.currentTime; if (Number.isFinite(a.duration)) t.len = a.duration; if (!t.el?.isConnected) { a.pause(); t.on = false; } t.put?.(); }; a.onended = () => { t.on = false; t.at = 0; t.put?.(); }; a.onpause = () => { t.on = false; t.put?.(); }; t.au = a; } catch { t.bad = true; } t.busy = false; }
    if (t.au) try { await t.au.play(); t.on = true; } catch { t.bad = true; } t.put?.();
  }; return t;
}
const tunes = new Map();
function song(m, ctx) {
  const d = m.d || {}; if (!d.snd && !d.t) return null; const t = d.snd ? tunes.get(d.snd) || (tunes.set(d.snd, player(d)), tunes.get(d.snd)) : null;
  const put = (el) => { if (!t) return; t.el = el; t.put = () => { el.classList.toggle('on', t.on); const b = el.querySelector('button.pl'); if (b) { b.setAttribute('aria-label', t.on ? '暫停' : '播放'); const g = t.busy ? 'hourglass' : t.on ? 'pause' : 'play'; if (b.dataset.g !== g) { b.dataset.g = g; b.replaceChildren(icon(g, g === 'play' ? 'fill' : 20)); } } const q = el.querySelector('.bar > i'); if (q) q.style.transform = 'scaleX(' + (t.len ? Math.min(1, t.at / t.len) : 0) + ')'; const c = el.querySelector('time'); if (c) c.textContent = t.bad ? '無法播放' : time.track(t.on || t.at ? t.at : t.len); }; t.put(); };
  return h('div.hm-song', { key: 'song' + (d.snd || '') + d.t + d.by + m.w, class: m.w, ref: put }, h('span.disc', { 'aria-hidden': 'true' }, h('i', d.img ? pic(imgOf(d.img), { key: d.img, keep: true }) : null)),
    h('div.x', h('b.so-clip2', { 'data-no-hans': '' }, d.t || '一段音樂'), d.by && h('span.by.so-clip', { 'data-no-hans': '' }, d.by), d.x && m.w !== 'h' && h('p', { 'data-no-hans': '' }, d.x), t && h('div.ctl', h('button.pl', { type: 'button', onclick: () => ctx.live && t.flip() }), h('span.bar', h('i')), h('time'))));
}

// ---------- 文字類 ----------
const paras = (t) => String(t || '').split(/\n{2,}/).map((p, i) => h('p', { key: i, 'data-no-hans': '' }, p));
const likes = (m) => { const l = m.d?.l || m.x?.l; return l?.length ? h('div.hm-likes', { key: 'likes' }, l.map((x, i) => h('span', { key: x.t + i, class: 's' + (x.v || [4, 2, 3, 1, 3, 2][i % 6]), 'data-no-hans': '' }, x.t))) : null; };
const pin = () => svg('svg.pin', { viewBox: '0 0 24 24', 'data-so': '', 'aria-hidden': 'true' }, svg('path', { d: 'M9 3.500h6M10 3.500v5.500l-3 3.500h10l-3-3.500V3.500M12 12.500V20.500' }));
const notice = (m) => (m.d?.x ? h('div.hm-notice', { key: 'n' }, pin(), h('div', paras(m.d.x))) : null);
const marks = (d) => svg('svg.qm', { viewBox: '0 0 40 26', 'data-so': '', 'aria-hidden': 'true' }, svg('path', { d }));
const quote = (m) => (m.d?.x ? h('blockquote.hm-quote', { key: 'q' }, marks('M4 23.500C1.500 14 6.500 5.500 15 2.500M20 23.500c-2.500-9.500 2.500-18 11-21'), h('p', { 'data-no-hans': '' }, m.d.x), m.d.by && h('footer', { 'data-no-hans': '' }, m.d.by)) : null);
const text = (m) => (m.d?.x ? h('div.hm-text', { key: 't' }, paras(m.d.x)) : null);
const photo = (m, ctx) => (m.d?.img ? h(tapTag(ctx) + '.hm-photo', { key: m.d.img, ...pick(ctx, m.d.x || '看照片', () => ctx.stage.viewer([{ src: imgOf(m.d.img), text: m.d.x || '' }])) }, pic(imgOf(m.d.img), { key: m.d.img, keep: true, alt: m.d.x || '' }), m.d.x && h('span', { 'data-no-hans': '' }, m.d.x)) : null);
export function countOf(d, now = Date.now()) {
  if (!d?.d) return null; let t = d.d; if (d.y) t = time.yearly ? nextOf(d.d, now) : d.d; const g = time.dayGap(time.fromKey(t), now); return { n: Math.abs(g), way: g === 0 ? '就是今天' : g > 0 ? '還有' : '已經', at: t };
}
const nextOf = (key, now) => { const [, mm, dd] = key.split('-'), y = new Date(now).getFullYear(), mk = (yy) => { const last = new Date(yy, +mm, 0).getDate(); return yy + '-' + mm + '-' + String(Math.min(+dd, last)).padStart(2, '0'); }; return mk(y) >= time.dayKey(now) ? mk(y) : mk(y + 1); };
const count = (m) => { const c = countOf(m.d); return c ? h('div.hm-count', { key: 'c' }, h('span.t', { 'data-no-hans': '' }, m.d.x || '那一天'), c.n ? h('span.n', h('small', c.way), h('b', c.n), h('small', '天')) : h('span.n', h('em', c.way)), h('time', time.fullDate(time.fromKey(c.at)))) : null; };
const chars = (m) => { const l = m.d?.l || m.x?.l; return l?.length ? h('ul.hm-chars', { key: 'chars' }, l.slice(0, m.w === 'h' ? 3 : 12).map((c, i) => h('li', { key: c.n + i }, c.img ? pic(imgOf(c.img), { key: c.img, keep: true }) : h('span.in', { 'data-no-hans': '' }, [...c.n][0]), h('span.x', h('b', { 'data-no-hans': '' }, c.n), c.x && h('small', { 'data-no-hans': '' }, c.x))))) : null; };
const games = (m, ctx) => { const l = m.d?.l || m.x?.l; return l?.length ? h('div.hm-games', { key: 'games' }, l.slice(0, m.w === 'h' ? 2 : 8).map((g, i) => h('div', { key: g.g + i, class: 'g' + (i % 4) }, h('b', { 'data-no-hans': '' }, g.g), g.n && h(tapTag(ctx) + '.id', { 'data-no-hans': '', ...pick(ctx, '複製暱稱', async () => { await copy(g.n); ctx.stage.toast('暱稱已複製'); }) }, g.n, ctx.live && icon('copy', 13)), (g.s || g.h) && h('small', { 'data-no-hans': '' }, [g.s, g.h].filter(Boolean).join('　'))))) : null; };

// ---------- 徽章、留言、最近、像素人 ----------
const badges = (m, ctx) => { const l = (m.x?.l || []).filter(badgeName); return l.length ? h('div.hm-badges', { key: 'badges', class: 'n' + l.length }, l.map((id) => h(tapTag(ctx), { key: id, ...pick(ctx, badgeName(id), () => openBadge(ctx.stage, { id })) }, badgeArt(id), h('small', badgeName(id))))) : null; };
export const guestNote = (g, ctx, o = {}) => h('li', { key: g.id }, avatar(g.who, 30), h('div', h('p', h('b', name(nameOf(g.who))), h('span', { 'data-no-hans': '' }, g.text)), g.back && h('p.back', h('b', '主人'), h('span', { 'data-no-hans': '' }, g.back)), h('time', time.ago(g.at))), o.end);
const openWall = (ctx) => import('./guest.mjs').then((k) => k.openBoard(ctx.stage, { who: ctx.who, mine: ctx.mine, done: ctx.reload }), (e) => ctx.stage.fail(e));
function board(m, ctx) {
  const x = m.x; if (!x) return null; const see = () => openWall(ctx);
  return h('div.hm-board', { key: 'board' }, x.l.length > 0 && h('ul', x.l.slice(0, m.w === 'h' ? 2 : 4).map((g) => guestNote(g, ctx))), x.can ? h(tapTag(ctx) + '.say', pick(ctx, '留言', see), x.l.length ? '留一句話' : '還沒有留言，寫下第一句') : !x.l.length && h('p.say.off', '僅好友可留言'));
}
const DAYFACE = { image: '照片', video: '影片', voice: '語音', music: '在聽', article: '長文', mood: '心情', game: '遊戲', oc: '角色', progress: '進度', poll: '投票', ask: '問答', anon: '匿名箱', joint: '共同動態' };
function lineOf(m) { const d = m.data || {}; return String({ music: [d.title, d.artist].filter(Boolean).join(' － '), article: d.title, mood: m.text || d.word, progress: m.text || d.project, oc: d.name, voice: d.title, game: d.game }[m.type] || m.text || d.title || DAYFACE[m.type] || '動態'); }
const recent = (m, ctx) => { const l = m.x?.l; return l?.length ? h('div.hm-recent', { key: 'recent' }, l.slice(0, m.w === 'h' ? 2 : 5).map((x) => { const d = new Date(x.at), f = x.media?.find((y) => !y.gone && String(y.mime || '').startsWith('image/')); return h(tapTag(ctx), { key: x.id, ...pick(ctx, '看動態', () => go(ctx.stage, 'moment', { id: x.id })) }, h('span.d', h('b', String(d.getDate())), h('small', d.getMonth() + 1 + ' 月')), h('span.x', DAYFACE[x.type] && h('i', DAYFACE[x.type]), h('span.so-clip2', { 'data-no-hans': '' }, lineOf(x))), f && pic(imgOf(x.data?.th?.[0] || f.id), { key: f.id, keep: true })); })) : null; };
const pix = (m) => (m.x?.pix ? h('div.hm-pix', { key: 'pix' }, later('span.im', 'pixel', JSON.stringify(m.x.pix), () => import('./pixel.mjs'), (P) => { const c = document.createElement('canvas'); P.drawPixel(c, m.x.pix, { scale: 4, pose: m.x.pix.pose }); return c; }), m.d?.x && h('small', { 'data-no-hans': '' }, m.d.x)) : null);

/** 所有模組。g＝圖示；one＝只能放一個；blank＝自己還沒放東西時編輯器裡說的；more＝標題右邊能去的地方 */
export const MODS = {
  about: { n: '關於我', g: 'user', w: 'f', one: true, draw: about, blank: '還沒有對外的名片', to: ['做一張', (s) => go(s, 'cards')] },
  works: { n: '作品', g: 'palette', w: 'f', one: true, draw: works, blank: '還沒有作品', to: ['新增', (s) => import('./works.mjs').then((m) => m.openWorkEdit(s, {}))], more: (m, c) => (m.x?.n > (m.w === 'h' ? 1 : (m.x.l || []).length) || c.mine) && ['全部 ' + (m.x?.n || ''), () => import('./works.mjs').then((k) => k.openWorks(c.stage, { user: c.who, mine: c.mine }), (e) => c.stage.fail(e))] },
  lists: { n: '坑單', g: 'library', w: 'f', one: true, draw: lists, blank: '還沒有好友看得到的坑單', to: ['看坑單', (s) => go(s, 'library')], more: (m, c) => ['全部', () => go(c.stage, 'library', c.mine ? {} : { user: { id: c.who.id, nickname: nameOf(c.who) } })] },
  oshi: { n: '推角', g: 'heart', w: 'f', one: true, draw: oshi, blank: '還沒有好友看得到的推角', to: ['看推角', (s) => go(s, 'oshi')] },
  song: { n: '正在聽', g: 'music', w: 'f', draw: song, blank: '放一首歌' }, badges: { n: '徽章', g: 'award', w: 'h', one: true, draw: badges, blank: '還沒有徽章' },
  likes: { n: '興趣', g: 'star', w: 'h', one: true, draw: likes, blank: '寫幾個喜歡的' }, notice: { n: '公告', g: 'pin', w: 'f', draw: notice, blank: '寫一則公告' }, quote: { n: '語錄', g: 'quote', w: 'f', draw: quote, bare: true, blank: '寫一句話' },
  board: { n: '留言板', g: 'message', w: 'f', one: true, draw: board, more: (m, c) => (m.x?.n > (m.w === 'h' ? 2 : 4) || (c.mine && m.x?.n > 0)) && ['全部 ' + m.x.n, () => openWall(c)] }, recent: { n: '最近動態', g: 'clock', w: 'f', one: true, draw: recent, blank: '還沒有好友看得到的動態', to: ['發動態', (s) => go(s, 'compose', {})], more: (m, c) => ['全部', () => go(c.stage, 'wall', { user: c.who.id })] },
  chars: { n: 'AI 角色', g: 'sparkles', w: 'f', one: true, draw: chars, blank: '放上喜歡的角色' }, games: { n: '遊戲名片', g: 'gamepad', w: 'f', one: true, draw: games, blank: '放上在玩的遊戲' },
  count: { n: '倒數', g: 'calendar', w: 'h', draw: count, bare: true, blank: '選一個日子' }, photo: { n: '照片', g: 'image', w: 'h', draw: photo, bare: true, blank: '放一張照片' }, text: { n: '文字', g: 'align-left', w: 'f', draw: text, blank: '寫點什麼' },
  vault: { n: '收藏', g: 'gem', w: 'f', one: true, draw: vault, blank: '還沒有好友看得到的收藏', to: ['看收藏', (s) => go(s, 'vault')], more: (m, c) => m.x?.n > (m.w === 'h' ? 1 : (m.x.l || []).length) && ['全部 ' + m.x.n, () => go(c.stage, 'vault', c.mine ? {} : { user: { id: c.who.id, nickname: nameOf(c.who) } })] }, pix: { n: '像素形象', g: 'smile', w: 'h', one: true, draw: pix, bare: true, blank: '還沒有像素形象', to: ['捏一個', (s) => go(s, 'outfit', { tab: 'pixel' })] }
};
export const headOf = (m) => (m.t === 'text' ? m.d?.h || m.n || '' : m.n || (MODS[m.t]?.bare ? '' : MODS[m.t]?.n || ''));
export function moduleView(m, ctx) { const d = MODS[m.t]; if (!d) return null; try { return d.draw(m, ctx); } catch (e) { console.warn('[profile] 模組畫不出來', m.t, e); return null; } }

// ---------- 上半部 ----------
export function cover(c = {}, ctx = {}) {
  const k = c.k || 'sky', kids = k === 'img' ? h('span.im', { key: c.img, class: c.mv && !still() && 'mv', style: { '--y': (c.y ?? 50) + '%' } }, pic(imgOf(c.img), { key: c.img, keep: true })) : k === 'drift' ? h('span.dr', { key: 'dr', class: !still() && 'mv', style: { '--a': c.a || '#8FA9C9', '--b': c.b || '#D9C6CF' } }, h('i'), h('i'), h('i')) : skyOf(ctx.day, still());
  return h('div.hm-cv', { key: 'cv', class: 'k-' + k, 'data-s': 'cover', 'aria-hidden': 'true', style: { '--dim': (c.dim || 0) / 100 } }, kids);
}
export const tall = (t) => { const s = [...String(t || '')]; return s.length > 0 && s.length <= 7 && s.every((c) => /[\u3040-\u30ff\u3400-\u9fff々〆ー・]/u.test(c)); };
export const face = (ctx, size) => h('button.hm-face', { key: 'face', 'data-s': 'avatar', 'aria-label': ctx.live ? '看頭像' : '頭像', disabled: !ctx.live || !ctx.who.avatar, onclick: () => ctx.stage.viewer([{ src: ctx.who.avatar, text: '' }]) }, avatar(ctx.who, size));
export const title = (ctx, sel = 'h1') => h(sel + '.hm-name', { key: 'name', 'data-s': 'name', class: tall(nameOf(ctx.who)) ? 'v' : [...nameOf(ctx.who)].length > 12 ? 'long' : '', 'data-no-hans': '' }, nameOf(ctx.who));
export const sign = (ctx) => ctx.who.sign && h('p.hm-sign', { key: 'sign', 'data-s': 'line', 'data-no-hans': '' }, ctx.who.sign);
export const mood = (ctx) => ctx.mood && h('p.hm-mood', { key: 'mood', 'data-no-hans': '' }, ctx.mood);
export const handle = (ctx) => h('p.hm-id', { key: 'id' }, ctx.who.handle && h('span', { 'data-no-hans': '' }, '@' + ctx.who.handle), h('span', since(ctx)));
export const since = (ctx) => { const [y, m] = String(ctx.who.since || '').split('-'); return y && m ? y + ' 年 ' + +m + ' 月來到這裡' : ''; };
const acts = (ctx) => ctx.acts?.length > 0 && h('div.hm-acts', { key: 'acts' }, ctx.acts.map((a) => h('button', { key: a.k, class: a.main && 'main', disabled: !!a.off || !ctx.live, onclick: a.run }, a.g && icon(a.g, 17), a.n)));
const words = (ctx) => h('div.hm-say', { key: 'say' }, sign(ctx), mood(ctx), handle(ctx), acts(ctx));

export const LAYS = {
  mist: { n: '霧', s: '安靜的一頁', head: (doc, c) => h('header.hm-top', { key: 'top' }, cover(doc.cover, c), title(c), h('div.hm-me', { key: 'me' }, face(c, 84), words(c))) },
  zine: { n: '雜誌', s: '封面與內頁', head: (doc, c, l) => h('header.hm-top', { key: 'top' }, cover(doc.cover, c), h('div.mast', { key: 'm' }, title(c), h('p.no', { key: 'no' }, h('span', '第 ' + issue(c) + ' 期'), h('span', time.fullDate(Date.now())))), h('ol.toc', { key: 'toc', 'aria-hidden': 'true' }, l.filter((m) => headOf(m)).slice(0, 4).map((m) => h('li', { key: m.i }, headOf(m)))), h('div.hm-me', { key: 'me' }, face(c, 64), words(c))) },
  cork: { n: '佈告欄', s: '一張一張釘上去', head: (doc, c) => h('header.hm-top', { key: 'top' }, h('div.pol', { key: 'pol' }, cover(doc.cover, c), title(c, 'h1')), h('div.tag', { key: 'tag' }, face(c, 74), words(c))) },
  ticket: { n: '票根', s: '一疊旅行的票', head: (doc, c) => h('header.hm-top', { key: 'top' }, cover(doc.cover, c), h('div.pass', { key: 'p' }, h('div.main', face(c, 62), h('div', h('small', '持票人'), title(c)), h('dl', h('div', h('dt', '啟程'), h('dd', String(c.who.since || '').replaceAll('-', '.'))), h('div', h('dt', '座位'), h('dd', c.who.handle ? '@' + c.who.handle : '自由座')))), h('div.stub', bars(c.who.id), h('span', '單程'))), words(c)) },
  term: { n: '終端機', s: '用文字打開的房間', head: (doc, c) => h('header.hm-top', { key: 'top' }, cover(doc.cover, c), h('p.ps', { key: 'ps' }, '打開 ', h('b', { 'data-no-hans': '' }, nameOf(c.who))), h('div.id', { key: 'id' }, face(c, 76), h('div', title(c), handle(c))), sign(c), mood(c), acts(c)) },
  crate: { n: '唱片架', s: '左右翻著看', head: (doc, c) => h('header.hm-top', { key: 'top' }, h('span.lp', { key: 'lp' }, cover(doc.cover, c), face(c, 96)), title(c), words(c)) },
  prism: { n: '玻璃', s: '深夜裡的虹彩', head: (doc, c) => h('header.hm-top', { key: 'top' }, cover(doc.cover, c), h('div.pane', { key: 'p' }, loop(), face(c, 78), title(c), words(c))) }
};
const issue = (c) => { const t = Date.parse(c.who.since || ''), d = new Date(); if (!t) return 1; const s = new Date(t); return Math.max(1, (d.getFullYear() - s.getFullYear()) * 12 + d.getMonth() - s.getMonth() + 1); };
const bars = (id) => h('span.bars', { 'aria-hidden': 'true' }, [...String(id || '').replaceAll('-', '').slice(0, 22)].map((x, i) => h('i', { key: i, style: { flexGrow: 1 + parseInt(x, 16) % 4 } })));
const loop = () => svg('svg.loop', { viewBox: '0 0 160 120', 'data-so': '', 'aria-hidden': 'true' }, svg('path', { d: 'M18 74C10 34 52 10 92 13c38 3 58 28 50 56-8 27-46 42-82 37C30 102 10 84 16 58c5-22 30-41 66-44' }));

/** 半欄落單就變成一欄，不留洞 */
export function flow(list) { const out = []; for (let i = 0; i < list.length; i++) { const m = list[i]; if (m.w === 'h' && list[i + 1]?.w === 'h') { out.push([m, 'h'], [list[i + 1], 'h']); i++; } else out.push([m, m.w === 'h' ? 'f' : m.w || 'f', m.w === 'h']); } return out; }
/** 唱片架的索引：點一個名字就翻到那一張 */
const index = (all) => all.length > 1 && h('nav.idx', { key: 'idx', 'aria-label': '目錄' }, all.map((m) => h('button', { key: m.i, onclick: (e) => { const box = e.currentTarget.closest('.hm').querySelector('.hm-mods'), el = box.querySelector(`[data-i="${m.i}"]`); if (el) box.scrollTo({ left: el.offsetLeft - (box.clientWidth - el.offsetWidth) / 2, behavior: still() ? 'auto' : 'smooth' }); } }, headOf(m) || MODS[m.t].n)));
/** 整頁。wrap(節點, 模組)：編輯器在外面包一層 */
export function sheetOf(doc, ctx, { wrap, body } = {}) {
  const lay = LAYS[doc.lay] ? doc.lay : 'mist', all = (doc.mods || []).filter((m) => MODS[m.t] && (wrap || moduleView({ ...m }, ctx))), list = flow(all), hue = doc.acc ? hues(doc.acc) : null;
  const secs = list.map(([m, w, alone], i) => {
    const mm = { ...m, w: alone && ['count', 'photo', 'pix'].includes(m.t) ? 'h' : w }, inner = moduleView(mm, ctx), t = headOf(m), more = ctx.live && MODS[m.t].more?.(mm, ctx);
    const el = h('section.hm-m', { key: m.i, class: ['t-' + m.t, 'w-' + w, alone && 'alone', 'r' + (i % 5)], 'data-i': m.i, 'data-s': 'block' }, t && h('header', { key: 'h' }, h('h2', { 'data-s': 'title', 'data-no-hans': m.n || m.t === 'text' ? '' : undefined }, t), h('i.ln'), more && h('button', { onclick: more[1] }, more[0])), h('div.b', { key: 'b' }, inner || body?.(m)));
    return wrap ? wrap(el, m, !!inner) : el;
  });
  return h('div.hm', { key: 'hm' + lay, class: ['lay-' + lay, tall(nameOf(ctx.who)) && 'vn', ctx.edit && 'edit', hue && 'hued'], 'data-s': 'card', style: hue }, LAYS[lay].head(doc, ctx, all), lay === 'crate' && index(all), h('div.hm-mods', { key: 'mods' }, secs), !wrap && ctx.end);
}
/** 自訂樣式能選的零件：跟名片用同一套規則（safecss.mjs），只是這一頁自己的對照 */
export const PARTS = { card: ['整頁', null], cover: ['封面', '[data-s="cover"]'], name: ['名字', '[data-s="name"]'], line: ['簽名', '[data-s="line"]'], avatar: ['頭像', '[data-s="avatar"]'], title: ['模組標題', '[data-s="title"]'], block: ['模組', '[data-s="block"]'], quote: ['語錄', '.hm-quote'], likes: ['興趣', '.hm-likes'], works: ['作品', '.hm-wall'], text: ['文字', '.hm-text'], note: ['公告', '.hm-notice'] };
/** 底色量得準、字要跟著換的零件：名字疊在封面上的版型，名字不算 */
export const INNER = (doc) => ['block', 'title', 'quote', 'likes', 'works', 'text', 'note', 'line', ...(['cork', 'ticket', 'term', 'crate'].includes(doc.lay) ? ['name'] : [])];
