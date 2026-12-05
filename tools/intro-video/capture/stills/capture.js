/* 静态素材采集：逐页截图 → public/cap/stills，元素层 → public/cap/cutouts ＋ public/cap/layout，清单 → public/cap/stills.json
 *
 *   node capture.js                 # 全部
 *   node capture.js home chat music # 只跑这几组（清单会合并，不会清掉别组）
 *
 * 每一组都从黄金 profile 的复本开一个新的浏览器，互不影响。先跑过 node seed.js。
 */
'use strict';
const fs = require('fs');
const path = require('path');
const { boot, sleep, OUT, GOLDEN } = require('./boot');
const L = require('./lib');
const D = require('./seed-data');

const SEED = () => JSON.parse(fs.readFileSync(path.join(GOLDEN, 'cap-seed.json'), 'utf8'));
const click = (f, text, { exact = true, tag = 'button' } = {}) => f.evaluate(({ text, exact, tag }) => {
  const els = [...document.querySelectorAll(tag)].filter((b) => { const r = b.getBoundingClientRect(); return r.width > 0 && r.height > 0; });
  const t = (b) => (b.getAttribute('aria-label') || b.innerText || '').replace(/\s+/g, ' ').trim();
  const el = els.find((b) => exact ? t(b) === text : t(b).includes(text));
  if (el) { el.click(); return true; } return false;
}, { text, exact, tag });

async function start(opts) {
  const cap = await boot(opts);
  cap.mock.fallback = D.fallback;
  await cap.start();
  return cap;
}

const G = {};

/* ================= 主画面 ================= */
G.home = async () => {
  const cap = await start();
  const f = cap.frame('Home');
  await sleep(1200);
  // ---- home-1 ＋ 元素层 ----
  const icons = await f.evaluate(() => [...document.querySelectorAll('#hmroot [data-app]')].map((e, i) => ({ i, app: e.getAttribute('data-app'), x: e.getBoundingClientRect().x, y: e.getBoundingClientRect().y, name: (e.innerText || '').trim() })).filter((e) => e.x >= 0 && e.x < 390));
  const items = [
    { id: 'statusbar', kind: 'statusbar', sel: '#hmroot .dl', pad: 6 },
    { id: 'clock', kind: 'widget', sel: '#hmroot .tm', pad: 10 },
    { id: 'widget-duo', kind: 'widget', sel: '#hmroot .wgw', index: 0, pad: 26 },
    { id: 'widget-weather', kind: 'widget', sel: '#hmroot .wgw', index: 1, pad: 26 },
    { id: 'widget-letters', kind: 'widget', sel: '#hmroot .wgw', index: 2, pad: 26 },
    { id: 'dock', kind: 'dock', sel: '#hmroot .gw', pad: 26 },
    ...icons.map((ic) => ({ id: 'icon-' + ic.app, kind: 'icon', sel: '#hmroot [data-app]', index: ic.i, pad: 8, text: ic.name, extra: ic.y > 700 ? { inDock: true } : {} })),
  ];
  // 搜寻钮、页点
  const more = await f.evaluate(() => {
    const out = [];
    const sb = [...document.querySelectorAll('#hmroot button, .hroot button')].find((b) => /搜|search/i.test(b.getAttribute('aria-label') || '') && b.getBoundingClientRect().y < 120 && b.getBoundingClientRect().width > 20);
    if (sb) { sb.setAttribute('data-cap-id', 'search'); out.push('search'); }
    const pg = document.querySelector('#hmroot .pgd'); if (pg && pg.parentElement) { pg.parentElement.setAttribute('data-cap-id', 'dots'); out.push('dots'); }
    return out;
  });
  if (more.includes('search')) items.push({ id: 'search', kind: 'statusbar', sel: '[data-cap-id="search"]', pad: 14 });
  if (more.includes('dots')) items.push({ id: 'page-dots', kind: 'dock', sel: '[data-cap-id="dots"]', pad: 4 });
  await L.still(cap, 'home-1', { title: '主画面 · 第 1 页', layout: 'cap/layout/home-1.json' });
  const els = await L.cutouts(cap, f, 'home-1', items);
  // 桌布单独一层：把桌面上的东西都藏起来
  await f.evaluate(() => { const s = document.createElement('style'); s.id = 'cap-wall'; s.textContent = '#hmroot{visibility:hidden!important}'; document.head.appendChild(s); });
  await sleep(400);
  const wallFile = path.join(OUT, 'cutouts', 'home-1', 'wall.png');
  await cap.page.screenshot({ path: wallFile });
  await f.evaluate(() => { const s = document.getElementById('cap-wall'); if (s) s.remove(); });
  els.unshift({ id: 'wall', kind: 'wallpaper', rect: { x: 0, y: 0, w: 390, h: 844 }, file: L.rel(wallFile), opaque: true });
  L.writeLayout('home-1', els);
  console.log('  layout home-1：', els.length, '个元素');
  // ---- 第 2、3 页 ----
  for (const n of [2, 3]) {
    await f.evaluate((n) => { const b = [...document.querySelectorAll('#hmroot .pgd')][n - 1]; if (b) b.click(); }, n);
    await sleep(1300);
    await L.still(cap, 'home-' + n, { title: '主画面 · 第 ' + n + ' 页' });
  }
  await cap.close();
};

/* ================= 聊天 ================= */
async function openChat(cap, key = 'song') {
  const f = await cap.open('Main');
  const conv = SEED().convs[key];
  const k = await f.evaluate((name) => { const r = [...document.querySelectorAll('.cs-row')].find((x) => x.querySelector('.cs-name') && x.querySelector('.cs-name').textContent.trim() === name); if (r) { r.click(); return r.getAttribute('data-k'); } return null; }, { song: '宋知远', wantang: '苏晚棠', shenye: '沈夜', touka: '水无瀬透花', xinghe: '陆星河', luna: 'LUNA-07' }[key]);
  await cap.settle(2200); await cap.css();
  await f.evaluate(() => { const l = document.querySelector('#msglist'); if (l) l.scrollTop = l.scrollHeight; });
  await sleep(700);
  return { f, conv, k };
}
G.chat = async () => {
  const cap = await start();
  let f = await cap.open('Main');
  await L.still(cap, 'chat-list', { title: '聊天 · 消息列表', full: f });
  ({ f } = await openChat(cap, 'song'));
  await L.still(cap, 'chat-main', { title: '聊天 · 宋知远', layout: 'cap/layout/chat-main.json' });
  // ---- 元素层：页首、输入列、背景 ----
  const els = await L.cutouts(cap, f, 'chat-main', [
    { id: 'header', kind: 'header', sel: '.cr-room .cr-top', pad: 22 },
    { id: 'footer', kind: 'inputbar', sel: '.cr-room .cr-foot', pad: 0 },
  ]);
  // 画面上看得到的每一则讯息：泡泡（kind bubble, side ta/me）、泡泡上方的语音小条（kind voice）、时间分隔（kind timestamp）；rect 是画面座标
  const vis = await f.evaluate(() => {
    const l = document.querySelector('#msglist'), R = l.getBoundingClientRect(), out = []; let n = 0, t = 0;
    const inView = (el) => { const r = el.getBoundingClientRect(); return r.width > 0 && r.top >= R.top - 1 && r.bottom <= R.bottom + 1; };
    for (const row of l.children) {
      if (row.classList.contains('cr-div')) { if (inView(row)) { t++; row.setAttribute('data-cap-id', 'time-' + t); out.push({ id: 'time-' + t, kind: 'timestamp', sel: '[data-cap-id="time-' + t + '"]', pad: 4 }); } continue; }
      if (!row.classList.contains('cr-row')) continue;
      const bub = row.querySelector('.xp-bub'); if (!bub || !inView(bub)) continue;
      const side = row.classList.contains('cr-mine') ? 'me' : 'ta'; n++;
      bub.setAttribute('data-cap-id', 'bubble-' + n);
      const vp = row.querySelector('.yvp');
      if (vp && inView(vp)) { vp.setAttribute('data-cap-id', 'voice-' + n); out.push({ id: 'voice-' + n, kind: 'voice', side, sel: '[data-cap-id="voice-' + n + '"]', pad: 6, extra: { of: 'bubble-' + n } }); }
      const e = { id: 'bubble-' + n, kind: 'bubble', side, sel: '[data-cap-id="bubble-' + n + '"]', pad: 10, text: bub.innerText.replace(/\s+/g, ' ').trim(), extra: { group: row.classList.contains('g-first') ? 'first' : row.classList.contains('g-last') ? 'last' : row.classList.contains('g-mid') ? 'mid' : 'single' } };
      const meta = row.querySelector('.cr-meta'); if (meta && meta.innerText.trim()) e.extra.metaText = meta.innerText.replace(/\s+/g, ' ').trim();
      out.push(e);
    }
    return out;
  });
  els.push(...await L.cutouts(cap, f, 'chat-main', vis));
  await f.evaluate(() => { const s = document.createElement('style'); s.id = 'cap-bg'; s.textContent = '.cr-room .cr-top,.cr-room #msglist,.cr-room .cr-foot,.cr-room .cr-edge{visibility:hidden!important}'; document.head.appendChild(s); });
  await sleep(300);
  const bgFile = path.join(OUT, 'cutouts', 'chat-main', 'bg.png');
  await cap.page.screenshot({ path: bgFile });
  await f.evaluate(() => { const s = document.getElementById('cap-bg'); if (s) s.remove(); });
  els.unshift({ id: 'bg', kind: 'background', rect: { x: 0, y: 0, w: 390, h: 844 }, file: L.rel(bgFile), opaque: true });
  // ---- 整段讯息列表长图：把视窗拉高到列表全长 ----
  const extra = await f.evaluate(() => { const l = document.querySelector('#msglist'); return l.scrollHeight - l.clientHeight; });
  const H = 844 + extra + 2;
  await cap.page.setViewportSize({ width: 390, height: H });
  await sleep(1500);
  await f.evaluate(() => { const l = document.querySelector('#msglist'); l.scrollTop = 0; });
  await sleep(500);
  const fullFile = path.join(OUT, 'stills', 'chat-main.full.png');
  await cap.page.screenshot({ path: fullFile });
  const list = await f.evaluate(() => {
    const l = document.querySelector('#msglist'), R = l.getBoundingClientRect(), rd = (v) => Math.round(v * 100) / 100;
    const rc = (el) => { const r = el.getBoundingClientRect(); return { x: rd(r.x - R.x), y: rd(r.y - R.y), w: rd(r.width), h: rd(r.height) }; };
    const out = []; let n = 0;
    for (const row of l.children) {
      if (row.classList.contains('cr-div')) { out.push({ id: 'time-' + (++n), kind: 'timestamp', rect: rc(row), text: row.innerText.trim() }); continue; }
      if (!row.classList.contains('cr-row')) continue;
      const side = row.classList.contains('cr-mine') ? 'me' : 'ta';
      const bub = row.querySelector('.xp-bub'); if (!bub) continue;
      const id = 'msg-' + (++n);
      const e = { id, kind: 'bubble', side, rect: rc(bub), radius: getComputedStyle(bub).borderRadius, text: bub.innerText.replace(/\s+/g, ' ').trim(), row: rc(row), group: row.classList.contains('g-first') ? 'first' : row.classList.contains('g-last') ? 'last' : row.classList.contains('g-mid') ? 'mid' : 'single' };
      const av = row.querySelector('.cr-av'); if (av && av.getBoundingClientRect().width > 0 && getComputedStyle(av).visibility !== 'hidden') e.avatar = rc(av);
      const meta = row.querySelector('.cr-meta'); if (meta) { e.meta = rc(meta); e.metaText = meta.innerText.replace(/\s+/g, ' ').trim(); }
      const vp = row.querySelector('.yvp'); if (vp) { e.voiceChip = rc(vp); e.voiceChipText = vp.innerText.trim(); }
      out.push(e);
    }
    return { list: { x: rd(R.x), y: rd(R.y), w: rd(R.width), h: rd(R.height) }, items: out };
  });
  // 透明底的讯息列表
  await f.evaluate(() => document.querySelector('#msglist').setAttribute('data-cap-keep', ''));
  await L.isoOn(cap, f);
  const listFile = path.join(OUT, 'cutouts', 'chat-main', 'messages.png');
  await cap.page.screenshot({ path: listFile, omitBackground: true, clip: { x: list.list.x, y: list.list.y, width: list.list.w, height: list.list.h } });
  await L.isoOff(cap, f);
  await cap.page.setViewportSize({ width: 390, height: 844 });
  await sleep(900);
  await f.evaluate(() => { const l = document.querySelector('#msglist'); if (l) l.scrollTop = l.scrollHeight; });
  L.writeLayout('chat-main', els, {
    messages: { file: L.rel(listFile), w: list.list.w, h: list.list.h, note: '整段讯息列表（透明底）。items 的 rect 相对这张图左上角（CSS px，图的像素＝×3）；在 390×844 的画面里，列表可见区是 listViewport，停在最底时等于这张图的最下面那一段', listViewport: { x: 0, y: 64, w: 390, h: 664 }, items: list.items },
  });
  const m = L.readManifest().find((x) => x.name === 'chat-main');
  if (m) { m.full = L.rel(fullFile); m.fullH = L.pngSize(fullFile).h; L.record(m); }
  console.log('  layout chat-main：', els.length, '个元素，', list.items.length, '则讯息／时间');

  // ---- 资料卡、好感 ----
  await f.click('.cr-who').catch(() => {});
  await cap.settle(2000);
  await L.still(cap, 'chat-profile', { title: '聊天 · 角色资料卡' });
  await cap.close();
};

/* ================= 音乐 ================= */
async function playMusic(cap, at = 26) {
  const f = await cap.open('Music', { wait: 3500 });
  await f.evaluate(() => { const p = [...document.querySelectorAll('button')].find((b) => b.innerText.trim() === '播放'); if (p) p.click(); });
  await sleep(2600);
  return f;
}
/** 等播放进度走到 sec 秒（读播放器上的时间字样）。直接拖进度条在这里不可靠，而且会留下焦点框，所以用等的 */
async function waitPos(f, sec, max = 45000) {
  const t0 = Date.now();
  while (Date.now() - t0 < max) {
    const cur = await f.evaluate(() => { const e = [...document.querySelectorAll('#mfp *')].find((e) => e.children.length === 0 && /^\d?\d:\d\d$/.test(e.textContent.trim()) && e.getBoundingClientRect().width > 0); if (!e) return -1; const m = e.textContent.trim().split(':'); return +m[0] * 60 + +m[1]; }).catch(() => -1);
    if (cur >= sec) return cur;
    await sleep(400);
  }
  return -1;
}
const seek = waitPos;
/** 点播放器里字面刚好是 text 的那颗钮（分页：歌词／沉浸歌词／音效／一起听／清单） */
const tab = (f, text) => f.evaluate((text) => { const b = [...document.querySelectorAll('#mfp button')].find((b) => (b.innerText || '').replace(/\s+/g, '') === text && b.getBoundingClientRect().width > 0); if (b) { b.click(); return true; } return false; }, text);
/** 换播放器外观（立体／黑胶／封套／CD／MD／磁带／留声机／点唱机／转盘机／封面／线稿／木马／幻彩卡／杂志／书架／唱片箱／CD 墙／玻璃） */
const mode = (f, name) => f.evaluate((name) => {
  const b = [...document.querySelectorAll('#mmodes button')].find((b) => b.textContent.trim() === name); if (!b) return false;
  // 只卷外观那一排（scrollIntoView 会连整页一起横向卷走）
  let sc = b.parentElement; while (sc && !(sc.scrollWidth - sc.clientWidth > 4 && /auto|scroll/.test(getComputedStyle(sc).overflowX))) sc = sc.parentElement;
  if (sc) { const br = b.getBoundingClientRect(), sr = sc.getBoundingClientRect(); sc.scrollLeft += (br.left + br.width / 2) - (sr.left + sr.width / 2); }
  b.click();
  for (let p = sc ? sc.parentElement : b.parentElement; p; p = p.parentElement) if (p.scrollLeft) p.scrollLeft = 0;
  return true;
}, name);
async function openPlayer(cap) {
  const f = await playMusic(cap);
  await click(f, '打开播放器');
  await sleep(2500);
  return f;
}
G.music = async () => {
  const cap = await start();
  const NCM_CSS = '.wos-ncm{display:none!important}';   // 第三方音乐平台的登入卡：宣传素材里不放
  let f = await cap.open('Music', { wait: 3500 });
  const strip = () => f.evaluate(() => { const w = document.createTreeWalker(document.body, NodeFilter.SHOW_TEXT); let n; while ((n = w.nextNode())) { if (/[·・]\s*(网易云|網易雲)/.test(n.nodeValue)) n.nodeValue = n.nodeValue.replace(/\s*[·・]\s*(网易云|網易雲)(音乐|音樂)?/, ''); } });
  await strip();
  await L.still(cap, 'music-home', { title: '音乐 · 首页', css: NCM_CSS, full: f, note: '曲库是站上自己的虚构歌曲（ncm-mock.js）；第三方平台的登入卡与字样已隐藏' });
  f = await playMusic(cap);
  await strip();
  await cap.css(NCM_CSS);
  await L.still(cap, 'home-mini-music', { title: '音乐 · 首页（底部迷你播放器）', css: NCM_CSS });
  await click(f, '打开播放器');
  await sleep(2500);
  await waitPos(f, 20);
  await sleep(300);
  await L.still(cap, 'music', { title: '音乐 · 播放器（立体专辑）', layout: 'cap/layout/music.json' });
  // ---- 元素层 ----
  await f.evaluate(() => {
    const q = (lab) => [...document.querySelectorAll('#mfp button')].find((b) => (b.getAttribute('aria-label') || '') === lab);
    const mark = (el, id) => { if (el) el.setAttribute('data-cap-id', id); };
    mark(q('暂停') || q('播放'), 'play'); mark(q('上一首'), 'prev'); mark(q('下一首'), 'next'); mark(q('随机播放'), 'shuffle'); mark(q('列表循环') || q('单曲循环') || q('顺序播放'), 'repeat');
    mark(q('喜欢') || q('取消喜欢'), 'like'); mark(q('缩小播放器'), 'collapse'); mark(q('播放器外观'), 'look');
    const pl = q('暂停') || q('播放'); if (pl) mark(pl.parentElement, 'controls');
    const sk = document.querySelector('#mseek'); if (sk) mark(sk.parentElement, 'progress');
    const tabs = [...document.querySelectorAll('#mfp button')].find((b) => b.innerText.trim() === '歌词'); if (tabs) mark(tabs.parentElement, 'tabs');
    const head = q('缩小播放器'); if (head) mark(head.parentElement, 'header');
    const bars = [...document.querySelectorAll('#mfp > div')].find((d) => d.children.length > 20 && d.children[0].tagName === 'I'); if (bars) mark(bars, 'spectrum');
    const tl = [...document.querySelectorAll('#mfp *')].find((e) => e.children.length === 0 && e.textContent.trim() === '余温' && e.getBoundingClientRect().width > 0 && e.getBoundingClientRect().y > 300); if (tl) { let p = tl.parentElement; while (p && p.parentElement && p.parentElement.id !== 'mfp' && !/星港/.test(p.textContent)) p = p.parentElement; mark(p || tl, 'titleblock'); }
  });
  const els = await L.cutouts(cap, f, 'music', [
    { id: 'header', kind: 'header', sel: '[data-cap-id="header"]', pad: 10 },
    { id: 'modes', kind: 'tabs', sel: '#mmodes', pad: 10 },
    { id: 'title', kind: 'title', sel: '[data-cap-id="titleblock"]', pad: 8 },
    { id: 'progress', kind: 'progress', sel: '[data-cap-id="progress"]', pad: 8 },
    { id: 'controls', kind: 'controls', sel: '[data-cap-id="controls"]', pad: 22 },
    { id: 'btn-play', kind: 'control', sel: '[data-cap-id="play"]', pad: 22 },
    { id: 'btn-prev', kind: 'control', sel: '[data-cap-id="prev"]', pad: 10 },
    { id: 'btn-next', kind: 'control', sel: '[data-cap-id="next"]', pad: 10 },
    { id: 'btn-shuffle', kind: 'control', sel: '[data-cap-id="shuffle"]', pad: 6 },
    { id: 'btn-repeat', kind: 'control', sel: '[data-cap-id="repeat"]', pad: 6 },
    { id: 'tabs', kind: 'tabs', sel: '[data-cap-id="tabs"]', pad: 6 },
    { id: 'spectrum', kind: 'spectrum', sel: '[data-cap-id="spectrum"]', pad: 6 },
  ]);
  // 封面（立体专辑是画在整页的 WebGL 画布上）：背景层、专辑层各一张，另给专辑在画面里的大概范围
  const cv = async (id, keepSel, file, transparent) => {
    await f.evaluate((sel) => document.querySelectorAll(sel).forEach((e) => e.setAttribute('data-cap-keep', '')), keepSel);
    await L.isoOn(cap, f);
    const p = path.join(OUT, 'cutouts', 'music', file);
    await cap.page.screenshot({ path: p, omitBackground: transparent });
    await L.isoOff(cap, f);
    return L.rel(p);
  };
  els.unshift({ id: 'cover', kind: 'cover', rect: { x: 0, y: 104, w: 390, h: 340 }, file: await cv('cover', '#m3d, #m3dfx', 'cover.png', true), cut: { x: 0, y: 0, width: 390, height: 844 }, note: '立体专辑（#m3d 的 WebGL 画布）＋光点（#m3dfx）单独一层，透明底，整张 390×844；rect 是 #m3d 的范围' });
  els.unshift({ id: 'bg', kind: 'background', rect: { x: 0, y: 0, w: 390, h: 844 }, file: await cv('bg', '#m3dbg, #mfp > div:nth-child(1), #mfp > div:nth-child(2), #mfp > div:nth-child(3)', 'bg.png', false), opaque: true });
  await cap.close();

  // ---- 歌词、沉浸歌词：另开一个干净的浏览器（元素层做完之后再点「歌词」点不开）----
  const cap2 = await start();
  f = await openPlayer(cap2);
  await cap2.css(NCM_CSS);
  await waitPos(f, 12);
  await tab(f, '歌词');
  await waitPos(f, 20);
  await sleep(600);
  await L.still(cap2, 'music-lyrics', { title: '音乐 · 歌词' });
  const ly = await f.evaluate(() => {
    const lines = [];
    for (const t of ['杯子还有余温', '你刚刚还在', '窗外的灯一盏一盏', '替我们数着时间', '如果明天下雨', '我会记得带伞', '也会记得', '把你留下的温度', '收好']) {
      const c = [...document.querySelectorAll('#mfp *')].filter((e) => e.textContent.replace(/\s+/g, '') === t && e.getBoundingClientRect().width > 0 && e.getBoundingClientRect().bottom > 0 && e.getBoundingClientRect().top < 700);
      if (c.length) lines.push([t, c[c.length - 1]]);   // 同一句最里面的那一层
    }
    if (!lines.length) return null;
    const rd = (v) => Math.round(v * 100) / 100;
    return lines.map(([t, l]) => { const g = document.createRange(); g.selectNodeContents(l); const r = g.getBoundingClientRect(), cs = getComputedStyle(l); return { text: t, rect: { x: rd(r.x), y: rd(r.y), w: rd(r.width), h: rd(r.height) }, opacity: +cs.opacity, color: cs.color, current: /700|800|900|bold/.test(cs.fontWeight) && (cs.color.match(/[\d.]+/g) || []).slice(0, 3).every((v) => +v > 235) && !/rgba\(.*,\s*0?\.\d+\)/.test(cs.color) }; });
  });
  await tab(f, '沉浸歌词');
  await sleep(3200);
  await L.still(cap2, 'music-immersive', { title: '音乐 · 沉浸歌词' });
  if (ly) els.push({ id: 'lyrics', kind: 'lyrics', rect: { x: Math.min(...ly.map((l) => l.rect.x)), y: Math.min(...ly.map((l) => l.rect.y)), w: Math.max(...ly.map((l) => l.rect.x + l.rect.w)) - Math.min(...ly.map((l) => l.rect.x)), h: Math.max(...ly.map((l) => l.rect.y + l.rect.h)) - Math.min(...ly.map((l) => l.rect.y)) }, from: 'music-lyrics', lines: ly, note: '歌词面板打开时（music-lyrics.png）各行的位置；没有另外去背' });
  L.writeLayout('music', els, { song: { title: '余温', artist: '星港合唱团', album: '余温', duration: 209, lyrics: cap2.ncm.songs[0].lr } });
  console.log('  layout music：', els.length, '个元素', ly ? '（含歌词 ' + ly.length + ' 行）' : '（没抓到歌词行）');
  await cap2.close();
};

/* ================= 执行 ================= */
G.sheets = async () => {
  const list = L.readManifest();
  const dir = process.env.CAP_SHEETS || path.join(require('./boot').SCRATCH, 'stills-sheets');
  fs.rmSync(dir, { recursive: true, force: true });
  const files = list.map((e) => path.join(OUT, '..', e.file));
  for (let i = 0, n = 1; i < files.length; i += 16, n++) {
    L.contactSheet(files.slice(i, i + 16), path.join(dir, 'sheet-' + String(n).padStart(2, '0') + '.png'), 8);
    fs.writeFileSync(path.join(dir, 'sheet-' + String(n).padStart(2, '0') + '.txt'), list.slice(i, i + 16).map((e, k) => (k + 1) + '. ' + e.name + ' — ' + e.title).join('\n'));
  }
  console.log('总览图：', dir);
};

module.exports = { G, start, openChat, click, playMusic, openPlayer, waitPos, tab, mode, seek, SEED };

if (require.main === module) {
  (async () => {
    try { Object.assign(G, require('./capture-more').G); } catch (e) { if (e.code !== 'MODULE_NOT_FOUND') throw e; }
    const want = process.argv.slice(2);
    const names = want.length ? want : Object.keys(G);
    for (const n of names) {
      if (!G[n]) { console.log('没有这一组：', n); continue; }
      console.log('▶', n);
      const t = Date.now();
      try { await G[n](); } catch (e) { console.log('  ✗', n, String(e && e.stack || e).slice(0, 500)); }
      console.log('  ', n, Math.round((Date.now() - t) / 1000) + 's');
    }
    process.exit(0);   // 某一组中途失败时浏览器可能没关：直接结束，别挂着
  })();
}
