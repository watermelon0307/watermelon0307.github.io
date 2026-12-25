// 推到 main 時要自動部署哪幾支後端函式：看這次改了哪些檔，_shared 和函式外面的檔一路找到用到它的函式。
//   node .github/scripts/changed-functions.mjs <改到的檔案清單> "llm relay mcp …"　印出逗號分隔的名稱；沒有就印 none
import { readFileSync, readdirSync, statSync, existsSync } from 'node:fs';
import { join, dirname, relative, sep } from 'node:path';
import { pathToFileURL } from 'node:url';

const ROOT = 'supabase/functions', isTest = (f) => /(?:_test|\.test)\.[a-z]+$/.test(f) || /\.md$/i.test(f) || /LICENSE$/.test(f);
const files = (dir) => readdirSync(dir).flatMap((n) => { const p = join(dir, n); return statSync(p).isDirectory() ? files(p) : [p]; });
/** 一支函式實際會打包的檔案：從 index.ts 開始跟著相對路徑的 import 走 */
export function bundle(name, root = '.') {
  const seen = new Set(), walk = (f) => {
    const id = relative(root, f).split(sep).join('/'); if (seen.has(id) || !existsSync(f)) return; seen.add(id); if (!/\.(?:ts|mjs|js|json)$/.test(f) || f.endsWith('.json')) return;
    for (const m of readFileSync(f, 'utf8').matchAll(/(?:from|import|import\()\s*['"](\.{1,2}\/[^'"]+)['"]/g)) walk(join(dirname(f), m[1]));
  };
  walk(join(root, ROOT, name, 'index.ts')); return seen;
}
export function changed(list, names, root = '.') {
  const hit = list.map((f) => f.trim()).filter((f) => f && !isTest(f));
  return names.filter((n) => { const b = bundle(n, root); return b.size > 0 && hit.some((f) => b.has(f) || f.startsWith(`${ROOT}/${n}/`)); });
}
export const known = (root = '.') => files(join(root, ROOT)).length;
if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) { const [, , file, names = ''] = process.argv; console.log(changed(readFileSync(file, 'utf8').split('\n'), names.split(/\s+/).filter(Boolean)).join(',') || 'none'); }
