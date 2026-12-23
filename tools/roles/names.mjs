// 推角圖鑑的角色提示：把站內角色資料裡的名字、作品、生日、聲優抽成一個小檔案（不含圖片與設定文字）。
//   node tools/roles/names.mjs   → os/den/data/roles.json：[[名字, 作品, 'MM-DD' 或 '', 聲優或 '', [別名…]]…]
import { readFileSync, writeFileSync } from 'node:fs';
const root = new URL('../../', import.meta.url), read = (p) => JSON.parse(readFileSync(new URL(p, root), 'utf8'));
const series = read('tools/roles/series.json'), out = [], seen = new Set();
for (const x of read('roles/catalog.json')) {
  const key = x.id.slice(('official_' + x.book + '_').length), p = series[x.book]?.profiles?.[key] || {}, id = x.name + '|' + x.title;
  if (seen.has(id)) continue; seen.add(id);
  out.push([x.name, x.title, p.birthday || '', p.cast || '', (x.aliases || []).filter((a) => a !== x.name).slice(0, 4)]);
}
writeFileSync(new URL('os/den/data/roles.json', root), '[\n' + out.map((r) => JSON.stringify(r)).join(',\n') + '\n]\n');
console.log(out.length + ' 位，' + out.filter((r) => r[2]).length + ' 位有生日');
