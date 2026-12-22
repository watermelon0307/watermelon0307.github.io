import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { runInNewContext } from 'node:vm';

const window = {}, calls = [];
let stored = '["old private query"]';
runInNewContext(readFileSync(new URL('../../yw-composer.js', import.meta.url), 'utf8'), {
  window, document: { addEventListener() {} },
  localStorage: { getItem: () => stored, setItem: (_,v) => { stored=v; } }
});
const run = text => window.ywChatCommand(text, {
  search: q => calls.push(q), memory: () => calls.push('memory'), model: () => calls.push('model')
}, () => {});
assert.equal(run('普通文字 /model'),false);
assert.equal(run('/mem'),'keep');
assert.equal(run('/model secret'),'keep');
assert.equal(run('/MODEL'),true);
assert.equal(run('/memory'),true);
assert.equal(run('/search 私人查詢'),true);
assert.equal(run('/model'),true);
assert.deepEqual(calls,['model','memory','私人查詢','model']);
assert.deepEqual(JSON.parse(stored),['model','search','memory']);
console.log('指令解析、參數、最近使用去重及隱私檢查通過');
stored = JSON.stringify([['找','search'],['查查','search'],['memory','model'],['惡意','toString']]);
assert.equal(window.ywIsAlias('/找 字'),true);
assert.equal(window.ywIsAlias('/memory'),false);
assert.equal(window.ywIsAlias('/惡意'),false);
assert.equal(run('/查 尚未打完'),'keep');
assert.equal(run('/找 晚餐'),true);
assert.equal(calls.at(-1),'晚餐');
assert.deepEqual(JSON.parse(stored),['search']);
console.log('別名參數、保留字、無效目標與部分輸入檢查通過');

const db = new Map(), noteWindow = {};
let full = false;
runInNewContext(readFileSync(new URL('../../yw-composer.js', import.meta.url), 'utf8'), {
  window:noteWindow, document:{ addEventListener() {} }, crypto:{randomUUID:()=> 'mock'},
  localStorage:{ getItem:key=>db.get(key)??null, setItem(key,value) {
    if (full) throw Error('QuotaExceededError');
    db.set(key,value);
  }}
});
const note = text => noteWindow.ywChatCommand(text,{},()=>{});
const key='warmth.notes';
assert.equal(note('/note'),'keep');
assert.equal(db.has(key),false);
for (const raw of ['{','{"v":1,"notes":[]}','{"v":2,"notes":null}']) {
  db.set(key,raw);
  assert.equal(note('/note 測試'),'keep');
  assert.equal(db.get(key),raw);
}
const old=JSON.stringify({v:2,notes:[{id:'old'}],pass:'preserve',folders:['folder']});
db.set(key,old);
full=true;
assert.equal(note('/note 測試'),'keep');
assert.equal(db.get(key),old);
full=false;
assert.equal(note('/note 測試\n第二行'),true);
const saved=JSON.parse(db.get(key));
assert.deepEqual(saved.notes[0].share,{});
assert.equal(saved.notes[0].blocks[0].v,'測試\n第二行');
saved.notes.shift();
assert.equal(JSON.stringify(saved),old);
assert.equal(db.get('warmth.chat.recentCommands'),'["note"]');
console.log('筆記格式、容量失敗、既有資料及最近使用檢查通過');
const initialNote=db.get(key);
const beforeMenu=text=>noteWindow.ywLocalDraftNote(text,()=>{});
db.set('warmth.chat.commandAliases',JSON.stringify([['記下','note'],['查詢','search']]));
for(const text of ['普通訊息','/查詢 讀書會','/search 讀書會','/notebook 新筆記','/model','/記']) {
  assert.equal(beforeMenu(text),false);
}
for(const result of [note('/note'),beforeMenu('/note'),beforeMenu('/記下')])assert.equal(result,'keep');
noteWindow.WOS={isCurrentProfile:()=>false};
assert.equal(beforeMenu('/note 不應儲存'),'keep');
assert.equal(note('/note 不應儲存'),'keep');
assert.equal(db.get(key),initialNote);
noteWindow.WOS.isCurrentProfile=()=>true;
assert.equal(beforeMenu(' /記下 天文社\n星圖 '),true);
assert.equal(beforeMenu('/NOTE 明天還書'),true);
assert.deepEqual(JSON.parse(db.get(key)).notes.slice(0,2).map(n=>n.blocks[0].v),['明天還書','天文社\n星圖']);
assert.equal(db.get('warmth.chat.recentCommands'),'["note"]');
console.log('選單載入前僅處理備忘錄和對應別名，切換帳號後拒絕寫入');

const rows=[], paths=[];
const list={append:row=>rows.push(row.textContent),replaceChildren:()=>{rows.length=0;},get childElementCount(){return rows.length;}};
const dialog={style:{},setAttribute(){},querySelector:q=>q==='div'?list:{},showModal(){this.open=true;}};
const booksWindow={WOS:{async api(path){
  paths.push(path);
  if(path.endsWith('/a/lore'))return [
    {id:'a',title:'甲',characterId:'a',enabled:true},
    {id:'x',title:'越界',characterId:'x',enabled:true}
  ];
  throw Error('offline');
}}};
runInNewContext(readFileSync(new URL('../../yw-composer.js', import.meta.url),'utf8'),{
  window:booksWindow,document:{addEventListener(){},createElement:t=>t==='dialog'?dialog:{},body:{append(){}}}
});
booksWindow.ywWorldBooks(['a','a','b'],()=>true);
await new Promise(resolve=>setImmediate(resolve));
assert.deepEqual(paths,['/api/world-studio','/api/characters/a/lore','/api/characters/b/lore']);
assert.deepEqual(rows,['工作室書庫讀取失敗','舊版 · 甲 · 角色限定','有 1 位角色的舊版世界書無法讀取']);
console.log('世界書部分失敗、重複成員與越界詞條檢查通過');
