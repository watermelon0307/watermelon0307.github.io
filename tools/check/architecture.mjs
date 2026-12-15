// 靜態盤點，不執行應用程式碼、不讀帳號、聊天或使用者資料。
import {readdirSync,readFileSync,writeFileSync,existsSync} from 'node:fs';
import {join,dirname,normalize} from 'node:path';
import assert from 'node:assert/strict';
const read = name => readFileSync(name,'utf8');
const matches = (text,re) => [...text.matchAll(re)].map(m=>m[1]);
const uniq = list => [...new Set(list)].sort();
function files(dir,deep) {
  const list = [];
  for (const ent of readdirSync(dir,{withFileTypes:true})) {
    const path = join(dir,ent.name);
    if (deep && ent.isDirectory() && path!=='os/lib') list.push(...files(path,true));
    if (ent.isFile() && /\.(?:html|m?js)$/.test(ent.name)) list.push(path);
  }
  return list.sort();
}
// os 內的實際檔名決定副檔名，同頁名只允許一種檔案。
const filenames=readdirSync('os').filter(x=>/^[A-Za-z0-9_-]+(?:\.dc)?\.html$/.test(x)).sort();
const names = filenames.map(x=>x.replace(/(?:\.dc)?\.html$/,''));
assert.equal(new Set(names).size,filenames.length,'同頁名稱有兩種副檔名');
const plain = new Set(filenames.filter(x=>!x.endsWith('.dc.html')).map(x=>x.slice(0,-5)));
for (const [file,field] of [['warmth-os.js','PLAIN'],['os/bridge.js','PLAIN_PG']]) {
  const contents = read(file);
  const line = contents.split('\n').find(x=>x.includes(field+' = new Set(['));
  assert(line && line.includes('--write-routes'),file);
  const expected = line.replace(/\[.*\]/,JSON.stringify([...plain]));
  if (line===expected) continue;
  assert(process.argv.includes('--write-routes'),file+' 路由清單須更新，請執行 --write-routes');
  writeFileSync(file,contents.replace(line,expected));
}
const shell = read('warmth-os.js');
const url = page => 'os/'+page+(plain.has(page)?'.html':'.dc.html');
const aliases = [...shell.match(/const MERGED = \{([^}]+)\}/)[1].matchAll(/(\w+):\s*\["(\w+)",\s*"([^"]*)"\]/g)]
  .map(([,old,target,hash])=>({old,target,hash}));
const route = new Map(aliases.map(x=>[x.old,x.target]));
const pages = {}, scripts = {}, storage = {}, endpoints = {}, tables = {}, functions = {}, ui = {}, settings = {};
const issues = [], shared = {};
const kinds = {
  button:/<button\b/gi, field:/<(?:input|textarea|select)\b/gi,
  overlay:/<(?:dialog)\b|role\s*=\s*["'](?:alertdialog|dialog|menu)["']|aria-modal=|\b(?:alert|confirm|prompt)\s*\(/gi,
  list:/<(?:ul|ol|sc-for)\b|role=["']list["']/gi,
  loading:/aria-busy=|class=["'][^"']*\b(?:spinner|spin|loading)\b/gi,
  voice:/<audio\b|class=["'][^"']*(?:voice-bar|voicebar|voice-msg)/gi,
  card:/class=["'][^"']*(?:char-card|hb-card|role-card)/gi
};
function add(index,keys,file) {
  for(const key of uniq(keys)) (index[key] ||= []).push(file);
}
const source = [...files('.',false), ...files('os',true), ...files('theme-studio',true)].sort();
for (const file of source) {
  const text = read(file).replace(/data:[a-z0-9/+.\-]+;base64,[a-z0-9+/=]+/gi,'');
  const refs = matches(text,/["'](?:\.\.?\/|\/)?(?:os\/)?([a-zA-Z][\w-]*(?:\.dc)?\.html)(?=["'?#])/g);
  add(scripts,refs.filter(x=>existsSync('os/'+x)),file);
  add(storage,matches(text,/["'](warmth\.[\w.-]{1,80})["']/g),file);
  add(endpoints,matches(text,/["'`](\/api\/[\w/.-]+)/g),file);
  add(tables,matches(text,/\bcreate\s+table\s+(?:if\s+not\s+exists\s+)?["`\[]?([a-zA-Z_]\w*)/gi).map(s=>s.toLowerCase()),file);
  add(functions,matches(text,/\bfunction\s+(toast|showToast|modal|dialog|menu|sheet|button|btn|input|loading|spinner|toggle|switchBtn|voiceBar|roleCard|charCard)\s*\(/g),file);
  add(shared,matches(text,/\bWOS\.ui\.(\w+)\s*\(/g),file);
  const controls = matches(text,/\bdata-wos=["']([\w-]+)["']/g);
  if (controls.length || /Settings\.dc\.html|warmth\.settings\b|YWPreferences/.test(text)) settings[file]=uniq(controls);
  ui[file] = Object.fromEntries(Object.entries(kinds).map(([key,re])=>[key,(text.match(re)||[]).length]));
  if (!/^os\/[^/]+\.html$/.test(file)) continue;
  const name = file.slice(3).replace(/(?:\.dc)?\.html$/,'');
  const ordered = matches(text,/<script\b[^>]*?\bsrc=["']([^"'?#]+)/gi).filter(s=>!s.startsWith('//')&&!s.includes(':')).map(s=>normalize(join(s[0]==='/'?'.':dirname(file),s)));
  const loaded = uniq(ordered);
  const target = route.get(name) || name;
  pages[file] = {name,target:url(target),loaded,ordered};
  if(url(name)!==file) issues.push(file+' 與外殼組合的 '+url(name)+' 不符');
  for (const script of loaded) if(!existsSync(script)) issues.push(file+' 缺少 '+script);
}
for(const {old,target} of aliases) {
  if(!pages[url(target)] || route.has(target)) issues.push(old+' 指向未確認的 '+target);
}
const repeated = data => Object.entries(data).filter(([,list])=>list.length>1).sort(([a,x],[b,y])=>y.length-x.length || (a<b?-1:1));
const rows = Object.entries(pages);
for (const [page,{ordered}] of rows) {
  for (const script of new Set(Object.values(shared).flat())) {
    if (!ordered.includes(script)) continue;
    const bridge = ordered.indexOf('os/bridge.js');
    if (bridge < 0 || bridge > ordered.indexOf(script)) issues.push(page+' 需在 '+script+' 前載入 os/bridge.js');
  }
}
assert(rows.length>0 && aliases.length>0 && rows.some(([s])=>s==='os/Settings.dc.html'));
const inventory = {source,pages,aliases,issues,scripts,settings,storage,endpoints,tables,functions,ui,shared};
if(process.argv.includes('--json')) {
  console.log(JSON.stringify(inventory,null,2));
  process.exit(0);
}
const lines = [
 '# 餘溫頁面與設定入口盤點','',
 '在專案根目錄執行 `node tools/check/architecture.mjs --check` 檢查這份表格。新增頁面後執行 `node tools/check/architecture.mjs --write-routes` 會同步外殼、獨立開頁的檔名清單與本表。加上 `--json` 可取得每個檔案的完整靜態索引。','',
 '## 範圍','',
 '掃描根目錄、os（排除 lib）及 theme-studio 的 '+source.length+' 個 HTML 與 JavaScript 檔案，包含 '+rows.length+' 個 OS 頁面。按檔案統計字面引用。註解與範本可能重複出現，動態路徑、執行中產生的介面及遠端資料表需要另行驗證。多處引用只代表共用或重複的候選，刪除前仍須逐個確認依賴。','',
 '| 檢查項目 | 不同名稱 | 跨檔案出現 |','|---|---:|---:|',
 ...[['warmth.* 鍵名或前綴',storage],['API 路徑或前綴',endpoints],['建表語句中的表名',tables],['常見介面函式名稱',functions]].map(([label,data])=>'| '+label+' | '+Object.keys(data).length+' | '+repeated(data).length+' |'),'',
 '## 外殼轉址','',
 '| 舊名稱 | 目前入口 |','|---|---|',
 ...aliases.map(a=>'| '+a.old+' | ['+url(a.target)+a.hash+'](../'+url(a.target)+a.hash+') |'),'',
 '## 檔名與腳本相依','',
 ...(issues.length?issues.map(x=>'- '+x):['外殼組合的頁面檔名、合併入口的目標與 HTML 直接引用的本機腳本均有對應檔案。']),'',
 '## 共用設定','',
 '偵測到 '+Object.keys(settings).length+' 個含設定鍵、設定頁引用、共用服務或 data-wos 入口標記的檔案。','',
 '- 設定頁、短信、網頁通知、來電與主動聯繫共用 [preferences.js](../os/preferences.js)。本機以 warmth.settings 的欄位為準，流暢優先仍由 warmth.lowpower 提供。私下聊天以後端 aiChats 的回應為準。','- 舊短信偏好只補入缺少的欄位。來電及短信沿用同一套跨午夜時間判斷。網頁推播另保留裝置的預覽同意設定。','',
 '## 已整合的共用元件','',
 '下列腳本使用 [bridge.js](../os/bridge.js) 的共用介面。檢查頁面中的腳本排列順序，動態載入與實際執行順序另以 [瀏覽器測試](../tools/check/shared-ui.e2e.mjs) 驗證。','',
 ...Object.entries(shared).map(([method,files])=>'- WOS.ui.'+method+'（'+files.length+'） '+files.map(x=>'['+x+'](../'+x+')').join('、')),'',
 '## 共用與重複候選','',
 '下表依引用檔案數列出常見候選。JSON 索引包含完整位置清單。','',
 '| 種類 | 名稱 | 檔案數 | 前三處引用 |','|---|---|---:|---|',
 ...[['設定',storage],['API',endpoints],['資料表',tables],['同名介面函式',functions]].flatMap(([label,data])=>repeated(data).slice(0,10).map(([k,v])=>'| '+label+' | `'+k+'` | '+v.length+' | '+v.slice(0,3).join('、')+' |')),'',
 '## 頁面與組件線索','',
 '引用數為有此檔名字串的檔案數，包含預載清單。組件數為頁面及直接載入的本機腳本中符合語法的次數。同一腳本會出現在多個頁面，不能將各行相加當成實例數。','',
 '| 頁面 | 引用 | 腳本 | 按鈕 | 輸入 | 選單與彈窗 | 列表 | 載入 | 語音 | 角色卡 |','|---|---:|---:|---:|---:|---:|---:|---:|---:|---:|',
 ...rows.map(([file,x])=>{
  const counts=Object.keys(kinds).map(k=>[file,...x.loaded].reduce((n,f)=>n+(ui[f]?.[k]||0),0));
  return '| ['+x.name+'](../'+file+') | '+[scripts[file.slice(3)]?.length||0,x.loaded.length,...counts].join(' | ')+' |';
 }),''
];
const output=lines.join('\n'), dest='docs/architecture-inventory.md';
if (process.argv.includes('--check')) assert(read(dest)===output,'入口索引有變動，請重新產生');
else writeFileSync(dest,output);
console.log(source.length+' 個檔案，'+rows.length+' 個頁面，'+aliases.length+' 種轉址，'+issues.length+' 項相依待查');
