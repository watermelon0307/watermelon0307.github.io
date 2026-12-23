// 作品對照表的資料檢查：格式、重複、別名撞名、系列代號。有問題就列出是哪一行。
//   node tools/den-test/works-data.test.mjs           通過就印統計
//   node tools/den-test/works-data.test.mjs --write   加了新作品：登記新的編號
import { strict as assert } from 'node:assert';
import { existsSync, readFileSync, writeFileSync } from 'node:fs';
import { CATS } from '../../os/den/kinds.mjs';
import { norm } from '../../os/den/works.mjs';
const file = new URL('../../os/den/data/works.json', import.meta.url), raw = readFileSync(file, 'utf8'), list = JSON.parse(raw), bad = [], say = (r, m) => bad.push((r?.[0] || '?') + '　' + (r?.[1] || '') + '：' + m);
const cats = new Map(CATS.map((c) => [c[0], c[2]])), now = new Date().getFullYear() + 1, ids = new Set(), byTitle = new Map(), byName = new Map(), series = new Map();
for (const r of list) {
  if (!Array.isArray(r) || r.length !== 9) { say(r, '要有九格'); continue; } const [id, zh, ja, en, alt, kind, topic, year, sr] = r, [cat, sub] = String(kind).split('/');
  if (!/^[a-z0-9][a-z0-9-]{0,47}$/.test(id)) say(r, '編號只能用小寫英數和 -'); if (ids.has(id)) say(r, '編號重複'); ids.add(id);
  if (![zh, ja, en, topic, sr].every((x) => typeof x === 'string') || !Array.isArray(alt) || !alt.every((x) => typeof x === 'string' && x.trim())) say(r, '格式不對');
  if (!zh.trim() || !norm(zh)) say(r, '沒有名稱'); for (const x of [zh, ja, en, ...alt]) { if (x !== x.trim() || /\s{2,}|[\u0000-\u001f\u200b\ufeff<>]/.test(x)) say(r, '名稱有多餘的空白或怪字：' + JSON.stringify(x)); if (x.length > 90) say(r, '名稱太長（不能放簡介）'); }
  if (!cats.has(cat)) say(r, '沒有這個大類 ' + cat); else if (sub && !cats.get(cat).includes(sub)) say(r, '沒有這個小類 ' + sub);
  if (!Number.isInteger(year) || (year !== 0 && (year < 1800 || year > now))) say(r, '年份不對（不確定要寫 0）'); if (topic.length > 12) say(r, '題材太長'); if (/[。！？]$/.test(topic)) say(r, '題材不能寫成句子');
  const own = [zh, ja, en, ...alt].map(norm).filter(Boolean); if (new Set(alt.map(norm)).size !== alt.length) say(r, '別名自己重複'); if (alt.some((a) => norm(a) === norm(zh))) say(r, '別名和名稱一樣');
  const k = cat + '|' + norm(zh); if (byTitle.has(k)) say(r, '和 ' + byTitle.get(k) + ' 同名同類'); byTitle.set(k, id);
  for (const n of new Set(own)) { const q = cat + '|' + n; if (byName.has(q) && byName.get(q)[0] !== id) { const o = byName.get(q); say(r, '「' + n + '」和 ' + o[0] + '（' + o[1] + '）撞名'); } else byName.set(q, r); }
  for (const n of alt.map(norm)) if (n.length === 1) say(r, '一個字的別名太容易認錯：' + n);
  if (sr) { if (!/^[a-z0-9][a-z0-9-]{0,31}$/.test(sr)) say(r, '系列代號只能用小寫英數和 -'); series.set(sr, [...(series.get(sr) || []), r]); }
}
// 平常講話會用到的詞不能當名字或別名（「日常」「魔女」「我」…要認書名號或前後文，由 parse.mjs 的 PLAIN 管）
const plain = readFileSync(new URL('../../os/den/parse.mjs', import.meta.url), 'utf8').match(/const PLAIN = new Set\(\[?([\s\S]*?)\)/)?.[1] || ''; for (const r of list) for (const a of r[4]) if (/^(動畫|漫畫|遊戲|小說|電影|作品|新番|老番|第一季|第二季|劇場版|主角|結局|朋友|老師|今天|好看|推薦)$/.test(a)) say(r, '別名是平常的字：' + a);
assert.ok(plain, '找不到 parse.mjs 的 PLAIN');
const alone = [...series].filter(([, l]) => l.length < 2).map(([s, l]) => s + '（' + l[0][1] + '）'); if (alone.length) console.log('  系列只有一部：' + alone.join('、'));
// 編號會存進使用者的坑單：只能新增，不能改名或刪除。登記在 works-ids.txt，加了新作品跑一次 --write
const LOCK = new URL('./works-ids.txt', import.meta.url), old = existsSync(LOCK) ? readFileSync(LOCK, 'utf8').split('\n').filter(Boolean) : [], lost = old.filter((id) => !ids.has(id)), fresh = [...ids].filter((id) => !old.includes(id));
if (lost.length) bad.push('這些編號不見了，使用者的坑單會對不上：' + lost.join('、'));
if (process.argv.includes('--write')) { if (!lost.length) writeFileSync(LOCK, [...ids].sort().join('\n') + '\n'); } else if (fresh.length) bad.push('新編號還沒登記（node tools/den-test/works-data.test.mjs --write）：' + fresh.slice(0, 20).join('、') + (fresh.length > 20 ? ' 等 ' + fresh.length + ' 個' : ''));
if (bad.length) console.log(bad.join('\n')); assert.equal(bad.length, 0, bad.length + ' 處要改'); assert.ok(list.length >= 1500, '少於 1500 部');
const n = {}; for (const r of list) { const c = r[5].split('/')[0]; n[c] = (n[c] || 0) + 1; }
console.log('✓ ' + list.length + ' 部、' + series.size + ' 個系列、' + list.filter((r) => !r[7]).length + ' 部年份留空；' + CATS.map((c) => c[1] + ' ' + (n[c[0]] || 0)).join('・'));
