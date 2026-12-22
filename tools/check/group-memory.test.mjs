import { DatabaseSync } from 'node:sqlite'
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
const source=readFileSync(new URL('../../index.app.js',import.meta.url),'utf8')
const groupInfo=source.slice(source.indexOf('function ywGI('),source.indexOf('function ywPick('))
const sql=groupInfo.match(/db\.all\(`(SELECT m.id FROM messages[^`]+)`/)[1]
const db=new DatabaseSync(':memory:')
db.exec(`
CREATE TABLE messages(id TEXT, conversation_id TEXT, created_at INTEGER, deleted_at INTEGER, turn_id TEXT, variant INTEGER, meta TEXT);
CREATE TABLE turns(id TEXT,active_variant INTEGER);
INSERT INTO turns VALUES('t',1);
`)
const ids=['user','active','private','sealed','deleted','recalled','visit','inactive','excluded','missing']
for(const id of ids.slice(0,-1)){
  const meta=id==='excluded'?{noMem:true}:id==='visit'?{visit:'v'}:id==='recalled'?{recalled:true}:{}
  db.prepare('INSERT INTO messages VALUES(?,?,?,?,?,?,?)').run(
    id,id==='private'?'dm':'group',id==='sealed'?50:51,id==='deleted'?52:null,
    ['active','inactive'].includes(id)?'t':null,id==='active'?1:0,JSON.stringify(meta))
}
const query=sql.replace(/\$\{[^}]+\}/,ids.map(()=>'?').join(','))
assert.deepEqual(db.prepare(query).all('group',50,...ids).map(row=>row.id).sort(),['active','user'])
db.close()
console.log('Group memory visibility passed')

import vm from 'node:vm';
const panel=readFileSync(new URL('../../os/group-info.js',import.meta.url),'utf8');
const common=[{text:'舊事'},{private:true,text:'私密'},{pending:true,text:'待確認'},{archived:true,text:'封存'}];
const room={id:'A',settings:{groupMemory:common}},S={conv:room,msgs:[
  {id:'one',kind:'text',sender:'user',content:'書籤在窗邊'},
  ...['noMem','recalled','visit'].map(k=>({id:k,kind:'text',sender:'user',content:'禁止分享',meta:{[k]:true}}))
]};
const {promise,resolve}=Promise.withResolvers();
const calls=[],writes=[];
const ctx={g:()=>S.conv,st:r=>r.settings,S,MEMK:[['history'],['shared']],
  G:{toast(){},api(url,opts){calls.push(opts.body.prompt);return promise;},saveSettings(v){writes.push(v);return Promise.resolve();}},memory(){}};
vm.runInNewContext(panel.slice(panel.indexOf('  const distilling='),panel.indexOf('  // 成員',panel.indexOf('  const distilling='))),ctx);
const active=ctx.distill();
ctx.distill();
assert.equal(calls.length,1);
assert.match(calls[0],/書籤在窗邊/);
assert.doesNotMatch(calls[0],/禁止分享|私密|待確認|封存/);
S.conv={id:'B',settings:{}};
resolve({text:JSON.stringify([{kind:'shared',text:'候選摘要'},{kind:'shared',text:' 候選摘要 '},{kind:'shared',text:'第二條'}])});
await active;
assert.equal(writes.length,0);
S.conv=room;
await ctx.distill();
assert.equal(writes.length,1);
assert.equal(writes[0].groupMemory.at(-1).pending,true);
console.log('✓ 群組整理範圍、去重、跨群延遲與待核對摘要');

assert.equal(writes[0].groupMemory.length,common.length+2);
const saved=Array.from({length:199},(_,id)=>({id,text:'保留 '+id}));
room.settings.groupMemory=saved;
await ctx.distill();
assert.equal(writes[1].groupMemory.length,200);
assert.deepEqual(Array.from(writes[1].groupMemory).slice(0,199),saved);
room.settings.groupMemory=writes[1].groupMemory;
const sent=calls.length;
await ctx.distill();
assert.equal(calls.length,sent);
assert.equal(writes.length,2);
console.log('✓ 滿額保留原資料，不送出多餘的整理請求');

ctx.G.groupTurns=()=>import('../../os/group-turns.mjs');
room.members=['one','two','three'];
room.settings={joinedAt:{three:{after:20,clock:25}},groupMemory:[
  {text:'入群前的私人筆記',at:24},{text:'加入後的公開資訊',at:40}]};
S.msgs=[{id:'early',kind:'text',sender:'user',content:'入群前的晚餐',createdAt:20},
  {id:'later',kind:'text',sender:'user',content:'山頂的風',createdAt:21}];
await Promise.all([ctx.distill(),ctx.distill()]);
assert.equal(calls.length,sent+1);
assert.match(calls.at(-1),/山頂的風/);
assert.match(calls.at(-1),/加入後的公開資訊/);
assert.doesNotMatch(calls.at(-1),/入群前/);
console.log('✓ 整理群聊記憶遵守加入時間與單次請求限制');
