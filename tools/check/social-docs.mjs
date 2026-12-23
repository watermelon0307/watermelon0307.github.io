// 從程式與資料庫檔案的開頭註解產生兩份對照表，不用手寫、不會跟程式對不上：
//   node tools/check/social-docs.mjs            看哪一份舊了（有差就結束碼 1）
//   node tools/check/social-docs.mjs --write    重新產生 docs/social/files.md、docs/social/api.md
import { existsSync, readFileSync, readdirSync, writeFileSync } from 'node:fs';
const ROOT = new URL('../../', import.meta.url).pathname, read = (p) => readFileSync(ROOT + p, 'utf8'), cut = (t, n) => { t = t.replace(/\s+/g, ' ').trim(); return t.length > n ? t.slice(0, n).replace(/[，、：；\s]*$/, '') + '…' : t; }, cell = (t) => t.replaceAll('|', '／').replaceAll('<', '&lt;');
const DIRS = [['os/social', '好友、群組、隱私與共用元件（Social.html）'], ['os/link', '真人聊天室裡的附加功能（接在 os/link.js 的擴充點上）'], ['os/mini', '聊天室小程式（Mini.html）'], ['os/profile', '名片、工坊、裝扮、主頁（Profile.html）'], ['os/den', '坑單、推角、周邊、小窩、匹配（在 Profile.html 與朋友圈裡開）'], ['os/moments', '朋友圈的真人動態（接在 Moments.dc.html 上）']];

/** 檔案開頭的第一句說明 */
function lead(src) {
  const m = /^(?:#!.*\n)?\s*(?:\/\/ ?(.*(?:\n\/\/ ?(?!\s).*)*)|\/\*+ ?([\s\S]*?)\*\/)/.exec(src); if (!m) return '';
  const t = (m[1] ?? m[2]).split('\n').map((l) => l.replace(/^\s*(\/\/|\*)? ?/, '')), first = []; for (const l of t) { if (!l.trim() || /^\s{2,}|^[·•\-\d]/.test(l)) break; first.push(l); if (/[。.]$/.test(l.trim())) break; } return cut(first.join(''), 150);
}
function files() {
  const out = ['# 真人社交：檔案對照', '', '由 `node tools/check/social-docs.mjs --write` 從每個檔案的開頭註解產生，不要手改。說明與規則見 [README](README.md)。', ''];
  for (const [d, about] of DIRS) {
    out.push('## `' + d + '/`　' + about, '', '| 檔案 | 做什麼 |', '|---|---|');
    for (const f of readdirSync(ROOT + d).filter((x) => /\.m?js$/.test(x)).sort()) { const t = lead(read(d + '/' + f)); if (t) out.push('| `' + f + '` | ' + cell(t) + ' |'); }
    out.push('');
  }
  return out.join('\n');
}
function api() {
  const all = readdirSync(ROOT + 'supabase/migrations').filter((f) => /^2027(04|05)\d\d_warmth_(link|ai|account)_.*\.sql$/.test(f)).sort(), last = new Map(), per = [];
  for (const f of all) {
    const src = read('supabase/migrations/' + f), fns = [];
    for (const m of src.matchAll(/create or replace function public\.(warmth_[a-z0-9_]+)\s*\(([^;]*?)\)\s*returns\s+([\s\S]*?)\n?\s*language/gi)) {
      const above = src.slice(0, m.index).split('\n').slice(0, -1), note = []; for (let i = above.length - 1; i >= 0 && /^\s*(--|\/\*(?! ?-).*\*\/\s*$)/.test(above[i]); i--) note.unshift(above[i].replace(/^\s*(--|\/\*)\s?/, '').replace(/\*\/\s*$/, '').trim());   // 分段用的 /* ---- */ 不算
      fns.push({ name: m[1], args: m[2].replace(/\s+/g, ' ').trim(), note: cut(note.join(''), 160) }); last.set(m[1], f);
    }
    per.push([f, lead(src.replace(/^-- ?/gm, '// ')), fns]);
  }
  const out = ['# 真人社交：資料庫函式', '', '由 `node tools/check/social-docs.mjs --write` 從 `supabase/migrations` 產生，不要手改。', '', '呼叫方式：`POST <supabaseUrl>/rest/v1/rpc/<函式名>`，帶登入者的 JWT。名字有兩條底線（`warmth_link__…`）的是內部函式，瀏覽器叫不到，這裡只列數量。參數型別與回傳的形狀寫在各檔案的註解裡。', ''];
  for (const [f, t, fns] of per) {
    const open = fns.filter((x) => !x.name.includes('__')), own = open.filter((x, i) => open.findLastIndex((y) => y.name === x.name && y.args === x.args) === i);
    out.push('## [' + f + '](../../supabase/migrations/' + f + ')', '', cell(t), ''); if (own.length) { out.push('| 函式 | 參數 | 說明 |', '|---|---|---|'); for (const x of own) out.push('| `' + x.name + '` | ' + (x.args ? '`' + cell(x.args) + '`' : '無') + ' | ' + cell(x.note) + (last.get(x.name) !== f ? (x.note ? '。' : '') + '之後由 ' + last.get(x.name).slice(0, 8) + ' 改寫' : '') + ' |'); out.push(''); }
    const n = new Set(fns.filter((x) => x.name.includes('__')).map((x) => x.name)).size; if (n) out.push('內部函式 ' + n + ' 個。', '');
  }
  return out.join('\n');
}
let bad = 0; for (const [p, make] of [['docs/social/files.md', files], ['docs/social/api.md', api]]) {
  const now = make().replace(/\n+$/, '\n'), old = existsSync(ROOT + p) ? read(p) : '';
  if (process.argv.includes('--write')) { if (now !== old) writeFileSync(ROOT + p, now); console.log((now === old ? '沒變 ' : '已更新 ') + p); } else if (now !== old) { bad = 1; console.error('舊了：' + p + '（跑 node tools/check/social-docs.mjs --write）'); }
}
process.exit(bad);
