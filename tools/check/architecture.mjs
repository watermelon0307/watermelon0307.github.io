// 靜態盤點，不執行應用程式碼、不讀帳號、聊天或使用者資料。
import {readdirSync,readFileSync,writeFileSync,existsSync} from 'node:fs';
import {join,dirname,normalize} from 'node:path';
import assert from 'node:assert/strict';
const read = name => readFileSync(name,'utf8');
const matches = (text,re) => [...text.matchAll(re)].map(m=>m[1]);
const uniq = list => [...new Set(list)].sort();
// 僅列入產品、服務端及管理端的原始碼，排除工具、第三方庫與建置產物。
const roots = ['os','oc-studio','theme-studio','cyber-life-neon-city','design-system','intro','legal','ncm_web','ops',
  'preview','roles','native','supabase','deploy/server','music-server','phone_mcp'];
// Capacitor copies the same website into all three ignored directories.
// A local sync must not change the source inventory or duplicate routes.
const bundledWeb = new Set([
  join('native','www'),
  join('native','android','app','src','main','assets','public'),
  join('native','ios','App','App','public'),
]);
function files(dir) {
  const list = [];
  if (!existsSync(dir)) return list;
  for (const ent of readdirSync(dir,{withFileTypes:true})) {
    const path = join(dir,ent.name);
    if (bundledWeb.has(path) || path===join('oc-studio','draco')) continue;
    if (dir!=='.' && ent.isDirectory() && !['lib','vendor','node_modules','dist','build','.git'].includes(ent.name)) list.push(...files(path));
    if (ent.isFile() && /\.(?:html|m?js|ts|sql)$/.test(ent.name) && !/(?:\.min\.js|_test\.ts|\.d\.ts)$/.test(ent.name)) list.push(path);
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
  button:/<button\b|createElement\(['"]button|\.ui\.button\(/gi,
  field:/<(?:input|textarea|select)\b|createElement\(['"](?:input|textarea|select)|\.ui\.field\(/gi,
  overlay:/createElement\(['"]dialog|\.ui\.dialog\(|\.showModal\(|<(?:dialog)\b|role\s*=\s*["'](?:alertdialog|dialog|menu)["']|aria-modal=|\b(?:alert|confirm|prompt)\s*\(/gi,
  list:/<(?:ul|ol|sc-for)\b|role=["']list["']/gi,
  loading:/aria-busy=|class=["'][^"']*\b(?:spinner|spin|loading)\b/gi,
  voice:/<audio\b|class=["'][^"']*(?:voice-bar|voicebar|voice-msg)/gi,
  card:/class=["'][^"']*(?:char-card|hb-card|role-card)/gi
};
function add(index,keys,file) {
  for(const key of uniq(keys)) (index[key] ||= []).push(file);
}
const source = uniq([...files('.'), ...roots.flatMap(files)]);
const apiRoutes={}, schemas={}, accesses={}, menus={}, overlays={}, settingsSites={}, clientRoutes={};
function sites(index,file,lines,regex,key) {
  for(let i=0;i<lines.length;i++) for(const match of lines[i].matchAll(regex)){
    const k=key(match);
    if(k)(index[k] ||= []).push(file+'#L'+(i+1));
  }
}
for (const file of source) {
  const text = read(file).replace(/data:[a-z0-9/+.\-]+;base64,[a-z0-9+/=]+/gi,'');
  const lines=(file.endsWith('.sql')?text.replace(/--[^\n]*/g,''):text).split('\n');
  sites(apiRoutes,file,lines,/\.(get|post|put|patch|delete|all)\(\s*["'`](\/api\/[^"'`?$]*)["'`](?=\s*,\s*(?:async\s*)?(?:function\b|\(|[\w$]+\s*=>))/gi,
    m=>m[1].toUpperCase()+' '+m[2].replace(/:[\w-]+/g,':param'));
  sites(schemas,file,lines,/\bcreate\s+table\s+(?:if\s+not\s+exists\s+)?(?:[\w"]+\.)?["`\[]?([a-zA-Z_]\w*)/gi,
    m=>(file.endsWith('.sql')||file.startsWith('supabase/functions/')?'PostgreSQL ':'SQLite ')+m[1].toLowerCase());
  sites(accesses,file,lines,/\b(localStorage|sessionStorage)\.(getItem|setItem|removeItem)\(\s*['"`]([\w.:-]{2,100})['"`]/g,
    m=>m[1]+' '+m[2]+' '+m[3]);
  sites(menus,file,lines,/\b(registerMenu|openMenuFor)\s*\(|\b(contextmenu|oncontextmenu)\b/gi,m=>m[1]||m[2].toLowerCase());
  sites(overlays,file,lines,kinds.overlay,()=>file);
  sites(settingsSites,file,lines,/data-wos=["']([\w-]+)["']|\bYWPreferences\.(\w+)|warmth\.settings\b/g,m=>m[1]||m[2]||'warmth.settings');
  sites(clientRoutes,file,lines,/["'`](#\/[a-zA-Z0-9_/-]+)|\bpath:\s*["'`](\/[a-zA-Z0-9_:/-]+)["'`]/g,m=>m[1]||m[2]);
  const refs = matches(text,/["'](?:\.\.?\/|\/)?(?:os\/)?([a-zA-Z][\w-]*(?:\.dc)?\.html)(?=["'?#])/g);
  add(scripts,refs.filter(x=>existsSync('os/'+x)),file);
  add(storage,matches(text,/["'](warmth\.[\w.-]{1,80})["']/g),file);
  add(endpoints,matches(text,/["'`](\/api\/[\w/.-]+)/g),file);
  add(tables,matches(file.endsWith('.sql')?lines.join('\n'):text,/\bcreate\s+table\s+(?:if\s+not\s+exists\s+)?(?:[\w"]+\.)?["`\[]?([a-zA-Z_]\w*)/gi).map(s=>s.toLowerCase()),file);
  add(functions,matches(text,/\bfunction\s+(toast|showToast|modal|dialog|menu|sheet|button|btn|input|loading|spinner|toggle|switchBtn|voiceBar|roleCard|charCard)\s*\(/g),file);
  // NeonWorld 的 W.ui 是擴充功能註冊表。僅辨識真正的 WOS 別名。
  if(/\bWOS\b/.test(text)) add(shared,matches(text,/\b(?:WOS|W)\.ui\.(\w+)\s*\(/g),file);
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
const inventory = {apiRoutes,schemas,accesses,menus,overlays,settingsSites,clientRoutes,source,pages,aliases,issues,scripts,settings,storage,endpoints,tables,functions,ui,shared};
if(process.argv.includes('--json')) {
  console.log(JSON.stringify(inventory,null,2));
  process.exit(0);
}
const lines = [
 '# 餘溫頁面與設定入口盤點','',
 '在專案根目錄執行 `node tools/check/architecture.mjs --check` 檢查這份表格。新增頁面後執行 `node tools/check/architecture.mjs --write-routes` 會同步外殼、獨立開頁的檔名清單與本表。加上 `--json` 可取得每個檔案的完整靜態索引。','',
 '## 範圍','',
 '掃描根目錄、'+roots.join('、')+' 的 '+source.length+' 個 HTML、JavaScript、TypeScript 與 SQL 檔案，包含 '+source.filter(x=>x.endsWith('.html')).length+' 份 HTML、'+rows.length+' 個 OS 頁面。排除工具、第三方函式庫及建置產物。按檔案統計字面引用。註解與範本可能重複出現，動態路徑、執行中產生的介面及遠端資料表需要另行驗證。多處引用只代表共用或重複的候選，刪除前仍須逐個確認依賴。','',
 '| 檢查項目 | 不同名稱 | 跨檔案出現 |','|---|---:|---:|',
 ...[['warmth.* 鍵名或前綴',storage],['API 路徑或前綴',endpoints],['建表語句中的表名',tables],['常見介面函式名稱',functions]].map(([label,data])=>'| '+label+' | '+Object.keys(data).length+' | '+repeated(data).length+' |'),'',
 '## 路由、資料結構與狀態','',
 '找到 '+Object.keys(clientRoutes).length+' 種前端路徑、'+Object.keys(apiRoutes).length+' 種 HTTP 方法與路徑組合、'+Object.keys(schemas).length+' 種引擎與表名組合。JSON 索引另含直接讀寫、彈窗、手勢及設定入口的檔案與行號。路由參數名稱會正規化。重複建表須核對遷移版本與資料庫範圍。','',
 '| 重複候選 | 名稱 | 宣告或寫入位置 |','|---|---|---|',
 ...[['API 宣告',apiRoutes],['建表',schemas],['儲存寫入',accesses]].flatMap(([label,data])=>repeated(data)
   .filter(([k,v])=>data!==accesses||(k.includes(' setItem ')&&new Set(v.map(x=>x.split('#')[0])).size>1))
   .map(([k,v])=>'| '+label+' | `'+k+'` | '+v.map(x=>'['+x+'](../'+x+')').join('、')+' |')),'',
 '## 選單與手勢','',
 '共用動作註冊及程式呼叫涉及 '+uniq([...(menus.registerMenu||[]),...(menus.openMenuFor||[])].map(x=>x.split('#')[0])).length+' 份檔案。原生事件也可能僅用於阻止系統選單或處理繪圖手勢。','',
 ...Object.entries(menus).map(([method,sites])=>'- `'+method+'` '+uniq(sites).map(x=>'['+x+'](../'+x+')').join('、')),'',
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
if (process.argv.includes('--check')) {
  assert.deepEqual(issues,[],'請檢查頁面轉址、共用腳本及載入順序');
  assert.deepEqual(repeated(apiRoutes),[],'同一方法和路徑有多個處理器，請核對註冊位置');
  assert(read(dest)===output,'入口索引有變動，請重新產生');
}
else writeFileSync(dest,output);
console.log(source.length+' 個檔案，'+rows.length+' 個頁面，'+aliases.length+' 種轉址，'+issues.length+' 項相依待查');
