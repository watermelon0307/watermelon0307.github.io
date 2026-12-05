/* 其余各页的静态截图（capture.js 会自动并进来）。
 *
 *   node capture.js call create people skins life play system themes
 *
 * 每一组都从黄金 profile 的复本开新的浏览器。页面本身不改，只在采集时注入 CSS／JS、照常点画面。
 */
'use strict';
const fs = require('fs');
const path = require('path');
const { sleep, OUT, SCRATCH, SITE } = require('./boot');
const L = require('./lib');
const C = require('./capture');
const { start, openChat, click, SEED, openPlayer, waitPos, mode } = C;

const G = {};
const PILL = '.wos-pill{display:none!important}';   // 外壳的「回桌面」浮钮（通话、旧版页面上会盖到内容）

/** 开一页、（做点事）、拍。o: { wait, pre(f,cap), full, note, css, fullMax } */
async function page(cap, file, name, title, o = {}) {
  const f = await cap.open(file, { wait: o.wait || 2600 });
  if (o.pre) { try { await o.pre(f, cap); } catch (e) { console.log('    （前置动作失败）', name, String(e).slice(0, 140)); } }
  await L.still(cap, name, { title, note: o.note, css: o.css, full: o.full ? f : undefined, fullMax: o.fullMax, wait: o.settle });
  return f;
}
/** 点字面符合 re 的第一个看得到的元素（按钮、分页、连结…） */
const tapRe = (f, re, sel = 'button,[role=tab],[role=button],a,[data-act]') => f.evaluate(({ src, flags, sel }) => {
  const re = new RegExp(src, flags);
  const el = [...document.querySelectorAll(sel)].find((b) => { const r = b.getBoundingClientRect(); return r.width > 0 && r.height > 0 && re.test((b.getAttribute('aria-label') || '') + ' ' + (b.innerText || '').replace(/\s+/g, ' ').trim()); });
  if (el) { el.click(); return (el.getAttribute('aria-label') || el.innerText || '').replace(/\s+/g, ' ').trim().slice(0, 30); } return null;
}, { src: re.source, flags: re.flags, sel });
const act = (f, a, extra = '') => f.evaluate(({ a, extra }) => { const b = document.querySelector('[data-act="' + a + '"]' + extra); if (b) { b.click(); return true; } return false; }, { a, extra });
/** 把页面主要的卷动区卷到 y（或卷到某个选择器出现在画面里） */
const scrollTo = (f, sel, offset = 90) => f.evaluate(({ sel, offset }) => { const el = document.querySelector(sel); if (!el) return false; let p = el.parentElement; while (p && !(p.scrollHeight - p.clientHeight > 40 && /auto|scroll/.test(getComputedStyle(p).overflowY))) p = p.parentElement; const sc = p || document.scrollingElement; sc.scrollTop += el.getBoundingClientRect().top - offset; return true; }, { sel, offset });

/* ================= 通话 ================= */
G.call = async () => {
  const cap = await start();
  await cap.calm(true);
  const { f } = await openChat(cap, 'song');
  cap.mock.queue.length = 0;
  cap.mock.push('喂，小满？\n这么晚打来，是想我了，还是方案又卡住了。');
  await click(f, '语音通话');           // 聊天室右上角的电话钮：先响铃，后端建立通话（POST /api/calls），再进通话画面
  await sleep(700);
  await L.still(cap, 'call-ring', { title: '通话 · 拨号中' });
  await cap.page.waitForFunction(() => /^#\/call\//.test(location.hash), null, { timeout: 25000 });
  await sleep(4600);
  const note = '外壳的「回桌面」浮钮已隐藏';
  await L.still(cap, 'call', { title: '通话 · 宋知远（接通，字幕）', css: PILL, note });
  // 打字跟 TA 说一句 → TA 回话（字幕）
  cap.mock.push('都想了？\n那先说第一件。方案的事，等你吃完东西再谈。');
  await click(cap.page, '打字');
  await sleep(700);
  const inp = cap.page.locator('#root input, #root textarea').first();
  await inp.fill('都有。今天也辛苦了，想听你说话。');
  await sleep(300);
  await L.still(cap, 'call-typing', { title: '通话 · 打字跟 TA 说', css: PILL, note });
  await inp.press('Enter');
  await sleep(5200);
  await cap.page.evaluate(() => { const a = document.activeElement; if (a && a.blur) a.blur(); });
  await click(cap.page, '打字');
  await sleep(900);
  await L.still(cap, 'call-reply', { title: '通话 · TA 的回话（字幕）', css: PILL, note });
  // 「让 TA 动起来」（Live2D）没有点：那要先同意第三方（Live2D Cubism Core）的授权条款、再从对方网站下载，采集时不替使用者做这个决定
  await cap.close();
};

/* ================= 角色创建 ================= */
G.create = async () => {
  const cap = await start();
  let f = await cap.open('Create', { wait: 2400 });
  await L.still(cap, 'create-entry', { title: '角色创建 · 入口' });
  await act(f, 'templates'); await sleep(1300);
  await f.evaluate(() => { const b = document.querySelector('[data-act="tpltab"][data-t="women"]'); if (b) b.click(); }); await sleep(1300);
  await L.still(cap, 'create-templates', { title: '角色创建 · 角色模板（官方角色库）', full: f });
  // 模板草稿是繁体写的：带进表单之前先转成简体（标签、关系这些「选项值」不转，不然对不上选项）
  await f.evaluate(() => {
    const RS = window.WarmthRoster, c = (window.YWHans || (window.top && window.top.YWHans) || {}).conv; if (!RS || !c || RS.__cap) return;
    const KEEP = { tags: 1, rel: 1, voicePreset: 1, world: 1, color: 1, mbti: 1, dims: 1, routine: 1, species: 1, gender: 1 };
    const w = (v) => typeof v === 'string' ? c(v) : Array.isArray(v) ? v.map(w) : v && typeof v === 'object' ? Object.fromEntries(Object.entries(v).map(([k, x]) => [k, w(x)])) : v;
    const o = RS.toDraft; RS.toDraft = function () { const d = o.apply(this, arguments); const out = {}; for (const k of Object.keys(d)) out[k] = KEEP[k] ? d[k] : w(d[k]); return out; }; RS.__cap = 1;
  });
  await f.evaluate(() => { const b = document.querySelector('[data-act="rtpl"][data-id="w04-zhixia"]'); if (b) b.click(); });
  await sleep(4200);   // 等「已带入角色设定」的提示收掉
  await L.still(cap, 'create-detail', { title: '角色创建 · 详细创建（从官方角色模板带入）', full: f });
  const shareCard = () => f.evaluate(() => { const card = [...document.querySelectorAll('.cr-card')].filter((c) => /要放进角色库吗|要放進角色庫嗎/.test(c.textContent)).pop(); if (!card) return false; document.querySelectorAll('[data-cap-id="share"]').forEach((e) => e.removeAttribute('data-cap-id')); card.setAttribute('data-cap-id', 'share'); return true; });
  // 中间挑两节拍：外貌形象、说话风格
  for (const [i, nm] of [[1, 'create-look'], [3, 'create-background'], [4, 'create-speech']]) {
    const ok = await f.evaluate((i) => { const b = document.querySelectorAll('.cr-nav [data-act="sec"]')[i]; if (b) { b.click(); return b.textContent.trim(); } return null; }, i);
    if (ok) { await sleep(1300); await L.still(cap, nm, { title: '角色创建 · ' + ok, full: f }); }
  }
  // 最后一节：底下有「要放进角色库吗（私人／开放）」
  await f.evaluate(() => { const bs = document.querySelectorAll('.cr-nav [data-act="sec"]'); if (bs.length) bs[bs.length - 1].click(); });
  await sleep(1400);
  if (await shareCard()) {
    await scrollTo(f, '[data-cap-id="share"]', 300); await sleep(600);
    await L.still(cap, 'create', { title: '角色创建 · 要放进角色库吗（私人／开放）', full: f });
    const pub = await f.evaluate(() => { const card = document.querySelector('[data-cap-id="share"]'); const b = card && [...card.querySelectorAll('button')].find((x) => /^\s*(开放|開放)\s*$/.test(x.textContent)); if (b) { b.click(); return true; } return false; });
    if (pub) { await sleep(900); if (await shareCard()) await scrollTo(f, '[data-cap-id="share"]', 300); await sleep(500); await L.still(cap, 'create-public', { title: '角色创建 · 开放到角色库' }); }
    // 切回私人，免得预览里带着「开放」
    await f.evaluate(() => { const card = [...document.querySelectorAll('.cr-card')].filter((c) => /要放进角色库吗/.test(c.textContent)).pop(); const b = card && [...card.querySelectorAll('button')].find((x) => /^\s*私人\s*$/.test(x.textContent)); if (b) b.click(); });
    await sleep(600);
  } else console.log('    （找不到「要放进角色库吗」那张卡）');
  // 预览：角色卡、聊天预览、朋友圈、私人／开放、建立角色
  if (await act(f, 'preview')) { await sleep(1500); await L.still(cap, 'create-preview', { title: '角色创建 · 角色预览', full: f }); await f.evaluate(() => { const c = document.querySelector('.grab'); const sh = c && c.closest('.card') && c.closest('.card').parentElement; if (sh) sh.click(); }); await sleep(700); }
  // 快速创建（同一份草稿，四步）
  await f.evaluate(() => { const bs = document.querySelectorAll('.cr-nav [data-act="sec"]'); if (bs.length) bs[0].click(); });
  await sleep(900);
  if (await act(f, 'toQuick')) {
    await sleep(1400);
    await L.still(cap, 'create-quick', { title: '角色创建 · 快速创建 第 1 步', full: f });
    for (let i = 2; i <= 4; i++) {
      if (!(await act(f, 'next'))) break;
      await sleep(1300);
      await L.still(cap, 'create-quick-' + i, { title: '角色创建 · 快速创建 第 ' + i + ' 步', full: f });
    }
  }
  await cap.close();
};

/* ================= 角色相关：角色库、朋友圈、手帐、心情、信箱、记忆馆、收藏夹 ================= */
G.people = async () => {
  const cap = await start();
  let f;
  await page(cap, 'Library', 'library', '角色库', { full: true, fullMax: 5200 });
  await page(cap, 'Moments', 'moments', '朋友圈', { full: true, fullMax: 5200 });
  f = await page(cap, 'Diary', 'diary', '手帐 · 我的书架', { full: true });
  await page(cap, 'Mood', 'mood', '心情日历');
  // 信箱：信柜 → 拆开 TA 的回信
  f = await page(cap, 'Letters', 'letters', '信箱', { full: true });
  try {
    await f.evaluate(() => { const b = [...document.querySelectorAll('button')].find((x) => /寄来的信「关于栗子蒙布朗/.test(x.getAttribute('aria-label') || '')); if (b) b.click(); });
    await sleep(1600);
    if (!(await tapRe(f, /^\s*拆开\s*$|拆开$/))) { await cap.page.mouse.click(195, 336); await sleep(1500); await tapRe(f, /拆开$/); }
    await sleep(5200);
    await L.still(cap, 'letter-open', { title: '信箱 · 拆开 TA 的回信' });
  } catch (e) { console.log('    letter-open 失败', String(e).slice(0, 160)); }
  // 记忆馆
  f = await page(cap, 'Memory', 'memory', '记忆馆 · 宋知远', { wait: 3600, full: true });
  if (await tapRe(f, /记忆展厅/)) { await sleep(2600); await L.still(cap, 'memory-hall', { title: '记忆馆 · 记忆展厅', full: f }); }
  // 收藏夹
  f = await page(cap, 'Favorites', 'favorites', '收藏夹', { wait: 3600 });
  await cap.close();
};

/* ================= 音乐播放器的其他外观 ================= */
G.skins = async () => {
  const cap = await start();
  const f = await openPlayer(cap);
  await cap.css('.wos-ncm{display:none!important}');
  await waitPos(f, 8);
  const list = [['黑胶', 'music-vinyl'], ['封套', 'music-sleeve'], ['CD', 'music-cd'], ['MD', 'music-md'], ['磁带', 'music-tape'], ['留声机', 'music-gramophone'], ['点唱机', 'music-jukebox'], ['转盘机', 'music-pod'], ['封面', 'music-cover'], ['线稿', 'music-line'], ['木马', 'music-carousel'], ['幻彩卡', 'music-holo'], ['杂志', 'music-magazine'], ['书架', 'music-shelf'], ['唱片箱', 'music-crate'], ['CD 墙', 'music-cdwall'], ['玻璃', 'music-glass']];
  for (const [n, name] of list) {
    if (!(await mode(f, n))) { console.log('    （没有这个外观）', n); continue; }
    await sleep(3200);
    await L.still(cap, name, { title: '音乐 · 播放器外观「' + n + '」' });
  }
  await cap.close();
};

/* ================= 生活 ================= */
G.life = async () => {
  const cap = await start();
  let f;
  await page(cap, 'Clock', 'clock', '时钟');
  await page(cap, 'Closet', 'closet', '衣柜', { full: true });
  await page(cap, 'Photos', 'photos', '相簿', { full: true });
  await page(cap, 'Notes', 'notes', '备忘录');
  await page(cap, 'Messages', 'sms', '短信');
  await page(cap, 'Forum', 'forum', 'ANGEL TALK 论坛', { full: true, fullMax: 5200 });
  await page(cap, 'Eats', 'eats', '外卖', { full: true });
  await page(cap, 'Read', 'read', '一起看书');
  await page(cap, 'Watch', 'watch', '一起看');
  await page(cap, 'Me', 'me', '我的', { full: true });
  await page(cap, 'Wallet', 'wallet', '钱包');
  await cap.close();
};

/* ================= 玩 ================= */
G.play = async () => {
  const cap = await start();
  await page(cap, 'Werewolf', 'werewolf', '狼人杀', { wait: 3600 });
  {
    const f = await cap.open('Tycoon', { wait: 3600 });
    await L.still(cap, 'tycoon-dice', { title: '余温大富翁 · 掷骰子' });
    if (await tapRe(f, /^\s*大富翁\s*$/)) { await sleep(4200); await L.still(cap, 'tycoon', { title: '余温大富翁' }); }
    else L.record({ ...L.readManifest().find((x) => x.name === 'tycoon-dice'), name: 'tycoon' });
  }
  await page(cap, 'BoardClub', 'boardclub', '桌游俱乐部', { wait: 3200, full: true });
  await page(cap, 'Debate', 'debate', '辩论社', { wait: 3200 });
  await page(cap, 'RoundTable', 'roundtable', '圆桌会议', { wait: 3200 });
  await page(cap, 'Gashapon', 'gacha', '扭蛋机', { wait: 4200 });
  await page(cap, 'NeonCity', 'neoncity', '新霓市', { wait: 4200, full: true });
  await cap.close();
};

/* ================= 系统 ================= */
G.system = async () => {
  const cap = await start();
  await page(cap, 'Studio', 'themes', '界面工作室 · 主题（界面风格）', { wait: 3600 });   // 只拍第一屏
  await page(cap, 'IconStudio', 'icons', 'Icon 工坊', { wait: 3200, note: '只拍第一屏（往下的清单里有用到第三方图的那一套，没有拍）' });
  await page(cap, 'MCP', 'mcp', 'MCP 控制中心', { wait: 3200, full: true });
  await page(cap, 'Connect', 'connect', '万物互联', { wait: 3200, full: true });
  {
    const f = await page(cap, 'Store', 'store', '钱包／商店 · 会员', { wait: 3200, full: true, note: '第一屏有一行「这个网站没有设定官方后端」（本机没有接后端）；会员方案卡片见 store-plans' });
    const ok = await f.evaluate(() => { const h = [...document.querySelectorAll('h1,h2,h3,h4,b,strong,div,span,p')].filter((e) => /^会员等级/.test(e.textContent.replace(/\s+/g, '')) && e.getBoundingClientRect().height > 0 && e.getBoundingClientRect().height < 70).pop(); if (!h) return false; h.setAttribute('data-cap-id', 'plans'); return true; });
    if (ok) { await scrollTo(f, '[data-cap-id="plans"]', 96); await sleep(900); await L.still(cap, 'store-plans', { title: '钱包／商店 · 会员等级（方案卡片）' }); }
  }
  await page(cap, 'Creator', 'creator', '创作者收益', { wait: 3000, pre: async (f) => { await tapRe(f, /规则与试算/); await sleep(1200); }, full: true, note: '「收益」分页目前显示「创作者商城尚未开通」，所以拍的是「规则与试算」' });
  await page(cap, 'Settings', 'settings', '设置', { full: true });
  await cap.close();
};

/* ================= 生活（要动手的那几页）：心象美术馆、次元小窝、3D 房间、平行漫游、画室、相机、桌宠、岁序簿 ================= */
G.life2 = async () => {
  const cam = path.join(SCRATCH, 'cam-scene.y4m');
  if (!fs.existsSync(cam)) {   // 假镜头的画面：assets/cam-scene.svg（原创向量图：窗边的橘猫）→ y4m
    const { chromium } = require('playwright');
    const b = await chromium.launch(); const p = await b.newPage({ viewport: { width: 720, height: 1280 } });
    await p.goto('file://' + path.join(__dirname, 'assets', 'cam-scene.svg')); const png = path.join(SCRATCH, 'cam-scene.png'); await p.screenshot({ path: png }); await b.close();
    require('child_process').execFileSync('ffmpeg', ['-y', '-v', 'error', '-loop', '1', '-i', png, '-t', '0.4', '-r', '30', '-pix_fmt', 'yuv420p', cam]);
  }
  const cap = await start({ args: ['--use-fake-device-for-media-stream', '--use-fake-ui-for-media-stream', '--use-file-for-fake-video-capture=' + cam], permissions: ['camera'] });
  let f;
  // 心象美术馆（把角色的模拟状态做成展品）。影片那边用 anima 这个名字找「心象美术馆」，所以两个名字都记
  f = await cap.open('Gallery', { wait: 2600 });
  await L.still(cap, 'gallery-entry', { title: '心象美术馆 · 入口' });
  await tapRe(f, /走进展馆/); await sleep(6500);
  const g = await L.still(cap, 'gallery', { title: '心象美术馆 · 宋知远的情绪晶体' });
  L.record({ ...g, name: 'anima', note: '＝gallery（心象美术馆）。真正叫「次元小窝 anima」的那一页是 anima-home' });
  // 次元小窝：填上名字、自介再拍（原本是空的）
  f = await cap.open('Anima', { wait: 2600 });
  try {
    await tapRe(f, /布置小窝/); await sleep(1200);
    const fill = async (ph, v) => { const l = f.locator('input[placeholder*="' + ph + '"], textarea[placeholder*="' + ph + '"]').first(); if (await l.count()) await l.fill(v); };
    await fill('みどり', '小满'); await fill('midori', 'xiaoman_0618'); await fill('熬夜听歌', '喜欢甜点、雨天和猫的广告文案。最近在学着早点睡。'); await fill('ISFP', 'INFP'); await fill('Vocaloid', '原创 OC、插画、猫、甜点'); await fill('歌名', '余温'); await fill('歌手', '星港合唱团');
    await f.evaluate(() => { const a = document.activeElement; if (a && a.blur) a.blur(); });
    await sleep(300);
    await tapRe(f, /^\s*储存\s*$/); await sleep(4200);   // 等「小窝已更新」的提示收掉
  } catch (e) { console.log('    anima 填资料失败', String(e).slice(0, 140)); }
  await L.still(cap, 'anima-home', { title: '次元小窝 anima', full: f });
  // 3D 房间
  await page(cap, 'Space', 'space', '3D 房间 · 深海梦游', { wait: 10000 });
  // 平行漫游：出发 → 帮 TA 收行李 → 3D 微缩城市
  f = await cap.open('Wander', { wait: 2800 });
  await L.still(cap, 'wander-start', { title: '平行漫游 · 谁要一起去旅行' });
  await tapRe(f, /^\s*出发\s*$/); await sleep(7000);
  await L.still(cap, 'wander-pack', { title: '平行漫游 · 帮 TA 收行李' });
  if (await tapRe(f, /直接到城市/)) { await sleep(11000); await L.still(cap, 'wander', { title: '平行漫游 · 3D 微缩城市' }); }
  else L.record({ ...L.readManifest().find((x) => x.name === 'wander-pack'), name: 'wander' });
  // 画室：画一只橘猫
  f = await cap.open('Paint', { wait: 2600 });
  try {
    const m = cap.page.mouse;
    const color = async (hex) => { await f.evaluate((hex) => { const b = [...document.querySelectorAll('button')].find((x) => (x.getAttribute('aria-label') || '').includes(hex)); if (b) b.click(); }, hex); await sleep(200); };
    const stroke = async (pts) => { await m.move(pts[0][0], pts[0][1]); await m.down(); for (const [x, y] of pts.slice(1)) await m.move(x, y, { steps: 2 }); await m.up(); await sleep(120); };
    const arc = (cx, cy, rx, ry, a0, a1, n = 28) => Array.from({ length: n + 1 }, (_, i) => { const a = (a0 + (a1 - a0) * i / n) * Math.PI / 180; return [cx + Math.cos(a) * rx, cy + Math.sin(a) * ry]; });
    const cx = 195, cy = 350;
    await color('#F2A65A');
    await stroke(arc(cx, cy, 104, 88, -150, 210, 44));                                  // 脸
    await stroke([[cx - 92, cy - 40], [cx - 98, cy - 128], [cx - 36, cy - 82]]);         // 左耳
    await stroke([[cx + 92, cy - 40], [cx + 98, cy - 128], [cx + 36, cy - 82]]);         // 右耳
    await stroke([[cx - 22, cy - 84], [cx - 18, cy - 56]]); await stroke([[cx, cy - 88], [cx, cy - 58]]); await stroke([[cx + 22, cy - 84], [cx + 18, cy - 56]]);   // 额头的纹
    await color('#2B2B33');
    await stroke(arc(cx - 40, cy - 6, 16, 12, 200, 340, 12)); await stroke(arc(cx + 40, cy - 6, 16, 12, 200, 340, 12));   // 眯眯眼
    await stroke([[cx, cy + 26], [cx, cy + 38]]); await stroke(arc(cx - 13, cy + 36, 13, 12, 0, 160, 10)); await stroke(arc(cx + 13, cy + 36, 13, 12, 20, 180, 10));   // 嘴
    await stroke([[cx - 62, cy + 24], [cx - 130, cy + 12]]); await stroke([[cx - 62, cy + 38], [cx - 130, cy + 48]]); await stroke([[cx + 62, cy + 24], [cx + 130, cy + 12]]); await stroke([[cx + 62, cy + 38], [cx + 130, cy + 48]]);   // 胡须
    await color('#E8636B');
    await stroke(arc(cx, cy + 22, 7, 5, 0, 360, 10));                                     // 鼻子
    await stroke([[300, 520], [292, 508], [300, 498], [308, 508], [300, 520]]); await stroke([[70, 190], [62, 178], [70, 168], [78, 178], [70, 190]]);   // 小装饰
    await sleep(500);
  } catch (e) { console.log('    paint 画图失败', String(e).slice(0, 140)); }
  await L.still(cap, 'paint', { title: '画室', note: '画布上的橘猫是采集时照常用笔刷画的' });
  // 相机：假镜头（assets/cam-scene.svg）。站上的 #cm-pic 没写 [hidden] 的样式，会一直盖在取景上（黑的），采集时用 CSS 补上
  const CAMFIX = '.cm-pic[hidden]{display:none!important}';
  f = await cap.open('Camera', { wait: 5200 });
  await L.still(cap, 'camera', { title: '相机 · 取景', css: CAMFIX, note: '镜头画面是原创的向量图（假镜头）；站上「已选照片」那层没有隐藏会盖住取景，采集时用 CSS 修掉' });
  try { await tapRe(f, /拍立得/); await sleep(1200); await L.still(cap, 'camera-polaroid', { title: '相机 · 拍立得滤镜', css: CAMFIX }); } catch (e) { /* 略过 */ }
  // 桌宠：领养中心
  f = await page(cap, 'Pet', 'pet', '桌宠小屋 · 精灵领养中心');
  try {
    await f.evaluate(() => { const b = [...document.querySelectorAll('button')].find((x) => /^棉花蛋/.test((x.innerText || '').trim())); if (b) b.click(); });
    await sleep(500); await tapRe(f, /^\s*下一步\s*$/); await sleep(1500);
    await L.still(cap, 'pet-egg', { title: '桌宠小屋 · 蛋的样子' });
  } catch (e) { /* 略过 */ }
  // 岁序簿：载入页内的示范资料
  f = await cap.open('Ledger', { wait: 2600 });
  await tapRe(f, /跳过/); await sleep(2600);
  await tapRe(f, /载入示范资料/); await sleep(3200);
  await L.still(cap, 'ledger', { title: '岁序簿（示范资料）', full: f, note: '页内自带的示范资料；币别是页面预设' });
  await cap.close();
};

/* ================= 主题：Icon 工坊换几套图示风格，回主画面各拍一张（「胆大党套装」那一组两套都不拍） ================= */
G.themes = async () => {
  for (const [id, name, zh] of [['clay', 'home-theme-1', '软陶公仔'], ['handdrawn2', 'home-theme-2', '手绘灰（原创）'], ['paper', 'home-theme-3', '手帐拼贴'], ['jelly', 'home-theme-jelly', '透明果冻']]) {
    const cap = await start();
    try {
      const f = await cap.open('IconStudio', { wait: 3000 });
      const ok = await f.evaluate((zh) => { const el = [...document.querySelectorAll('button,[role=button],[data-id],[data-style]')].find((b) => { const t = (b.innerText || '').replace(/\s+/g, ' ').trim(); return t.startsWith(zh); }); if (el) { el.scrollIntoView({ block: 'center' }); el.click(); return true; } return false; }, zh);
      if (!ok) { console.log('    （找不到风格）', zh); await cap.close(); continue; }
      await sleep(1500);
      if (id === 'clay') await L.still(cap, 'icons-style', { title: 'Icon 工坊 · 选了「' + zh + '」' });
      await tapRe(f, /^\s*套用\s*$/); await sleep(1800);
      await tapRe(f, /^\s*(确定|套用|好|继续)\s*$/); await sleep(1200);
      await cap.home(); await sleep(2600);
      await L.still(cap, name, { title: '主画面 · 图示风格「' + zh + '」' });
    } catch (e) { console.log('    ✗', name, String(e).slice(0, 160)); }
    await cap.close();
  }
};

/* ================= 开机／登入前的入口（intro/）：当「锁屏」用 ================= */
G.lock = async () => {
  const { chromium } = require('playwright');
  const { BASE, VIEW } = require('./boot');
  const b = await chromium.launch({ args: ['--ignore-gpu-blocklist', '--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--autoplay-policy=no-user-gesture-required'] });
  const ctx = await b.newContext({ viewport: { width: VIEW.w, height: VIEW.h }, isMobile: true, hasTouch: true, deviceScaleFactor: 3, locale: 'zh-CN', timezoneId: 'Asia/Shanghai' });
  await ctx.addInitScript(() => { try { localStorage.setItem('warmth.lang', 'zh-Hans'); } catch (e) { /* 略过 */ } });
  // 只连本机（不登入、不连任何外部服务）
  await ctx.route('**/*', (r) => { const u = r.request().url(); return /^http:\/\/127\.0\.0\.1:8765\//.test(u) || /^(data|blob):/.test(u) || /fonts\.(googleapis|gstatic)\.com/.test(u) ? r.continue() : r.abort(); });
  const p = await ctx.newPage();
  const shot = async (name, title, note) => { const file = path.join(OUT, 'stills', name + '.png'); fs.mkdirSync(path.dirname(file), { recursive: true }); await p.screenshot({ path: file, caret: 'hide' }); const { w, h } = L.pngSize(file); L.record({ name, file: L.rel(file), w, h, title, ...(note ? { note } : {}) }); console.log('  ✓', name, w + '×' + h); };
  try {
    await p.goto(BASE + '/intro/?next=/', { waitUntil: 'load' });
    await sleep(5000);
    await shot('lock', '开场入口 · 轻触，进入梦境', '站上没有锁屏；这是登入前的开场入口（intro/）');
  } catch (e) { console.log('    lock 失败', String(e).slice(0, 200)); }
  await b.close();
};

/* ================= 播着歌回主画面／聊天：迷你播放器、灵动岛 ================= */
G.mini = async () => {
  const cap = await start();
  // 聊天里的关系与好感（先拍，这时还没放歌，顶上没有灵动岛）
  const first = await openChat(cap, 'song').catch(() => ({}));
  if (first.f && await tapRe(first.f, /好感度/)) { await sleep(1800); await L.still(cap, 'chat-affinity', { title: '聊天 · 关系与好感' }); }
  const f = await C.playMusic(cap);
  await sleep(1500);
  await cap.page.evaluate(() => window.WarmthOS.home());
  await sleep(3200);
  await L.still(cap, 'home-mini', { title: '主画面 · 播着歌（顶上的灵动岛）' });
  const { f: cf } = await openChat(cap, 'song').catch(() => ({}));
  if (cf) await L.still(cap, 'chat-mini-music', { title: '聊天 · 播着歌（灵动岛）' });
  await cap.close();
};

module.exports = { G, page, tapRe, act, scrollTo, PILL };
