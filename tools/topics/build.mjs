#!/usr/bin/env node
// 話題庫：tools/topics/src/*.txt → os/topics-data.js（格式見 tools/topics/FORMAT.md）
//   node tools/topics/build.mjs           產生
//   node tools/topics/build.mjs --check   只檢查 os/topics-data.js 是不是最新（不寫檔）
// 會擋下：簡體字、遊戲欄位不齊、多段只有一段、太長、重複（重複的只留第一則）。
// 戀愛／親密的字眼沒標 [r] 的會自動補上（寧可多藏，不讓學生角色看到）。
import { readFileSync, writeFileSync, readdirSync, existsSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { createHash } from 'node:crypto';

const HERE = dirname(fileURLToPath(import.meta.url));
const ROOT = join(HERE, '..', '..');
const SRC = join(HERE, 'src');
const OUT = join(ROOT, 'os', 'topics-data.js');
const CHECK = process.argv.includes('--check');

export const CATS = [
  { id: 'gen', n: '一般話題', en: 'DAILY TOPICS', d: '日常聊天、消除冷場、認識角色、分享生活' },
  { id: 'deep', n: '深度話題', en: 'DEEP TOPICS', d: '世界觀、價值觀、人生經歷、內在性格與哲學' },
  { id: 'meme', n: '聊天梗', en: 'CHAT MEMES', d: '迷因、整蠱文案、反轉套路與聊天小遊戲' },
];
export const SUBS = [
  { id: 'daily', c: 'gen', n: '日常生活', plan: 200 },
  { id: 'hobby', c: 'gen', n: '興趣愛好', plan: 200 },
  { id: 'food', c: 'gen', n: '美食與旅行', plan: 150 },
  { id: 'child', c: 'gen', n: '童年與回憶', plan: 150 },
  { id: 'fun', c: 'gen', n: '娛樂與遊戲', plan: 200 },
  { id: 'future', c: 'gen', n: '未來與夢想', plan: 100 },
  { id: 'life', c: 'deep', n: '人生與哲學', plan: 200 },
  { id: 'emo', c: 'deep', n: '情感與人際關係', plan: 200 },
  { id: 'psy', c: 'deep', n: '心理與人格', plan: 200 },
  { id: 'ai', c: 'deep', n: 'AI與自我意識', plan: 200 },
  { id: 'moral', c: 'deep', n: '道德與價值觀', plan: 100 },
  { id: 'world', c: 'deep', n: '世界觀與假設', plan: 100 },
  { id: 'abs', c: 'meme', n: '沙雕與抽象文學', plan: 500 },
  { id: 'rev', c: 'meme', n: '反轉與廢話文學', plan: 400 },
  { id: 'prank', c: 'meme', n: '整蠱與奇怪通知', plan: 300 },
  { id: 'chain', c: 'meme', n: '多輪連環套路', plan: 300 },
  { id: 'quiz', c: 'meme', n: '趣味問卷與測驗', plan: 300 },
  { id: 'meta', c: 'meme', n: 'META幻想', plan: 200 },
  { id: 'kao', c: 'meme', n: '顏文字與可愛文學', plan: 300 },
  { id: 'game', c: 'meme', n: '聊天小遊戲', plan: 200 },
];
// 旗標位元（os/chat-topics.js 用同一套）
export const F = { r: 1, f: 2, multi: 4, game: 8, deep: 16 };
const TIMES = ['morning', 'noon', 'evening', 'night', 'late'];
const FESTS = ['xmas', 'newyear', 'lunar', 'valentine', 'midautumn', 'halloween', 'dragon', 'qixi'];
// 戀愛／親密的字眼：沒標 [r] 也當成 [r]
export const ROMANCE = /寶寶|寶貝|老公|老婆|親愛的|男朋友|女朋友|男友|女友|戀愛|戀人|告白|表白|曖昧|交往|約會|結婚|嫁給|嫁你|娶你|求婚|親親|親嘴|接吻|親你|吻你|抱著睡|一起睡|吃醋|情侶|官宣|心動|撩|追求|追我|追你|喜歡你(?![的推說做講選畫寫用這那穿家剛])|愛你|我愛|佔有慾|占有慾|對象/;
// 常見的簡體字（繁體裡不會單獨出現的那一邊）
const HANS = /[们这说时会么个来为对没还进过发点问样经开关头动现让认识应该谁吗觉见听写读买卖钱车门马鸟鱼东华国长书学习爱欢恋诉记忆梦话语谈题岁边远运选连达迟饭饮馆汤鸡烧汉尝试乐戏剧电视脑网络机号码页图软键盘双单钟报纸杂组织团员务处级别际难标备实践证据确态]/;

const PARTS = /[①②③④⑤⑥⑦⑧⑨⑩]/;
const MAX = { gen: 120, deep: 160, meme: 1200 };

const norm = (s) => String(s).replace(/[\s，。！？、；：「」『』（）()…～~,.!?;:'"“”‘’—\-·・\\n]/g, '').toLowerCase();

function parse() {
  const subIdx = Object.fromEntries(SUBS.map((s, i) => [s.id, i]));
  const items = [], fu = {}, errs = [], warns = [], seen = new Map();
  const files = readdirSync(SRC).filter((f) => f.endsWith('.txt')).sort();
  let autoR = 0;
  for (const f of files) {
    const base = f.replace(/\.txt$/, '');
    const lines = readFileSync(join(SRC, f), 'utf8').split(/\r?\n/);
    lines.forEach((raw, ln) => {
      let line = raw.trim();
      if (!line || line.startsWith('#')) return;
      const where = f + ':' + (ln + 1);
      let sub = base;
      const m = /^([a-z]+)@/.exec(line);
      if (m) { sub = m[1]; line = line.slice(m[0].length); }
      if (!(sub in subIdx)) { errs.push(where + ' 不認得的分類「' + sub + '」'); return; }
      const S = SUBS[subIdx[sub]];
      if (HANS.test(line)) { errs.push(where + ' 有簡體字「' + line.match(HANS)[0] + '」：' + line.slice(0, 40)); return; }
      if (line.startsWith('>')) {
        const t = line.slice(1).trim();
        if (S.c !== 'deep') { errs.push(where + ' 追問只能放在深度話題'); return; }
        (fu[sub] = fu[sub] || []).push(t);
        return;
      }
      let b = 0, tm = '', fest = '';
      for (;;) {
        const g = /^\[([a-z]+)(?::([a-z]+))?\]\s*/.exec(line);
        if (!g) break;
        line = line.slice(g[0].length);
        if (g[1] === 'r') b |= F.r;
        else if (g[1] === 'f') b |= F.f;
        else if (g[1] === 't' && TIMES.includes(g[2])) tm = g[2];
        else if (g[1] === 'fest' && FESTS.includes(g[2])) fest = g[2];
        else { errs.push(where + ' 不認得的旗標 ' + g[0].trim()); return; }
      }
      line = line.replace(/\\n/g, '\n');
      let text;
      if (sub === 'game') {
        const cols = line.split('｜').map((x) => x.trim());
        if (cols.length !== 4 || cols.some((x) => !x)) { errs.push(where + ' 遊戲要四欄（名字｜開場｜勝負｜結束）'); return; }
        text = cols; b |= F.game;
      } else if (PARTS.test(line) && /②/.test(line)) {
        const parts = line.split(PARTS).map((x) => x.trim()).filter(Boolean);
        if (parts.length < 2) { errs.push(where + ' 多段訊息只有一段'); return; }
        text = parts; b |= F.multi;
      } else {
        if (sub === 'chain') { errs.push(where + ' 連環套路每則都要有 ①②'); return; }
        text = line.replace(PARTS, '').trim();
        if (S.c === 'deep') b |= F.deep;
      }
      const flat = Array.isArray(text) ? text.join('\n') : text;
      if (flat.length > MAX[S.c]) warns.push(where + ' 偏長（' + flat.length + ' 字）');
      if (flat.length < 4) { errs.push(where + ' 太短'); return; }
      if (!(b & F.r) && ROMANCE.test(flat)) { b |= F.r; autoR++; }
      const key = norm(sub === 'game' ? text[0] + text[1] : flat);
      if (seen.has(key)) { warns.push(where + ' 和 ' + seen.get(key) + ' 重複，略過'); return; }
      seen.set(key, where);
      const it = [subIdx[sub], b, text];
      if (tm || fest) it.push(tm, fest);
      items.push(it);
    });
  }
  return { items, fu, errs, warns, autoR };
}

const { items, fu, errs, warns, autoR } = parse();
if (warns.length) console.log('提醒（' + warns.length + '）：\n  ' + warns.slice(0, 40).join('\n  ') + (warns.length > 40 ? '\n  …' : ''));
if (errs.length) { console.error('錯誤（' + errs.length + '）：\n  ' + errs.slice(0, 60).join('\n  ')); process.exit(1); }

const count = SUBS.map(() => 0), rc = SUBS.map(() => 0);
items.forEach((it) => { count[it[0]]++; if (it[1] & F.r) rc[it[0]]++; });
const body = JSON.stringify({ cats: CATS, subs: SUBS.map((s, i) => Object.assign({}, s, { n0: count[i] })), fu, items });
const v = createHash('sha256').update(body).digest('hex').slice(0, 10);
const out = '/* 話題庫（自動產生，不要手改）：node tools/topics/build.mjs，原始檔在 tools/topics/src/，格式見 tools/topics/FORMAT.md\n'
  + '   items：[分類序號, 旗標（1 戀愛 2 虛構 4 多段 8 遊戲 16 深度）, 文字｜多段陣列｜遊戲四欄, 時段?, 節日?] */\n'
  + 'window.YWTopicData = ' + JSON.stringify({ v }).slice(0, -1) + ',' + body.slice(1) + ';\n';

if (CHECK) {
  const cur = existsSync(OUT) ? readFileSync(OUT, 'utf8') : '';
  if (cur !== out) { console.error('os/topics-data.js 不是最新：請跑 node tools/topics/build.mjs'); process.exit(1); }
  console.log('os/topics-data.js 是最新的（' + items.length + ' 則）');
  process.exit(0);
}
writeFileSync(OUT, out);
console.log('寫入 os/topics-data.js：' + items.length + ' 則，' + (out.length / 1024).toFixed(0) + ' KB（字元），版本 ' + v + '，自動補 [r] ' + autoR + ' 則');
SUBS.forEach((s, i) => console.log('  ' + s.n.padEnd(8, '　') + ' ' + String(count[i]).padStart(4) + ' / ' + s.plan + (rc[i] ? '  （戀愛 ' + rc[i] + '）' : '') + (fu[s.id] ? '  追問 ' + fu[s.id].length : '')));
console.log('  合計 ' + items.length + ' / ' + SUBS.reduce((a, s) => a + s.plan, 0));
