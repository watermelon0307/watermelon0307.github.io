#!/usr/bin/env node
/* 營運後台「官方角色」用的資料：從 index.app.js 裡內嵌的 official-characters.json（打包後是一個 base64 data URL 變數，目前叫 ZdA）抽出來，
   存成 ops/data/officials.json（後台只讀這個小檔，不用載入整個 index.app.js）。
   用法（在專案根目錄）
     node tools/ops-data/officials.mjs           重新產生 ops/data/officials.json
     node tools/ops-data/officials.mjs --check   只檢查 ops/data/officials.json 是不是最新的（不是就 exit 1）
   什麼時候要跑：改了官方角色（index.app.js 重新打包）之後。只留後台要顯示的欄位，不含任何金鑰。 */
import { mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { dirname, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import hub from '../../os/hub-data.js';

const ROOT = resolve(dirname(fileURLToPath(import.meta.url)), '../..');
const SRC = resolve(ROOT, 'index.app.js'), OUT = resolve(ROOT, 'ops/data/officials.json');
const js = readFileSync(SRC, 'utf8');
// 先找「"../data/official-characters.json": 變數名」，再找那個變數的 data URL；重新打包後變數名會變，所以不寫死
const name = (js.match(/"\.\.\/data\/official-characters\.json":\s*([\w$]+)/) || [])[1];
if (!name) { console.error('index.app.js 裡找不到 official-characters.json'); process.exit(1); }
const m = js.match(new RegExp('(?:^|[\\s,;])' + name.replace(/\$/g, '\\$') + '\\s*=\\s*"data:application/json;base64,([A-Za-z0-9+/=]+)"'));
if (!m) { console.error('找不到 ' + name + ' 的內容'); process.exit(1); }
const list = JSON.parse(Buffer.from(m[1], 'base64').toString('utf8'));
const pick = (o, ks) => Object.fromEntries(ks.filter((k) => o && o[k] != null && o[k] !== '').map((k) => [k, o[k]]));
const out = {
  note: '由 tools/ops-data/officials.mjs 從 index.app.js 產生，不要手改',
  source: 'index.app.js 內嵌的 official-characters.json（變數 ' + name + '）',
  count: list.length,
  list: list.map((c) => {
    const d = c.data || {};
    const ageText = c.fan && hub.fanAge(c.id, d.age, c.showcase?.ageNote);
    const ageNote = ageText && ageText !== hub.fanAge('', d.age) ? ageText : '';
    return {
      ...pick(c, ['id', 'name', 'avatar', 'cat', 'nation', 'library', 'fan', 'fanNote']),
      ...pick(d, ['tagline', 'relation', 'gender', 'age', 'occupation', 'persona', 'opening']),
      ...(ageNote ? {ageNote} : {}),
      voice: d.voice ? pick(d.voice, ['provider', 'voiceId', 'model', 'language']) : null,
    };
  }),
};
const text = JSON.stringify(out, null, 1) + '\n';
if (process.argv.includes('--check')) {
  let cur = ''; try { cur = readFileSync(OUT, 'utf8'); } catch (e) { /* 還沒有這個檔 */ }
  if (cur !== text) { console.error('ops/data/officials.json 不是最新的：跑 node tools/ops-data/officials.mjs'); process.exit(1); }
  console.log('ops/data/officials.json 是最新的（' + list.length + ' 位）'); process.exit(0);
}
mkdirSync(dirname(OUT), { recursive: true });
writeFileSync(OUT, text);
console.log('寫好了 ops/data/officials.json：' + list.length + ' 位官方角色');
