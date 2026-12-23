// 從圖片或手繪稿開始，不把圖送出去的走法：在這台裝置上讀出字和框，照位置猜哪些是標題、輸入框、按鈕、清單、分頁，拼出第一版。
//   readPicture(檔案代號, { onProgress, signal }) → { w, h, lines:[{ text, box:{x,y,w,h} }], frames:[{x,y,w,h}] }（都是原圖的點）
//   framesOf(灰階圖) 找方框　screensOf(圖) 一張圖裡的幾個畫面　partsOf(畫面) 由上到下 [{ kind, text, … }]
//   sketchDraft(圖們, { said, look }) → 和 composeDraft 一樣的草稿，多一個 read：{ chars, boxes, screens, odd:[還不知道要做什麼的按鈕], outline }
// 只認得字和框，圖案、照片在畫什麼都不知道，所以畫面上要照實說，猜不出用途的按鈕也不假裝有用。
import { normalizeApp } from '../../../genesis/normalize.mjs';
import { uniqueId } from '../../../genesis/spec.mjs';
import { blank, blobsOf } from '../../../ocr/pixels.mjs';
import { el, box, from, css, bind, click, go, to, open, on, back, close, tell, options } from '../templates/kit.mjs';
import { guessField, listed, nameIn, pageKind, same } from './words.mjs';
import { applyOps } from './ops.mjs';
import { pageChange } from './edit.mjs';

// ---------- 讀圖 ----------
export async function readPicture(source, { onProgress = () => {}, signal } = {}) {
  const [{ readText }, { grayOf }, { boxesOf }] = await Promise.all([import('../../../ocr/index.mjs'), import('../../../ocr/image.mjs'), import('../../../ocr/boxes.mjs')]);
  const { gray, w, h } = await grayOf(source, { max: 1100 }), k = w / gray.w, frames = framesOf(gray).map((f) => ({ x: f.x * k, y: f.y * k, w: f.w * k, h: f.h * k }));
  const r = await readText(source, { mode: 'local', signal, onProgress: (p) => onProgress(p) }); return { w, h, frames, lines: boxesOf(r.lines).filter((l) => l.confidence === null || l.confidence === undefined || l.confidence > 34).map((l) => ({ text: String(l.text).trim(), box: l.box })) };
}
/** 找方框：明暗有變化的地方連成一塊，四邊都有線的就是框。手繪的線、實心按鈕、淡色的卡片都抓得到 */
export function framesOf(img, { cut = 9 } = {}) {
  const { w, h, data } = img, edge = blank(w, h), at = (x, y) => x >= 0 && y >= 0 && x < w && y < h && edge.data[y * w + x];
  for (let y = 0; y < h - 1; y++) for (let x = 0; x < w - 1; x++) { const i = y * w + x; if (Math.abs(data[i] - data[i + 1]) > cut || Math.abs(data[i] - data[i + w]) > cut) edge.data[i] = 1; }
  const covered = (n, spot, depth) => { let hit = 0; for (let k = 0; k < n; k++) for (let t = 0; t < depth; t++) if (at(...spot(k, t))) { hit++; break; } return n ? hit / n : 0; }, out = [];
  for (const b of blobsOf(edge)) {
    if (b.w < 14 || b.h < 12) continue; const s = Math.min(b.w, b.h), r = Math.round(s * 0.25), d = Math.max(3, Math.round(s * 0.1)), nx = b.w - 2 * r, ny = b.h - 2 * r, x1 = b.x + b.w - 1, y1 = b.y + b.h - 1;
    const side = [covered(nx, (k, t) => [b.x + r + k, b.y + t], d), covered(nx, (k, t) => [b.x + r + k, y1 - t], d), covered(ny, (k, t) => [b.x + t, b.y + r + k], d), covered(ny, (k, t) => [x1 - t, b.y + r + k], d)];
    if (Math.min(...side) > 0.5 && side.reduce((a, v) => a + v, 0) > 2.9) out.push({ x: b.x, y: b.y, w: b.w, h: b.h });
  }
  // 一條粗線有裡外兩圈，只留外面那圈
  const near = Math.max(6, w * 0.012), twin = (a, b) => Math.abs(a.x - b.x) < near && Math.abs(a.y - b.y) < near && Math.abs(a.x + a.w - b.x - b.w) < near && Math.abs(a.y + a.h - b.y - b.h) < near;
  return out.sort((a, b) => b.w * b.h - a.w * a.h).filter((f, i, l) => !l.slice(0, i).some((g) => twin(f, g)));
}

// ---------- 分畫面 ----------
const mid = (b) => ({ x: b.x + b.w / 2, y: b.y + b.h / 2 }), holds = (f, b, slack = 0) => { const c = mid(b); return c.x > f.x - slack && c.x < f.x + f.w + slack && c.y > f.y - slack && c.y < f.y + f.h + slack; }, inside = (f, g) => g !== f && holds(f, g) && f.w * f.h > g.w * g.h * 1.05;
const median = (l) => { const s = [...l].sort((a, b) => a - b); return s.length ? s[s.length >> 1] : 0; };
/** 「電」「名」這種字自己就像一個框：大小跟字差不多、又在字裡面的不算框 */
function noGlyphs(pic) { const m = median(pic.lines.map((l) => l.box.h)) || pic.h / 40, beside = (f) => pic.lines.some((l) => Math.abs(mid(l.box).y - mid(f).y) < m && l.box.x > f.x + f.w * 0.5 && l.box.x - f.x - f.w < m * 3); return { ...pic, frames: pic.frames.filter((f) => f.w > m * 2.2 || f.h > m * 2.2 || beside(f)).filter((f) => f.w > m * 2.2 || !pic.lines.some((l) => f.h < l.box.h * 1.5 && f.w < l.box.h * 1.7 && f.x > l.box.x - l.box.h * 0.5 && mid(f).x < l.box.x + l.box.w + l.box.h * 0.3 && Math.abs(mid(f).y - mid(l.box).y) < l.box.h * 0.6)) }; }
/** 直的大框多半是一支手機。好幾個並排就是好幾頁；沒有的話整張圖是一頁 */
export function screensOf(pic) {
  const { w, h, lines, frames } = noGlyphs(pic), tall = frames.filter((f) => f.h > f.w * 1.2 && f.h > h * 0.4 && f.w > w * 0.1 && lines.some((l) => holds(f, l.box))), top = tall.filter((f) => !tall.some((g) => inside(g, f))), many = top.filter((f) => Math.abs(f.w - median(top.map((x) => x.w))) < f.w * 0.3).sort((a, b) => a.x - b.x);
  const pick = many.length > 1 ? many : top.length === 1 && lines.filter((l) => holds(top[0], l.box)).length > lines.length * 0.6 ? top : [{ x: 0, y: 0, w, h }];
  return pick.map((s) => ({ ...s, lines: lines.filter((l) => holds(s, l.box)), frames: frames.filter((f) => f !== s && holds(s, f) && f.w * f.h < s.w * s.h * 0.92) }));
}

// ---------- 猜每一塊是什麼 ----------
const clean = (s) => s.replace(/^[\s·•●*\-–—‹<←＜«|“”„‘’'"`~,.。、]+|[\s|›>＞»“”‘’'"`~]+$/g, '').trim(), len = (s) => [...s].length;
const TICK = /^[□☐■☑✓✔◯○◻⬜口][\s.]*(?=\S)/, FIND = /搜尋|搜索|查詢|尋找|search|找找/i, LONG = /備註|內容|心得|說明|描述|簡介|筆記|想法|留言/, PIC = /^(?:封面|照片|圖片|相片|圖|插圖|頭像|image|photo|img|pic)$/i;
const ADD = /^[+＋]|新增|加入|加一|建立|添加|^add\b|^new\b/i, SAVE = /存|送出|完成|確定|確認|提交|登錄|寫好|save|submit|done|^ok$/i, LEAVE = /取消|返回|回上|關閉|back|cancel|close/i, ACT = /^(?:開始|下一步|繼續|登入|註冊|分享|匯出|刪除|編輯|借書|預約|購買|結帳|拍照|打卡|查看更多|看更多|更多)/;
const verb = (t) => len(t) <= 8 && (ADD.test(t) || SAVE.test(t) || LEAVE.test(t) || ACT.test(t)), rowsOf = (l, m) => { const out = []; for (const x of [...l].sort((a, b) => mid(a.box).y - mid(b.box).y)) { const r = out.at(-1); if (r && Math.abs(mid(r[0].box).y - mid(x.box).y) < m * 0.7) r.push(x); else out.push([x]); } return out.map((r) => r.sort((a, b) => a.box.x - b.box.x)); };

export function partsOf(screen) {
  const { x: X, y: Y, w: W, h: H } = screen; let lines = screen.lines.map((l) => ({ ...l, raw: l.text, text: clean(l.text) })).filter((l) => l.text && /[\p{L}\p{N}＋+]/u.test(l.text)); const m = median(lines.map((l) => l.box.h)) || H / 40, out = [], used = new Set(), use = (...l) => l.flat().forEach((x) => used.add(x)), free = () => lines.filter((l) => !used.has(l));
  lines.filter((l) => l.box.y < Y + H * 0.05 && /^\d{1,2}[:：]\d{2}/.test(l.text)).forEach((l) => used.add(l));                   // 手機最上面的時間
  const frames = screen.frames, leaf = frames.filter((f) => !frames.some((g) => inside(f, g) && (g.h > m * 1.4 || g.w > m * 3))), textIn = (f) => lines.filter((l) => !used.has(l) && holds(f, l.box)), put = (kind, y, more) => out.push({ kind, y, ...more });
  // 最下面一排短短的字是分頁；電腦畫面的分頁在左邊
  const low = rowsOf(free().filter((l) => mid(l.box).y > Y + H * 0.86), m).at(-1), split = low?.length === 1 && low[0].text.split(/\s+/).length > 1 ? low[0].text.split(/\s+/).map((text) => ({ text })) : low, short = split?.length > 1 && split.length < 7 && split.every((l) => len(l.text) <= 5 && !verb(l.text)), side = W > H * 1.15 ? free().filter((l) => l.box.x + l.box.w < X + W * 0.24) : [];
  if (short) { put('tabs', Y + H, { items: split.map((l) => l.text) }); use(low); frames.filter((f) => low.some((l) => holds(f, l.box))).forEach((f) => used.add(f)); } else if (side.length > 2 && side.length < 10 && free().length > side.length + 1) { put('tabs', Y + H, { items: side.slice(side[0].box.h > side[1].box.h * 1.2 ? 1 : 0).map((l) => l.text) }); if (side[0].box.h > side[1].box.h * 1.2) put('brand', Y, { text: side[0].text }); use(side); }
  // 標題：最上面那一塊裡字最大的
  const head = free().filter((l) => l.box.y < Y + H * 0.24 && !leaf.some((f) => holds(f, l.box) && f.w < W * 0.9) && !FIND.test(l.text) && !/[:：]/.test(l.text) && (!verb(l.text) || l.box.h > m * 1.15)).sort((a, b) => b.box.h - a.box.h || a.box.y - b.box.y)[0]; if (head && len(head.text) < 20) { put('title', head.box.y, { text: head.text }); use(head); }
  // 欄位名在框的上面，或同一排的左邊
  const labelOf = (f) => { const l = free().filter((x) => !leaf.some((g) => holds(g, x.box)) && len(x.text) <= 14), up = l.filter((x) => x.box.y + x.box.h <= f.y + m * 0.6 && f.y - (x.box.y + x.box.h) < m * 1.7 && Math.abs(x.box.x - f.x) < m * 3).sort((a, b) => b.box.y - a.box.y)[0], left = l.filter((x) => x.box.x + x.box.w <= f.x + m && f.x - (x.box.x + x.box.w) < m * 5 && Math.abs(mid(x.box).y - mid(f).y) < m).sort((a, b) => b.box.x - a.box.x)[0], hit = up || left; if (hit) use(hit); return hit?.text.replace(/[*＊:：\s]+$/, '') || ''; };
  const near = (f) => free().some((x) => !leaf.some((g) => holds(g, x.box)) && x.box.y + x.box.h <= f.y + m * 0.6 && f.y - (x.box.y + x.box.h) < m * 1.7 && Math.abs(x.box.x - f.x) < m * 3);
  const cards = [], chips = []; for (const f of leaf.filter((f) => !used.has(f)).sort((a, b) => a.y - b.y || a.x - b.x)) {
    const t = textIn(f), one = t.length === 1 ? t[0] : null, flat = f.h < m * 5.5, wide = f.w > W * 0.34;
    if (!t.length && f.w < m * 2.8 && f.h < m * 2.8) { const next = free().find((l) => Math.abs(mid(l.box).y - mid(f).y) < m && l.box.x > f.x && l.box.x - (f.x + f.w) < m * 3); if (next) { put('tick', f.y, { text: next.text }); use(next); } }
    else if (one && FIND.test(one.text) && flat && wide) { put('search', f.y, { text: one.text }); use(one); }
    else if (one && flat && f.h < m * 2.7 && f.w < W * 0.3 && !verb(one.text) && len(one.text) <= 8) chips.push({ f, l: one });
    else if (one && flat && len(one.text) <= 12 && Math.abs(mid(one.box).x - mid(f).x) < f.w * 0.13 && (verb(one.text) || one.box.x - f.x > m * 1.4)) { put('button', f.y, { text: one.text, main: f.w > W * 0.5 }); use(one); }
    else if (t.length < 2 && flat && wide && !(one && f.w < W * 0.62 && !near(f))) { const label = labelOf(f); put('input', f.y, { label: label || one?.text || '', hint: label && one ? one.text : '' }); use(t); }
    else if (t.length < 2 && !flat && (!one || PIC.test(one.text))) { const label = labelOf(f); if (LONG.test(label)) put('input', f.y, { label, long: true }); else put('image', f.y, { text: label || one?.text || '' }); use(t); }
    else if (one && !flat && labelOf(f)) { put('input', f.y, { label: one.text, long: true }); use(one); }
    else if (t.length > 1) cards.push({ f, t }); else if (one && flat) { put('button', f.y, { text: one.text }); use(one); } else if (one) { put('text', one.box.y, { text: one.text }); use(one); }
  }
  // 一排小膠囊是選項；落單的當成按鈕或文字
  for (const row of rowsOf(chips.map((c) => ({ ...c, box: c.f })), m * 1.4)) { if (row.length > 1) put('options', row[0].f.y, { items: row.map((c) => c.l.text), label: labelOf(row[0].f) }); else put(verb(row[0].l.text) ? 'button' : 'text', row[0].f.y, { text: row[0].l.text }); use(row.map((c) => c.l)); }
  // 幾張差不多大的卡片是同一種東西：有數字的是統計，其他是清單
  const like = cards.filter((c) => Math.abs(c.f.w - cards[0].f.w) < cards[0].f.w * 0.3 && Math.abs(c.f.h - cards[0].f.h) < cards[0].f.h * 0.4), number = (c) => c.t.find((l) => /^[\d,.]+\s*\S{0,2}$/.test(l.text));
  if (like.length > 1 && like.every(number) && like.every((c) => c.t.length < 4)) { put('stats', like[0].f.y, { items: like.map((c) => c.t.find((l) => l !== number(c))?.text || '') }); like.forEach((c) => use(c.t)); } else if (like.length > 1) { const side2 = like.some((c, i) => i && Math.abs(c.f.y - like[i - 1].f.y) < m * 2); put('list', like[0].f.y, { look: side2 ? 'cards' : 'card', items: like.map((c) => ({ title: c.t[0].text, sub: c.t.slice(1).map((l) => l.text).join('・') })) }); like.forEach((c) => use(c.t)); }
  // 剩下的字：打勾的、對齊成欄的、一行一行的、欄位名加冒號的
  for (const l of free()) if (TICK.test(l.raw)) { put('tick', l.box.y, { text: clean(l.raw.replace(TICK, '')) }); use(l); }
  const rows = rowsOf(free(), m), grid = rows.filter((r) => r.length > 1 && r.length === median(rows.filter((x) => x.length > 1).map((x) => x.length))); if (grid.length > 2) { put('table', grid[0][0].box.y, { cols: grid[0].map((l) => l.text), rows: grid.slice(1).map((r) => r.map((l) => l.text)) }); grid.forEach((r) => use(r)); }
  for (const l of free()) { const q = l.text.match(/^(.{1,10}?)\s*[:：]\s*(.*)$/); if (q && !/\d$/.test(q[1])) { put('input', l.box.y, { label: q[1].trim(), value: /^[_＿.…\s]*$/.test(q[2]) ? '' : q[2] }); use(l); } }
  for (const l of free()) if (verb(l.text)) { put('button', l.box.y, { text: l.text }); use(l); }
  const rest = free().filter((l) => len(l.text) < 24).sort((a, b) => a.box.y - b.box.y), runs = []; for (const l of rest) { const r = runs.at(-1), p = r?.at(-1); if (p && Math.abs(p.box.x - l.box.x) < m * 1.2 && l.box.y - p.box.y < m * 6) r.push(l); else runs.push([l]); }
  const list = runs.filter((r) => r.length > 2).sort((a, b) => b.length - a.length)[0]; if (list) { put('list', list[0].box.y, { look: 'plain', items: pairUp(list, m) }); use(list); }
  for (const l of free()) { put(l.box.h > m * 1.35 && len(l.text) < 16 ? 'heading' : 'text', l.box.y, { text: l.text }); use(l); }
  const ticks = out.filter((p) => p.kind === 'tick'); if (ticks.length) out.push({ kind: 'todo', y: ticks[0].y, items: ticks.map((t) => t.text) }); return out.filter((p) => p.kind !== 'tick').sort((a, b) => a.y - b.y);
}
// 大字下面跟一行小字，是同一筆的名稱和說明
function pairUp(l, m) { const small = (i) => l[i + 1] && l[i + 1].box.h < l[i].box.h * 0.88 && l[i + 1].box.y - (l[i].box.y + l[i].box.h) < m * 1.2, twos = l.filter((_, i) => i % 2 === 0 && small(i)).length; if (twos * 2 < l.length - 1) return l.map((x) => ({ title: x.text, sub: '' })); const out = []; for (let i = 0; i < l.length; i++) { const two = small(i); out.push({ title: l[i].text, sub: two ? l[i + 1].text : '' }); if (two) i++; } return out; }

// ---------- 拼成應用 ----------
const ICONS = [[/首頁|主頁|home/i, 'house'], [/設定/, 'settings'], [/我的|個人/, 'circle-user'], [/收藏|喜歡/, 'heart'], [/搜尋/, 'search'], [/統計|報告|分析/, 'chart-pie'], [/日曆|月曆|行程/, 'calendar-days'], [/清單|列表|全部/, 'layout-list'], [/書/, 'book'], [/待辦|任務/, 'list-todo']], iconOf = (s) => ICONS.find(([re]) => re.test(s))?.[1] || 'file-text';
const thingOf = (s) => String(s || '').replace(/^(?:我的|全部的?|所有的?|新增|建立)/, '').replace(/(?:清單|列表|紀錄|記錄|管理|筆記本?|一覽)$/, '').trim();
export function sketchDraft(pictures, { said = '', look = null } = {}) {
  const screens = pictures.flatMap(screensOf).map((s) => partsOf(s)), all = screens.flat(), of = (kind) => all.filter((p) => p.kind === kind), chars = pictures.reduce((n, p) => n + p.lines.reduce((a, l) => a + len(l.text.replace(/\s/g, '')), 0), 0), boxes = pictures.reduce((n, p) => n + noGlyphs(p).frames.length, 0);
  if (!chars && !boxes) throw new Error('圖上讀不到字，也找不到框。換一張清楚一點、光線亮一點的，或直接用說的。'); if (!all.length) throw new Error('圖上的字太少，看不出要做什麼。補一句話說明，或換一張完整一點的。');
  const titles = screens.map((s) => s.find((p) => p.kind === 'title')?.text || ''), name = (/[\p{L}\p{N}]/u.test(said) && nameIn(said)) || of('brand')[0]?.text || titles.find(Boolean) || '照圖做的應用', tabs = of('tabs')[0]?.items || [], odd = [];
  // 欄位：輸入框、選項、表格的表頭，加上使用者另外說的
  const fields = [], byLabel = new Map(); let head = ''; const add = (label, more) => { const text = clean(label || ''), g = (text && guessField(text)) || { id: '', name: text || (fields.length || head ? `欄位 ${fields.length + 2}` : '名稱'), type: 'text' }; if (!head && !more?.type && !fields.length && (!text || /名|標題|品項|項目|題目|主題|title|name/i.test(text))) { head = text || '名稱'; byLabel.set(label, 'title'); return; } if (fields.some((f) => same(f.name, g.name))) return; const f = { ...g, ...more, id: g.id && !fields.some((x) => x.id === g.id) ? g.id : uniqueId('f1', fields.map((x) => x.id)) }; fields.push(f); byLabel.set(label, f.id); };
  const table = of('table')[0]; if (table) { head = table.cols[0]; table.cols.slice(1).forEach((c) => add(c)); }
  of('input').forEach((p) => add(p.label, p.long ? { type: 'longtext' } : null)); of('options').forEach((p) => add(p.label || '分類', { type: 'select', options: options(p.items) })); const pics = of('image').length > 0 && of('input').length > 0; if (pics) add(of('image')[0].text || '照片', { type: 'image' });
  const lists = of('list'), todo = of('todo')[0]; if (lists.some((l) => l.items.some((x) => x.sub)) && !fields.length) add('備註'); if (todo) fields.push({ id: 'ok', name: '完成', type: 'check' }); for (const f of listed(said)) if (!fields.some((x) => same(x.name, f.name))) add(f.name, f);
  if (!head && fields[0]?.type === 'text' && of('input').length) { head = fields[0].name; for (const [k, v] of byLabel) if (v === fields[0].id) byLabel.set(k, 'title'); fields.shift(); }
  const keep = fields.length || lists.length || todo || table || of('button').some((b) => ADD.test(b.text)), thing = thingOf(titles.find((t) => thingOf(t)) || name) || '內容', sub = fields.find((f) => f.type === 'text' || f.type === 'longtext')?.id, rows = [...lists.flatMap((l) => l.items.map((x) => ({ title: x.title, ...(sub && x.sub ? { [sub]: x.sub } : null) }))), ...(todo?.items || []).map((title) => ({ title })), ...(table?.rows || []).map((r) => Object.fromEntries(r.map((v, i) => [i ? byLabel.get(table.cols[i]) : 'title', v]).filter(([k]) => k)))].filter((r) => r.title).slice(0, 40);
  const spec = { format: 'chizu-app/1', name, icon: 'shapes', color: 'cheese', desc: '照著圖片拼的第一版', theme: { id: 'auto' }, nav: { type: 'bottom' }, vars: of('search').length ? [{ id: 'q', name: '搜尋', type: 'text', value: '' }] : [], tables: keep ? [{ id: 'items', name: thing, icon: 'folder', titleName: head || '名稱', fields, rows }] : [], pages: [], dialogs: [], helper: null };
  const ids = screens.map((_, i) => (i ? 'p' + (i + 1) : 'home')), pageOf = (text) => { const i = titles.findIndex((t) => t && same(t, text)); return i >= 0 ? ids[i] : null; };
  screens.forEach((parts, i) => spec.pages.push({ id: ids[i], title: titles[i] || (i ? `第 ${i + 1} 頁` : tabs[0] || '首頁'), icon: iconOf(titles[i] || tabs[i] || '首頁'), header: 'none', children: build(parts, { fields, byLabel, keep, sub, pageOf, odd, title: titles[i] || (i ? '' : name) }) }));
  if (keep) { spec.pages.push({ id: 'one', of: 'items', title: '{{record.title}}', icon: 'file-text', width: 'narrow', children: [el('detail', { table: 'items', record: '{{params.id}}', edit: true }), el('button', { text: '刪掉這一筆', icon: 'trash-2', kind: 'plain' }, css({ align: 'start', mt: 24 }), click({ do: 'delete', table: 'items', id: '{{params.id}}', confirm: '要刪掉這一筆嗎？' }, back))] }); spec.dialogs.push({ id: 'add', title: `新增${thing}`, children: [el('form', { table: 'items', fields: ['title', ...fields.filter((f) => f.type !== 'check').map((f) => f.id)], submit: '存起來' }, on('done', close, tell('記好了')))] }); }
  // 圖上畫了分頁：第一個就是這張圖，其他的先照名字放一頁合理的
  let now = normalizeApp(spec).spec; const base = now, changes = [], first = tabs.findIndex((t) => titles.some((x) => x && same(x, t))), mine = Math.max(0, first); if (tabs.length && !titles[0]) now.pages[0].title = tabs[0];
  tabs.forEach((t, i) => { if (i === mine || pageOf(t) || !now.tables.length || screens.length > i) return; const c = pageChange(now, pageKind(t) || 'note', { title: t }); changes.push({ id: 'c' + (changes.length + 1), ...c }); now = applyOps(now, c.ops).spec; });
  return { said, name: base.name, base, spec: now, changes, template: null, by: 'sketch', look, alts: [], read: { chars, boxes, screens: screens.length, odd: [...new Set(odd)], outline: outline(screens) } };
}
function build(parts, { fields, byLabel, keep, sub, pageOf, odd, title }) {
  const out = [el('heading', { level: 1, text: title || '首頁' }, css({ mt: 16 }))], inputs = parts.filter((p) => ['input', 'options'].includes(p.kind)), save = inputs.length ? parts.find((p) => p.kind === 'button' && SAVE.test(p.text)) || parts.find((p) => p.kind === 'button' && p.main) || parts.find((p) => p.kind === 'button' && ADD.test(p.text)) : null, find = parts.some((p) => p.kind === 'search') ? { search: '{{vars.q}}' } : {}; let formed = false, buttons = [];
  const flush = () => { if (buttons.length) out.push(buttons.length > 1 ? box('row', { gap: 8 }, buttons) : buttons[0]); buttons = []; }, one = click(go('one'));
  for (const p of parts) {
    if (p.kind === 'button') { if (p !== save) { const kind = p.main ? 'primary' : 'soft', b = (more, act) => buttons.push(el('button', { text: p.text.replace(/^[+＋]\s*/, ''), kind, ...more }, act)), page = pageOf(p.text); if (page) b({}, click(to(page))); else if (ADD.test(p.text) && keep) b({ icon: 'plus' }, click(open('add'))); else if (LEAVE.test(p.text)) b({ kind: 'plain' }, click(back)); else { odd.push(p.text); b({}, click(tell(`「${p.text}」還沒設定要做什麼。到編輯器點這顆按鈕，在「動作」接上。`))); } } continue; }
    flush(); if (inputs.includes(p)) { if (!formed) { formed = true; const ids = [...new Set(inputs.map((x) => byLabel.get(x.kind === 'options' ? x.label || '分類' : x.label)).filter(Boolean))], pic = fields.find((f) => f.type === 'image'); out.push(el('form', { table: 'items', fields: ['title', ...ids.filter((x) => x !== 'title'), ...(pic ? [pic.id] : [])], submit: save?.text.replace(/^[+＋]\s*/, '') || '存起來' }, on('done', tell('記好了')))); } }
    else if (p.kind === 'search') out.push(el('search', { placeholder: p.text }, bind('vars.q')));
    else if (p.kind === 'list') out.push(el(p.look === 'cards' ? 'cards' : 'list', { title: '{{item.title}}', ...(sub ? { sub: `{{item.${sub}}}` } : null), ...(p.look === 'card' ? { look: 'card' } : null) }, from('items', find), one));
    else if (p.kind === 'todo') out.push(el('todo', { done: 'ok', title: '{{item.title}}' }, from('items', find))); else if (p.kind === 'table') out.push(el('table', { show: ['title', ...fields.map((f) => f.id)], edit: true }, from('items', find)));
    else if (p.kind === 'stats') out.push(box('grid', { cols: Math.min(3, p.items.length), gap: 8 }, p.items.map((label) => { const done = /完成|已/.test(label) && fields.some((f) => f.id === 'ok'), all = /本|筆|個|部|張|總|全部|共|數|^$/.test(label); return keep && (done || all) ? el('stat', { label: label || '全部' }, from('items', done ? { filter: { ok: true } } : {})) : el('stat', { label, value: '—' }); })));      // 圖上的數字是舉例，不照抄
    else if (p.kind === 'image' && !inputs.length) out.push(el('image', { alt: p.text || '圖片', ratio: '16/9' })); else if (p.kind === 'heading') out.push(el('heading', { level: 3, text: p.text })); else if (p.kind === 'text') out.push(el('text', { text: p.text }));
  }
  flush(); if (keep && !formed && !parts.some((p) => ['list', 'todo', 'table'].includes(p.kind))) out.push(el('list', { title: '{{item.title}}', ...(sub ? { sub: `{{item.${sub}}}` } : null) }, from('items', find), one)); return out;
}
const WORD = { title: '標題', heading: '小標', text: '文字', input: '輸入框', options: '選項', button: '按鈕', search: '搜尋框', list: '清單', todo: '打勾清單', table: '表格', stats: '數字', image: '放圖片的地方', tabs: '分頁', brand: '名稱' };
/** 讀到的東西寫成一段話，使用者按了「交給模型重新設計」才會用到 */
const outline = (screens) => screens.map((s, i) => `畫面 ${i + 1}：\n` + s.map((p) => `- ${WORD[p.kind]}：${p.text || p.label || (p.items || p.cols || []).map((x) => x.title ?? x).join('、') || '（沒有字）'}`).join('\n')).join('\n');
