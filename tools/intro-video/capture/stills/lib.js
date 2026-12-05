/* 采集用的小工具：清单（stills.json）、整页长图、去背裁切、版面 JSON */
'use strict';
const fs = require('fs');
const path = require('path');
const { execFileSync } = require('child_process');
const { OUT, sleep } = require('./boot');

const MANIFEST = path.join(OUT, 'stills.json');

function pngSize(file) {
  const b = Buffer.alloc(24); const fd = fs.openSync(file, 'r'); fs.readSync(fd, b, 0, 24, 0); fs.closeSync(fd);
  return { w: b.readUInt32BE(16), h: b.readUInt32BE(20) };
}
function readManifest() { try { return JSON.parse(fs.readFileSync(MANIFEST, 'utf8')); } catch (e) { return []; } }
/** 写进清单（同名覆盖），每拍一张就存一次 */
function record(entry) {
  fs.mkdirSync(OUT, { recursive: true });
  const lock = MANIFEST + '.lock';   // 几组同时跑时别互相盖掉
  for (let i = 0; i < 200; i++) { try { fs.mkdirSync(lock); break; } catch (e) { if (i === 199) fs.rmSync(lock, { recursive: true, force: true }); else Atomics.wait(new Int32Array(new SharedArrayBuffer(4)), 0, 0, 25); } }
  try {
    const list = readManifest().filter((x) => x.name !== entry.name);
    list.push(entry);
    fs.writeFileSync(MANIFEST + '.tmp', JSON.stringify(list, null, 1));
    fs.renameSync(MANIFEST + '.tmp', MANIFEST);
  } finally { fs.rmSync(lock, { recursive: true, force: true }); }
}
const rel = (file) => path.relative(path.join(OUT, '..'), file).split(path.sep).join('/');   // 相对 public/

/** 拍一张标准截图并记进清单。o: { title, note, full?:Frame|true, layout?:string } */
async function still(cap, name, o = {}) {
  await cap.css(o.css || '');
  if (o.wait) await sleep(o.wait);
  const file = await cap.shot(name);
  const { w, h } = pngSize(file);
  const e = { name, file: rel(file), w, h, title: o.title || name };
  if (o.full) { const ff = await fullPage(cap, o.full === true ? cap.frame() : o.full, name, o.fullMax); if (ff) { e.full = rel(ff.file); e.fullH = ff.h; } }
  if (o.layout) e.layout = o.layout;
  if (o.note) e.note = o.note;
  record(e);
  console.log('  ✓', name, w + '×' + h, e.full ? '(+full ' + e.fullH + ')' : '', o.note ? '· ' + o.note : '');
  return e;
}

/** 整页长图：把视窗拉高到卷动内容的高度再截（宽 1170）。回传 { file, h } 或 null（不够长就不拍） */
async function fullPage(cap, frame, name, max = 5200) {
  if (!frame) return null;
  const extra = await frame.evaluate(() => {
    let best = 0;
    for (const el of document.querySelectorAll('*')) {
      const d = el.scrollHeight - el.clientHeight;
      if (d < 80) continue;
      const cs = getComputedStyle(el); if (!/auto|scroll/.test(cs.overflowY)) continue;
      const r = el.getBoundingClientRect(); if (r.width < 300 || r.height < 300 || r.right <= 0 || r.left >= innerWidth) continue;
      if (d > best) best = d;
    }
    const dd = document.scrollingElement ? document.scrollingElement.scrollHeight - innerHeight : 0;
    return Math.max(best, dd);
  }).catch(() => 0);
  if (extra < 120) return null;
  const H = Math.min(max, cap.VIEW.h + extra + 4);
  await cap.page.setViewportSize({ width: cap.VIEW.w, height: H });
  await sleep(1400);
  const file = path.join(OUT, 'stills', name + '.full.png');
  await cap.page.screenshot({ path: file, caret: 'hide' });
  await cap.page.setViewportSize({ width: cap.VIEW.w, height: cap.VIEW.h });
  await sleep(700);
  return { file, h: pngSize(file).h };
}

/* ---- 去背：只留下 keep 标记的元素，其余（含外壳、桌布）全部隐藏，背景透明 ---- */
const ISO_FRAME = 'html,body{background:transparent!important;background-image:none!important}*{visibility:hidden!important}[data-cap-keep],[data-cap-keep] *{visibility:visible!important}';
const ISO_TOP = 'html,body{background:transparent!important;background-image:none!important}*{visibility:hidden!important}[data-cap-keep]{visibility:visible!important}';
// 外壳会用行内样式给 <html>／<body>／iframe 上底色（盖得过样式表的 !important），所以底色要用行内的方式一个个清掉，拍完再还原
// 另外：iframe 的 color-scheme 跟里面那一页不一样时，浏览器会给 iframe 垫一层不透明的底（白或黑），所以要把 iframe 的 color-scheme 对齐
const CLEAR_BG = (arg) => {
  const sel = arg && arg.sel, cs = arg && arg.cs;
  const list = sel ? [...document.querySelectorAll(sel)] : [];
  const frames = list.slice();
  const add = (el) => { if (el && !list.includes(el)) list.push(el); };
  add(document.documentElement); add(document.body);
  for (const el of [...list]) for (let p = el.parentElement; p; p = p.parentElement) add(p);
  for (const el of list) {
    if (el.hasAttribute('data-cap-style0')) continue;
    el.setAttribute('data-cap-style0', el.getAttribute('style') == null ? '\u0000' : el.getAttribute('style'));
    el.style.setProperty('transition', 'none', 'important');
    if (cs && frames.includes(el)) el.style.setProperty('color-scheme', cs, 'important');
    el.style.setProperty('background', 'transparent', 'important'); el.style.setProperty('background-image', 'none', 'important');
    el.style.setProperty('box-shadow', 'none', 'important'); el.style.setProperty('backdrop-filter', 'none', 'important'); el.style.setProperty('-webkit-backdrop-filter', 'none', 'important');
  }
};
const RESTORE_BG = () => {
  document.querySelectorAll('[data-cap-style0]').forEach((el) => { const v = el.getAttribute('data-cap-style0'); if (v === '\u0000') el.removeAttribute('style'); else el.setAttribute('style', v); el.removeAttribute('data-cap-style0'); });
};
async function isoOn(cap, frame) {
  const h = await frame.frameElement();
  await h.evaluate((el) => el.setAttribute('data-cap-keep', ''));
  await cap.page.evaluate((css) => { const s = document.createElement('style'); s.id = 'cap-iso'; s.textContent = css; document.head.appendChild(s); }, ISO_TOP);
  const cs = await frame.evaluate(() => getComputedStyle(document.documentElement).colorScheme || 'normal').catch(() => 'normal');
  await cap.page.evaluate(CLEAR_BG, { sel: 'iframe[data-cap-keep]', cs: /dark/.test(cs) && !/light/.test(cs) ? 'dark' : 'light' });
  await frame.evaluate((css) => { const s = document.createElement('style'); s.id = 'cap-iso'; s.textContent = css; document.head.appendChild(s); }, ISO_FRAME);
  // 页内：<html>／<body> 与留下来的元素的祖先（祖先本身看不见，但底色、阴影是它们画的话会留下来）
  await frame.evaluate((src) => { const fn = new Function('return (' + src + ')')(); fn(null); const keep = [...document.querySelectorAll('[data-cap-keep]')]; const anc = []; for (const k of keep) for (let p = k.parentElement; p; p = p.parentElement) if (!anc.includes(p)) anc.push(p); for (const el of anc) { if (el.hasAttribute('data-cap-style0')) continue; el.setAttribute('data-cap-style0', el.getAttribute('style') == null ? '\u0000' : el.getAttribute('style')); el.style.setProperty('transition', 'none', 'important'); el.style.setProperty('background', 'transparent', 'important'); el.style.setProperty('background-image', 'none', 'important'); } }, CLEAR_BG.toString());
}
async function isoOff(cap, frame) {
  const off = (src) => { const s = document.getElementById('cap-iso'); if (s) s.remove(); new Function('return (' + src + ')')()(); document.querySelectorAll('[data-cap-keep]').forEach((e) => e.removeAttribute('data-cap-keep')); };
  await frame.evaluate(off, RESTORE_BG.toString()).catch(() => {});
  await cap.page.evaluate(off, RESTORE_BG.toString()).catch(() => {});
}

/**
 * 把一批元素各自裁成 PNG。
 * items: [{ id, kind, sel | index, pad?, text?, side?, radius?, extra? }]，sel 是 frame 里的选择器（配 index 取第几个）
 * 每个元素出两张：<id>.png（去背、透明底，含 pad 的阴影外扩）与 <id>.bg.png（从合成画面直接裁的矩形，含背景）
 * 回传 layout 的 elements。rect＝元素框（CSS px，相对整张 390×844 画面左上角）；cut＝去背图涵盖的范围（同座标系，图的像素＝cut×dpr）
 */
async function cutouts(cap, frame, page, items, { dirName } = {}) {
  const dir = path.join(OUT, 'cutouts', dirName || page);
  fs.mkdirSync(dir, { recursive: true });
  const els = [];
  const vp = cap.page.viewportSize();
  // 先量矩形
  for (const it of items) {
    const info = await frame.evaluate(({ sel, index }) => {
      const list = [...document.querySelectorAll(sel)]; const el = list[index || 0];
      if (!el) return null;
      const r = el.getBoundingClientRect(), cs = getComputedStyle(el);
      let glass = false;
      for (const x of [el, ...el.querySelectorAll('*')]) { const b = getComputedStyle(x).backdropFilter; if (b && b !== 'none') { glass = true; break; } }
      return { x: r.x, y: r.y, w: r.width, h: r.height, radius: cs.borderRadius, glass, text: (el.innerText || '').replace(/\s+/g, ' ').trim().slice(0, 60) };
    }, it).catch(() => null);
    if (!info || info.w < 1 || info.h < 1) { console.log('    （找不到）', it.id); continue; }
    const round = (v) => Math.round(v * 100) / 100;
    const e = { id: it.id, kind: it.kind, rect: { x: round(info.x), y: round(info.y), w: round(info.w), h: round(info.h) } };
    if (it.side) e.side = it.side;
    const rad = it.radius || info.radius; if (rad && rad !== '0px') e.radius = rad;
    const tx = it.text != null ? it.text : info.text; if (tx) e.text = tx;
    if (info.glass) e.glass = true;
    if (it.extra) Object.assign(e, it.extra);
    e._it = it;
    els.push(e);
  }
  // 含背景的矩形裁切（从现在的合成画面）
  for (const e of els) {
    if (e._it.noBg) continue;
    const c = clampClip(e.rect, 0, vp);
    if (!c) continue;
    const f = path.join(dir, e.id + '.bg.png');
    await cap.page.screenshot({ path: f, clip: c, caret: 'hide' });
    e.fileOpaque = rel(f);
  }
  // 去背
  for (const e of els) {
    if (e._it.noAlpha) { e.opaque = true; e.file = e.fileOpaque; delete e.fileOpaque; continue; }
    await frame.evaluate(({ sel, index }) => { const el = [...document.querySelectorAll(sel)][index || 0]; if (el) el.setAttribute('data-cap-keep', ''); }, e._it);
    await isoOn(cap, frame);
    const pad = e._it.pad == null ? 18 : e._it.pad;
    const c = clampClip(e.rect, pad, vp);
    const f = path.join(dir, e.id + '.png');
    await cap.page.screenshot({ path: f, clip: c, omitBackground: true, caret: 'hide' });
    await isoOff(cap, frame);
    e.file = rel(f); e.cut = c;
  }
  els.forEach((e) => delete e._it);
  return els;
}
function clampClip(r, pad, vp) {
  const x = Math.max(0, Math.floor(r.x - pad)), y = Math.max(0, Math.floor(r.y - pad));
  const x2 = Math.min(vp.width, Math.ceil(r.x + r.w + pad)), y2 = Math.min(vp.height, Math.ceil(r.y + r.h + pad));
  if (x2 - x < 1 || y2 - y < 1) return null;
  return { x, y, width: x2 - x, height: y2 - y };
}

function writeLayout(page, elements, extra = {}) {
  const file = path.join(OUT, 'layout', page + '.json');
  fs.mkdirSync(path.dirname(file), { recursive: true });
  fs.writeFileSync(file, JSON.stringify({ page, viewport: { w: 390, h: 844, dpr: 3 }, ...extra, elements }, null, 1));
  return rel(file);
}

/** 用 ffmpeg 拼总览图：每张缩到宽 260，一列 cols 张 */
function contactSheet(files, out, cols = 8) {
  if (!files.length) return;
  fs.mkdirSync(path.dirname(out), { recursive: true });
  const args = ['-y', '-v', 'error'];
  files.forEach((f) => args.push('-i', f));
  const rows = Math.ceil(files.length / cols);
  const sc = files.map((_, i) => `[${i}:v]scale=260:563:force_original_aspect_ratio=decrease,pad=264:567:(ow-iw)/2:(oh-ih)/2:color=0x202028[s${i}]`).join(';');
  const layout = files.map((_, i) => `${(i % cols) * 264}_${Math.floor(i / cols) * 567}`).join('|');
  const filter = files.length === 1 ? `${sc};[s0]null[o]` : `${sc};${files.map((_, i) => `[s${i}]`).join('')}xstack=inputs=${files.length}:layout=${layout}:fill=0x202028[o]`;
  args.push('-filter_complex', filter, '-map', '[o]', '-frames:v', '1', out);
  execFileSync('ffmpeg', args, { stdio: 'inherit' });
  return rows;
}

module.exports = { still, fullPage, cutouts, writeLayout, record, readManifest, rel, pngSize, isoOn, isoOff, contactSheet, MANIFEST, clampClip };
