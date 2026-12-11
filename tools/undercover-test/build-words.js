#!/usr/bin/env node
/* 誰是臥底：把詞組 JSON 合併進 os/undercover-words.js 的 DATA 段（/*DATA*\/ … /*END*\/）
 *   node tools/undercover-test/build-words.js <放 JSON 的資料夾> [--dry]
 * 每個 JSON：{ cat, pairs:[{ a, b, lv, t, s:[…], ca:[…], cb:[…] }] }
 * 規則（和 run.js 的檢查一樣）：兩個詞不同；提示不能含有任一個詞本身或詞裡任何連續兩個字；同一組詞（不分 A／B 順序）只收一次。
 * 檔案裡原本就有、但 JSON 沒有的詞組會保留（例如使用者企劃裡的範例）。
 */
'use strict';
const fs = require('fs');
const path = require('path');

const FILE = path.join(__dirname, '..', '..', 'os', 'undercover-words.js');
const dir = process.argv[2];
const dry = process.argv.includes('--dry');
if (!dir) { console.error('用法：node build-words.js <資料夾> [--dry]'); process.exit(1); }

const src = fs.readFileSync(FILE, 'utf8');
const A = src.indexOf('/*DATA*/'), B = src.indexOf('/*END*/');
if (A < 0 || B < A) { console.error('找不到 /*DATA*/ … /*END*/'); process.exit(1); }
delete require.cache[require.resolve(FILE)];
const WD = require(FILE);
const CATS = WD.CATS.map((c) => c.key);

const key = (a, b) => (a < b ? a + '|' + b : b + '|' + a);
const bigrams = (w) => { const out = []; w = String(w); if (w.length < 2) return [w]; for (let i = 0; i < w.length - 1; i++) out.push(w.slice(i, i + 2)); return out; };
function leak(clue, words) {
  for (const w of words) {
    if (!w) continue;
    if (clue.includes(w)) return w;
    for (const g of bigrams(w)) { if (/^[A-Za-z0-9]+$/.test(g)) continue; if (clue.includes(g)) return g; }
  }
  return '';
}
const clean = (arr) => (Array.isArray(arr) ? arr : []).map((x) => String(x || '').trim()).filter(Boolean);

const problems = [];
function check(p, where) {
  const a = String(p.a || '').trim(), b = String(p.b || '').trim();
  if (!a || !b || a === b) { problems.push(where + '：詞不完整或兩個詞一樣'); return null; }
  const lv = Math.max(1, Math.min(4, +p.lv || 2));
  const s = clean(p.s), ca = clean(p.ca), cb = clean(p.cb);
  const bad = [];
  s.forEach((c) => { const l = leak(c, [a, b]); if (l) bad.push('共通「' + c + '」含「' + l + '」'); });
  ca.forEach((c) => { const l = leak(c, [a, b]); if (l) bad.push(a + '「' + c + '」含「' + l + '」'); });
  cb.forEach((c) => { const l = leak(c, [a, b]); if (l) bad.push(b + '「' + c + '」含「' + l + '」'); });
  if (bad.length) { problems.push(where + ' ' + a + '／' + b + '：' + bad.join('；')); return null; }
  return [a, b, lv, String(p.t || '').trim(), s, ca, cb];
}

// 1. 新的 JSON
const byCat = {}; CATS.forEach((c) => (byCat[c] = []));
const seen = {};
let added = 0;
const files = fs.readdirSync(dir).filter((f) => f.endsWith('.json')).sort();
for (const f of files) {
  let j;
  try { j = JSON.parse(fs.readFileSync(path.join(dir, f), 'utf8')); } catch (e) { problems.push(f + '：JSON 讀不了（' + e.message + '）'); continue; }
  const cat = j.cat || path.basename(f, '.json');
  if (!byCat[cat]) { problems.push(f + '：不認識的類別 ' + cat); continue; }
  (j.pairs || []).forEach((p, i) => {
    const row = check(p, f + '#' + i); if (!row) return;
    const k = key(row[0], row[1]); if (seen[k]) return;
    seen[k] = cat; byCat[cat].push(row); added++;
  });
}
// 2. 原本檔案裡的（JSON 沒有的才留）
let kept = 0;
WD.all().forEach((p) => {
  const k = key(p.a, p.b); if (seen[k]) return;
  const row = check(p, '原有'); if (!row || !byCat[p.cat]) return;
  seen[k] = p.cat; byCat[p.cat].push(row); kept++;
});

// 3. 寫回去
const q = (s) => JSON.stringify(s);
const arr = (a) => '[' + a.map(q).join(', ') + ']';
let out = '/*DATA*/\n  var DATA = {\n';
const cats = CATS.filter((c) => byCat[c].length);
cats.forEach((c, ci) => {
  out += '    ' + c + ': [\n';
  byCat[c].forEach((r, i) => { out += '      [' + q(r[0]) + ', ' + q(r[1]) + ', ' + r[2] + ', ' + q(r[3]) + ', ' + arr(r[4]) + ', ' + arr(r[5]) + ', ' + arr(r[6]) + ']' + (i < byCat[c].length - 1 ? ',' : '') + '\n'; });
  out += '    ]' + (ci < cats.length - 1 ? ',' : '') + '\n';
});
out += '  };\n  ';
const next = src.slice(0, A) + out + src.slice(B);

const lvCount = {}; let total = 0;
CATS.forEach((c) => { const L = [0, 0, 0, 0]; byCat[c].forEach((r) => L[r[2] - 1]++); lvCount[c] = byCat[c].length + '（' + L.join('/') + '）'; total += byCat[c].length; });
console.log('JSON 新增', added, '組；保留原有', kept, '組；合計', total, '組');
console.log(Object.keys(lvCount).map((c) => c + ' ' + lvCount[c]).join('\n'));
if (problems.length) { console.log('\n略過的詞組（' + problems.length + '）：\n' + problems.slice(0, 80).join('\n')); }
if (!dry) { fs.writeFileSync(FILE, next); console.log('\n已寫入', path.relative(process.cwd(), FILE), Math.round(next.length / 1024) + ' KB'); }
