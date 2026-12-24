// 登出後哪些留在這台（os/social/left.mjs 的 MINE）：每一個 cache('…') 都要在這裡說清楚。
// 別人寫的、伺服器拿得回來的寫在 GONE；自己寫了還沒送出的、自己調的版面，加進 left.mjs 的 MINE。
import assert from 'node:assert/strict';
import { readdirSync, readFileSync, statSync } from 'node:fs';
import { mine, MINE } from '../../os/social/left.mjs';
const OS = new URL('../../os/', import.meta.url).pathname;
const GONE = ['badge', 'bonds', 'cards', 'cardseen', 'contacts', 'groupinfo', 'groups', 'heard', 'home.', 'homecover', 'hundred', 'invites', 'kept', 'looks', 'me', 'mini.', 'moments', 'outfit', 'requests', 'roomlook', 'stickers', 'tr.', 'trail.'];
const files = (d) => readdirSync(d).flatMap((n) => { const f = d + n; return statSync(f).isDirectory() ? files(f + '/') : /\.m?js$/.test(n) ? [f] : []; });
const found = new Map();
for (const f of files(OS)) {
  const text = readFileSync(f, 'utf8'); if (!/social\/net\.mjs|from '\.\/net\.mjs'|\.\.\/social\/net|warmth\.acct\.social/.test(text)) continue;
  for (const [, a, b, dot] of text.matchAll(/\bcache\((?:'([^']+)'|`([^`$]+))( ?\+)?/g)) found.set(a || b, f.slice(OS.length));
}
assert.ok(found.size > 35, '只找到 ' + found.size + ' 個，搜尋的寫法是不是變了');
const odd = [...found].filter(([k]) => !mine(k) && !GONE.some((g) => (g.endsWith('.') ? k.startsWith(g) : k === g)));
assert.deepEqual(odd, [], '新的快取要說清楚登出後留不留（看這支測試開頭）');
for (const g of GONE) assert.ok(!mine(g) && !mine(g + 'x'), g + ' 會被刪掉');
for (const m of MINE) if (![...found.keys()].some((k) => k.startsWith(m) || m.startsWith(k + '.')) && m !== 'prefs' && m !== 'moments-clr.') throw new Error('MINE 裡的「' + m + '」已經沒有人用了');
console.log('登出後留下什麼：' + found.size + ' 個快取都說清楚了');
