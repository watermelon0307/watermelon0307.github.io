/* 話題庫（os/topics-data.js）與話題中心（os/chat-topics.js）的資料檢查：不用瀏覽器
   - topics-data.js 是 tools/topics/src/ 最新產生的（node tools/topics/build.mjs --check）
   - 有戀愛／親密字眼的話題一定標了戀愛（沒過 18+ 門檻、學生角色看不到）
   - 沒有簡體字；遊戲四欄齊全；分段至少兩段；深度話題有追問範本；沒有重複的 id */
'use strict';
const fs = require('fs');
const path = require('path');
const vm = require('vm');
const { execFileSync } = require('child_process');

const ROOT = path.join(__dirname, '../..');

module.exports = async function (t) {
  t.section('話題庫：資料檔是最新的');
  let fresh = '';
  try { fresh = execFileSync(process.execPath, [path.join(ROOT, 'tools/topics/build.mjs'), '--check'], { encoding: 'utf8' }); } catch (e) { fresh = 'FAIL ' + (e.stderr || e.message); }
  t.ok(/是最新的/.test(fresh), 'os/topics-data.js 和 tools/topics/src/ 一致：' + fresh.trim().slice(0, 80));

  const win = {};
  vm.runInNewContext(fs.readFileSync(path.join(ROOT, 'os/topics-data.js'), 'utf8'), { window: win });
  const D = win.YWTopicData;
  t.ok(D && Array.isArray(D.items) && D.items.length > 1000, '題庫載得進來（' + (D && D.items.length) + ' 則）');
  if (!D) return;

  t.section('話題庫：分類');
  t.eq(D.cats.map((c) => c.n), ['一般話題', '深度話題', '聊天梗'], '三大類');
  t.eq(D.subs.length, 20, '20 個二級分類');
  const count = D.subs.map(() => 0);
  D.items.forEach((it) => { count[it[0]]++; });
  t.ok(count.every((n) => n > 0), '每個二級分類都有話題', count);

  t.section('話題庫：戀愛向一定要標（18+ 門檻）');
  const src = fs.readFileSync(path.join(ROOT, 'os/chat-topics.js'), 'utf8');
  const m = /var ROMANCE = (\/.+\/);\n/.exec(src);
  t.ok(!!m, 'chat-topics.js 有戀愛字眼的判斷');
  const RE = m ? vm.runInNewContext(m[1]) : /寶寶/;
  const flat = (x) => (Array.isArray(x) ? x.join('\n') : String(x));
  const miss = D.items.filter((it) => !(it[1] & 1) && RE.test(flat(it[2])));
  t.eq(miss.map((it) => flat(it[2]).slice(0, 20)), [], '有戀愛字眼的話題全部標了戀愛');
  const r = D.items.filter((it) => it[1] & 1).length;
  t.ok(r / D.items.length < 0.3, '大部分話題是友情／一般向（戀愛向 ' + r + ' 則，' + Math.round(r / D.items.length * 100) + '%）');
  const deepOrGen = D.items.filter((it) => D.subs[it[0]].c !== 'meme');
  t.ok(deepOrGen.filter((it) => it[1] & 1).length / deepOrGen.length < 0.05, '一般、深度話題的戀愛向不到 5%');

  t.section('話題庫：格式');
  const HANS = /[们这说时会么个来为对没还进过发点问样经开关头动现让认识应该谁吗觉见听写读买卖钱车门马鸟鱼东华国长书学习爱欢恋诉记忆梦话语谈题岁边远运选连达迟饭饮馆汤鸡烧汉尝试乐戏剧电视脑网络机号码页图软键盘双单钟报纸杂组织团员务处级别际难标备实践证据确态]/;
  t.eq(D.items.filter((it) => HANS.test(flat(it[2]))).map((it) => flat(it[2]).slice(0, 20)), [], '沒有簡體字');
  const games = D.items.filter((it) => it[1] & 8);
  t.ok(games.length > 0 && games.every((it) => Array.isArray(it[2]) && it[2].length === 4 && it[2].every((x) => String(x).trim())), '小遊戲都有：名字、開場規則、勝負條件、結束的話（' + games.length + ' 則）');
  const multi = D.items.filter((it) => it[1] & 4);
  t.ok(multi.length > 0 && multi.every((it) => Array.isArray(it[2]) && it[2].length >= 2 && it[2].every((x) => !/[①②③④⑤⑥⑦⑧⑨⑩]/.test(x))), '分開傳的梗都拆成兩則以上、每則不含圈號（' + multi.length + ' 則）');
  const chainI = D.subs.findIndex((s) => s.id === 'chain');
  t.ok(D.items.filter((it) => it[0] === chainI).every((it) => it[1] & 4), '「多輪連環套路」每則都分段');
  const gameI = D.subs.findIndex((s) => s.id === 'game');
  t.ok(D.items.filter((it) => it[0] === gameI).every((it) => it[1] & 8), '「聊天小遊戲」每則都是遊戲格式');
  D.subs.filter((s) => s.c === 'deep').forEach((s) => { const fu = (D.fu && D.fu[s.id]) || []; t.ok(fu.length >= 10 && fu.some((x) => x.indexOf('{q}') >= 0), s.n + '：有追問範本（' + fu.length + ' 則，含引用 TA 回答的）'); });
  t.eq(D.items.filter((it) => /\{(?!name\})[a-z]+\}/.test(flat(it[2]))).length, 0, '話題裡只用 {name} 這個代號');

  t.section('話題庫：沒有重複（和 chat-topics.js 用同一套 id）');
  const fnv = (s) => { let h = 0x811c9dc5; for (let i = 0; i < s.length; i++) { h ^= s.charCodeAt(i); h = Math.imul(h, 0x01000193) >>> 0; } return h.toString(36); };
  const ids = D.items.map((it) => 'b' + fnv(D.subs[it[0]].id + '|' + JSON.stringify(it[2])));
  t.eq(ids.length - new Set(ids).size, 0, '每則話題的 id 都不一樣（收藏、隱藏才不會搞混）');
  const norm = (s) => String(s).replace(/[\s，。！？、；：「」『』（）()…～~,.!?;:'"“”‘’—\-·・]/g, '');
  const keys = D.items.map((it) => norm(flat(it[2])));
  t.eq(keys.length - new Set(keys).size, 0, '沒有內容一樣的話題');
};
