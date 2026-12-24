// 樣式的名字不能撞。聊天頁會一路留著開過的每一份樣式：兩個畫面用了同一個名字，後開的就把先開的弄歪
// （看過好友的徽章，聊天背景縮成一小塊；開過收藏，討論室在夜間看不清楚字）。單獨開一頁看不出來，所以在這裡擋。
//   node tools/social-test/styles.test.mjs
// 沒過的話：把自己那邊的名字換成有自己前綴的（nt-、fl-…），不要加更重的選擇器去搶。真的是共用的才寫進下面，並說為什麼。
import test from 'node:test'; import assert from 'node:assert/strict'; import fs from 'node:fs'; import path from 'node:path';

const OS = new URL('../../os/', import.meta.url).pathname, DIRS = ['mini', 'social', 'den', 'moments', 'link', 'profile'];
const read = (f) => fs.readFileSync(OS + f, 'utf8'), ls = (d, end) => fs.readdirSync(OS + d).filter((f) => f.endsWith(end)).map((f) => d + '/' + f);

const SHARED = {
  'mi-quick': '小程式共用的快速新增列，專案只多排一個小點', 'mi-todo': '小程式共用的待辦列，共同待辦只管自己的副標', 'ln-lane': '專案看板就是分欄看板，完成那一欄淡一點',
  'mpt-food': '農場餵寵物用的是寵物那一套', 'bd-layer': '參考板和手作台寫的是同一條', md: '文章排版，朋友圈只調長文', 'sk-a': '同一張貼圖，聊天和貼圖包都要能單獨畫',
  c3: '坑單只給一個顏色，裝扮那條只管自己裡面', 'lkc-picking': '聊天多選，紅包那條只管自己的頭', ar: '只在「減少動態」時停掉動畫',
  gkr: '群組頻道就是在調聊天室的頭', 'lk-who': '群組在聊天列表的名字後面加一個點', 'lk-notice': '群組的「有人在問」是聊天通知條的一種', 'lk-sec': '群組資訊裡的清單', 'lp-card': '名片和邀請一起玩長得一樣，差一兩個像素',
  'ad-mid': '加入群組那一頁會先載入加好友', 'dn-plank': '聊天的坑單卡片自己有一整條，比較重', 'al-room': '收藏一次載入全部', 'al-frame': '收藏一次載入全部', 'al-it': '收藏一次載入全部', 'al-pick': '收藏一次載入全部', 'bg-name': '收藏一次載入全部',
};
// 一直都在的，還有只給單獨一頁用的
const BASE = new Set(['social/kit.css', 'social/markdown.css', 'mini/mini.css', 'link/chat.css', 'link/cards.css', 'den/nest-app.css']);

const rules = (f) => [...read(f).replace(/\/\*[\s\S]*?\*\//g, '').replace(/@keyframes[^{]*\{(?:[^{}]*\{[^{}]*\})*[^{}]*\}/g, '').replace(/@(media|supports|container)[^{]*\{/g, '').matchAll(/([^{}]+)\{([^{}]*)\}/g)]
  .filter((r) => r[2].split(';').some((p) => p.trim() && !p.trim().startsWith('--'))) // 只設變數的不算
  .flatMap((r) => r[1].split(/,(?![^(]*\))/).map((x) => x.trim().replace(/^#lkroot\s+/, '')));
const sheets = [...DIRS.flatMap((d) => ls(d, '.css')), 'link.css'].map((f) => [f, rules(f)]);
const meet = (a, b) => !a || !b || a === b; // span.bd 和 div.bd 不會互相影響

test('兩份樣式不能各自當同一個名字的主人', () => {
  const own = {}, bad = [];
  for (const [f, list] of sheets) for (const x of list) { const m = x.match(/^([a-z][a-z0-9]*)?\.([a-zA-Z][\w-]*)/); if (m && !/^(so|wk|wos)(-|$)/.test(m[2]) && !SHARED[m[2]]) ((own[m[2]] ||= {})[f] ||= new Set()).add(m[1] || ''); }
  const kin = (a, b) => { const [x, y] = [a, b].map((f) => (f === 'link.css' ? 'link' : f.split('/')[0])); return x === y && ['den', 'moments', 'profile', 'link'].includes(x); }; // 這幾塊是同一批人一起載入的
  for (const [name, o] of Object.entries(own)) { const l = Object.entries(o); for (let i = 0; i < l.length; i++) for (let j = i + 1; j < l.length; j++) if (!kin(l[i][0], l[j][0]) && [...l[i][1]].some((a) => [...l[j][1]].some((b) => meet(a, b)))) bad.push('.' + name + '：' + l[i][0] + ' 和 ' + l[j][0]); }
  assert.deepEqual(bad, []);
});

test('用到的名字，不能被自己沒載入的樣式直接改到', () => {
  const mods = {}, from = {}, HUB = /(^|\/)(go|apps|host)\.mjs$/;
  for (const f of [...DIRS.flatMap((d) => ls(d, '.mjs')), 'link.js']) {
    const s = read(f), at = (m) => path.posix.join(path.posix.dirname(f), m[1]);
    mods[f] = { needs: [...s.matchAll(/(?:^|[;\s])(?:import|export)\s*(?:[^'"();]*?from\s*)?['"](\.[^'"]+\.mjs)['"]/g)].map(at), late: [...s.matchAll(/import\(\s*['"](\.[^'"]+\.mjs)['"]/g)].map(at), css: [...s.matchAll(/['"]([./\w-]+\.css)['"]/g)].map(at),
      use: [...s.matchAll(/\b(?:h|el)\(\s*'([a-z][a-z0-9]*)?((?:\.[\w-]+)+)'/g)].flatMap((m) => m[2].split('.').filter(Boolean).map((c) => [m[1] || 'div', c])) };
  }
  for (const [f, m] of Object.entries(mods)) if (!HUB.test(f)) for (const x of [...m.needs, ...m.late]) (from[x] ||= new Set()).add(f);
  const down = (f, seen) => { if (seen.has(f) || !mods[f]) return []; seen.add(f); return [...mods[f].css, ...mods[f].needs.flatMap((x) => down(x, seen))]; };
  const up = (f, seen) => [...(from[f] || [])].filter((p) => !seen.has(p) && path.posix.dirname(p) === path.posix.dirname(f)).flatMap((p) => { seen.add(p); return [...down(p, new Set()), ...up(p, seen)]; });
  const plain = {}, bad = new Set();
  for (const [f, list] of sheets) if (!BASE.has(f) && f !== 'link.css') for (const x of list) { const m = x.match(/^([a-z][a-z0-9]*)?\.([a-zA-Z][\w-]*)(::?(?!has\b)[a-z-]+(\([^)]*\))?)*$/); if (m && !SHARED[m[2]]) (plain[m[2]] ||= []).push([f, m[1]]); }
  for (const [f, m] of Object.entries(mods)) { let mine; for (const [tag, c] of m.use) for (const [sheet, t] of plain[c] || []) { if (!meet(t, tag)) continue; mine ||= new Set([...down(f, new Set()), ...up(f, new Set())]); if (!mine.has(sheet)) bad.add(f + ' 的 .' + c + ' 會被 ' + sheet + ' 改到'); } }
  assert.deepEqual([...bad].sort(), []);
});

// --bg 是一整片漸層：寫進陰影、框線、字色，瀏覽器會把那一條整個丟掉（選了哪個顏色看不出來，就是這樣壞的）。要單一顏色用 --solid
test('漸層不能拿來當陰影、框線或字的顏色', () => {
  const all = [...DIRS.flatMap((d) => [...ls(d, '.css'), ...(d === 'profile' ? ls('profile/themes', '.css') : [])]), 'link.css'], bad = [];
  for (const f of all) { const s = read(f).replace(/\/\*[\s\S]*?\*\//g, ''); for (const m of s.matchAll(/[;{\s]((?:box|text)-shadow|outline|outline-color|border[a-z-]*|color|fill|stroke|background-color|caret-color)\s*:([^;}]*var\(--bg\s*[,)][^;}]*)/g)) bad.push(f + ' 第 ' + s.slice(0, m.index).split('\n').length + ' 行 ' + m[1] + ':' + m[2].slice(0, 60)); }
  assert.deepEqual(bad, []);
});
