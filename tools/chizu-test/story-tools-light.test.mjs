// 開機後才載的工具清單不能帶樣式。清單在第一個畫面出來後就會載入，裡面只要有一個檔案一 import 就 loadCSS，
// 每次開機、每一頁都會多抓那份樣式，剛開機的第一個浮層也會等它。畫面檔才帶樣式，工具要的判斷與存檔放在不畫畫面的檔（例：story/final.mjs）。
import test from 'node:test';
import assert from 'node:assert/strict';
import { existsSync, readFileSync } from 'node:fs';
import { dirname, relative, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

const ROOT = fileURLToPath(new URL('../../chizu/', import.meta.url)), read = (f) => { try { return readFileSync(f, 'utf8'); } catch { return ''; } };
const statics = (f) => [...read(f).matchAll(/^\s*(?:import|export)\s+(?:[^'"]*?from\s+)?['"](\.[^'"]+)['"]/gm)].map((m) => resolve(dirname(f), m[1]));
const closure = (start) => { const seen = new Set(), q = [...start]; while (q.length) { const f = q.pop(); if (seen.has(f) || !existsSync(f)) continue; seen.add(f); q.push(...statics(f)); } return seen; };
/** module.mjs 裡 tools／finders／commands: () => import('./x.mjs') 指到的檔案 */
const lateOf = (mod) => [...read(mod).matchAll(/(?:tools|finders|commands)\s*:\s*\(\)\s*=>\s*([^\n]*?)\.then/g)].flatMap((m) => [...m[1].matchAll(/import\(['"](\.[^'"]+)['"]\)/g)].map((x) => resolve(dirname(mod), x[1])));
// 編輯器與創作這一組的模組；assets 的工具會走到 story/tools.mjs，一起看
const MODULES = ['story', 'creator', 'assets', 'notes', 'journal', 'memo', 'templates', 'snippets', 'writer', 'slides', 'site'];

test('開機後才載的工具清單不會帶到樣式', () => {
  const bad = [];
  for (const id of MODULES) { const late = lateOf(resolve(ROOT, `modules/${id}/module.mjs`)); for (const f of closure(late)) if (/^loadCSS\(/m.test(read(f))) bad.push(`${id} 的工具清單載到 ${relative(ROOT, f)}，它一載入就帶樣式`); }
  assert.deepEqual(bad, [], '把工具用得到、不畫畫面的那幾個函式搬到另一個不 loadCSS 的檔');
});
test('story/final.mjs 只動資料：不帶元件、不帶樣式', () => {
  const files = [...closure([resolve(ROOT, 'modules/story/final.mjs')])].map((f) => relative(ROOT, f));
  assert.ok(files.length > 1, '讀得到 final.mjs 和它 import 的檔'); assert.deepEqual(files.filter((f) => /^core\/ui(?:\.mjs|\/)|\.css$/.test(f) || /^modules\/story\/state\.mjs$/.test(f)), []);
  for (const f of ['modules/story/tools.mjs', 'modules/story/say.mjs']) assert.doesNotMatch(read(resolve(ROOT, f)), /from '\.\/state\.mjs'/, `${f} 要從 final.mjs 拿`);
});
