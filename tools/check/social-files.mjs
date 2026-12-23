#!/usr/bin/env node
/* 真人好友系統的離線清單。
   好友、聊天室小程式、自我介紹卡、坑單、朋友圈的程式拆成很多小檔，大多點到才載入，手抄清單一定會漏。
   這支從頁面一路找 import、樣式與素材，把 sw.js 裡 social-files:start 到 social-files:end 那一段寫出來：
     node tools/check/social-files.mjs            檢查 sw.js 跟現在的檔案一致（CI；有新檔案沒列進去就失敗）
     node tools/check/social-files.mjs --write    重寫那一段（新增、刪除、改 import 之後跑一次）
     node tools/check/social-files.mjs --lost     另外列出程式裡提到、但檔案不存在的
   SOCIAL_PAGES  打開頁面就要的檔案。用過那一頁，換版時整組留著
   SOCIAL_VIEWS  點到才載入的畫面，一組一個，第一個檔案是入口。用過哪個就留哪個，不替沒用過的下載
   SOCIAL_FILES  上面兩份裡，sw.js 其他地方還沒列過的檔案 */
import { readFileSync, writeFileSync, existsSync, readdirSync } from 'node:fs';
import { join, dirname, normalize } from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';
import vm from 'node:vm';

const ROOT = join(dirname(fileURLToPath(import.meta.url)), '..', '..');
const PAGES = ['os/Link.html', 'os/Social.html', 'os/Profile.html', 'os/Mini.html'];
const OURS = /^os\/(?:social|mini|link|profile|den|moments)\//;                       // 這幾個資料夾的程式都要在清單裡
const EAGER = new Set(['os/link.js', 'os/link/ext.mjs', 'os/moments/boot.js']);        // 這些檔案的 import() 一打開就跑，等於馬上要用
const START = '// social-files:start', END = '// social-files:end';

const text = new Map();
const read = (p) => { if (!text.has(p)) text.set(p, existsSync(join(ROOT, p)) ? readFileSync(join(ROOT, p), 'utf8') : null); return text.get(p); };
// 只拿掉整行的註解：網址裡的 // 不能動
const code = (s) => s.replace(/\/\*[\s\S]*?\*\//g, (m) => /['"`]/.test(m) && m.length < 8 ? m : ' ').split('\n').filter((l) => !/^\s*\/\//.test(l)).join('\n');
const at = (from, ref, base) => normalize(join(base ?? dirname(from), ref.split(/[?#]/)[0])).replace(/\\/g, '/');
const lost = [];

/** 一個檔案要的東西：now＝載入它就會跟著載，later＝點到才載 */
function refs(file) {
  const s = read(file), now = [], later = []; if (s == null) return { now, later };
  const push = (into, ref, base) => { if (/^(?:data:|https?:|node:|#|blob:|\/)/.test(ref) || /[${}]/.test(ref)) return; const p = at(file, ref, base); if (existsSync(join(ROOT, p)) && /\.[a-z0-9]+$/i.test(p)) into.push(p); else lost.push(file + ' → ' + p); };
  if (/\.html$/.test(file)) { for (const m of s.matchAll(/<(?:link|script)\b[^>]*?\b(?:src|href)="([^"]+)"/g)) push(now, m[1]); return { now, later }; }
  if (/\.css$/.test(file)) { for (const m of s.replace(/\/\*[\s\S]*?\*\//g, '').matchAll(/url\(\s*["']?([^"')]+)["']?\s*\)|@import\s+["']([^"']+)["']/g)) push(now, m[1] || m[2]); return { now, later }; }
  if (!/\.m?js$/.test(file)) return { now, later };
  const c = code(s), live = EAGER.has(file) ? now : later;
  for (const m of c.matchAll(/(?:^|[\s;}])(?:import|export)\s*(?:[\w$*{][^'"`;]*?\sfrom\s*|[{*][^'"`;]*?from\s*)['"]([^'"]+)['"]/g)) push(now, m[1]);
  for (const m of c.matchAll(/(?:^|[\s;}])import\s*['"]([^'"]+)['"]/g)) push(now, m[1]);
  for (const m of c.matchAll(/\bimport\(\s*['"]([^'"]+)['"]\s*\)/g)) push(live, m[1]);
  for (const m of c.matchAll(/\bimport\(\s*new URL\(\s*['"]([^'"]+)['"]\s*,\s*document\.baseURI/g)) push(live, m[1], 'os');
  for (const m of c.matchAll(/\blazy\(\s*['"]([^'"]+\.m?js)['"]/g)) push(live, m[1]);
  // new URL('./data/' + 名字 + '.json', import.meta.url)：那個資料夾裡同副檔名的全部
  for (const m of c.matchAll(/new URL\(\s*['"](\.{1,2}\/[\w./-]*\/)['"]\s*\+[^,)]*\+\s*['"](\.[a-z0-9]{2,5})['"]\s*,\s*import\.meta\.url/g)) { const dir = at(file, m[1]); if (existsSync(join(ROOT, dir))) for (const f of readdirSync(join(ROOT, dir))) if (f.endsWith(m[2])) now.push(join(dir, f).replace(/\\/g, '/')); }
  // 舊寫法：link.href = 'moments/nest.css'（相對於 os/ 裡的頁面）
  for (const m of c.matchAll(/\.(?:href|src)\s*=\s*['"]([\w./-]+\.(?:css|m?js|json|svg|webp|png))['"]/g)) if (existsSync(join(ROOT, 'os', m[1]))) now.push(at(file, m[1], 'os'));
  for (const m of c.matchAll(/\bcss\(\s*import\.meta\.url\s*,\s*['"]([^'"]+)['"]/g)) push(now, m[1]);
  for (const m of c.matchAll(/new URL\(\s*['"]([^'"]+\.[a-z0-9]{2,5})['"]\s*,\s*import\.meta\.url\s*\)/g)) push(now, m[1]);
  return { now, later };
}
/** 從這些檔案出發，馬上要用的全部（later 另外收集） */
function closure(entries, later = new Set()) {
  const seen = new Set(), todo = [...entries];
  while (todo.length) { const f = todo.shift(); if (seen.has(f)) continue; seen.add(f); const r = refs(f); for (const p of r.now) if (!seen.has(p)) todo.push(p); for (const p of r.later) later.add(p); }
  return [...seen];
}
// sw.js 自己列過的（把這一段當空的來算）
function listed(sw) {
  const a = sw.indexOf(START), b = sw.indexOf(END); if (a < 0 || b < a) throw Error('sw.js 裡找不到 ' + START + ' … ' + END);
  const bare = sw.slice(0, a) + 'const SOCIAL_PAGES=[],SOCIAL_VIEWS=[],SOCIAL_FILES=[];' + sw.slice(b);
  const scope = 'https://warmth.test/', self = { registration: { scope }, addEventListener() {}, location: new URL(scope), navigator: {} };
  const out = vm.runInNewContext(bare + '\n;({REOPEN,SHELL_LIST,WARM_LIST})', { self, caches: {}, fetch() {}, URL, Response, AbortController, setTimeout, clearTimeout });
  const cut = (l) => new Set(Array.from(l, (u) => u.slice(scope.length)));
  // 換版一定會帶的、和閒下來就會整批存的共用檔（字型、共用樣式），不用每一組再列一次
  return { kept: new Set([...cut(out.REOPEN), ...cut(out.WARM_LIST)]), shell: cut(out.SHELL_LIST) };
}

/** 現在的檔案應該長成的清單 */
export function scan(sw = readFileSync(join(ROOT, 'sw.js'), 'utf8')) {
  const L = listed(sw), later = new Set();
  const pages = PAGES.map((p) => closure([p], later).filter((f) => f === p || !L.kept.has(f)));
  // 別的頁面（聊天首頁、朋友圈…）也會點到才載入這裡的畫面
  const outside = [...readdirSync(ROOT).filter((f) => /\.js$/.test(f) && f !== 'index.app.js' && f !== 'sw.js'), ...readdirSync(join(ROOT, 'os')).filter((f) => /\.(?:js|mjs|html)$/.test(f)).map((f) => 'os/' + f)].filter((f) => !pages.some((p) => p.includes(f)));
  for (const f of outside) { const s = read(f); if (!s || !/(?:social|mini|link|profile|den|moments)\/[\w./-]+\.m?js/.test(s)) continue; const r = refs(f); for (const p of [...r.now, ...r.later]) if (OURS.test(p)) later.add(p); if (/\.html$/.test(f)) for (const m of s.matchAll(/import\(\s*(?:new URL\(\s*)?['"]([^'"]+)['"]/g)) { const p = at(f, m[1]); if (OURS.test(p) && existsSync(join(ROOT, p))) later.add(p); } }
  const common = pages.map((p) => new Set(p)).reduce((a, b) => new Set([...a].filter((x) => b.has(x)))), views = [], done = new Set();
  for (const e of later) { if (done.has(e) || L.kept.has(e)) continue; done.add(e); views.push(closure([e], later).filter((f) => f === e || (!L.kept.has(f) && !common.has(f)))); }   // later 會一邊走一邊長：畫面裡又點得到的畫面
  // 只有 os/ 底下我們自己的資料夾才由這裡管；link.js 點到才載入的舊面板，sw.js 本來就列了
  const mine = views.filter((g) => OURS.test(g[0]) && !common.has(g[0])).sort((a, b) => a[0] < b[0] ? -1 : 1);
  const files = [...new Set([...pages.flat(), ...mine.flat()])].filter((f) => !L.shell.has(f));
  return { pages, views: mine, files, lost: [...new Set(lost)] };
}
const line = (l) => '  [' + l.map((f) => JSON.stringify(f)).join(',') + ']';
const wrap = (l) => { const out = []; let cur = ' '; for (const f of l) { const s = ' ' + JSON.stringify(f) + ','; if (cur.length + s.length > 170) { out.push(cur); cur = ' '; } cur += s; } out.push(cur.replace(/,$/, '')); return out.join('\n'); };
export const block = (r) => START + `：tools/check/social-files.mjs --write 產生，不要手改
// 真人好友、聊天室小程式、自我介紹卡、坑單與朋友圈。頁面一打開就要的放 SOCIAL_PAGES；點到才載入的畫面在 SOCIAL_VIEWS，
// 每組第一個檔案是入口，用過哪個，換版時就留哪個。
const SOCIAL_PAGES = [
${r.pages.map(line).join(',\n')}
];
const SOCIAL_VIEWS = [
${r.views.map(line).join(',\n')}
];
const SOCIAL_FILES = [
${wrap(r.files)}
];
`;

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  const path = join(ROOT, 'sw.js'), sw = readFileSync(path, 'utf8'), r = scan(sw), a = sw.indexOf(START), b = sw.indexOf(END);
  const want = block(r), size = r.files.reduce((n, f) => n + readFileSync(join(ROOT, f)).length, 0);
  const own = []; for (const d of ['social', 'mini', 'link', 'profile', 'den', 'moments']) { const walk = (p) => { for (const e of existsSync(join(ROOT, p)) ? readdirSync(join(ROOT, p), { withFileTypes: true }) : []) e.isDirectory() ? walk(p + '/' + e.name) : own.push(p + '/' + e.name); }; walk('os/' + d); }
  const all = new Set([...r.pages.flat(), ...r.views.flat()]), alone = own.filter((f) => !all.has(f));
  if (process.argv.includes('--lost')) { console.log('提到但不存在：\n  ' + (r.lost.join('\n  ') || '沒有')); console.log('沒有任何畫面用到：\n  ' + (alone.join('\n  ') || '沒有')); }
  if (process.argv.includes('--write')) { if (sw.slice(a, b) !== want) { writeFileSync(path, sw.slice(0, a) + want + sw.slice(b)); console.log('已更新 sw.js'); } }
  else if (sw.slice(a, b) !== want) { console.error('✗ sw.js 的好友系統離線清單跟檔案對不上：跑 node tools/check/social-files.mjs --write'); process.exit(1); }
  console.log(`✓ ${r.pages.length} 頁、${r.views.length} 個點到才載入的畫面、${r.files.length} 個檔案（${Math.round(size / 1024)} KB）${alone.length ? `；${alone.length} 個檔案沒有畫面用到（--lost 看清單）` : ''}`);
}
