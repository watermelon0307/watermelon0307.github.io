// Use real local SQLite, filters, role identities, grant selection and prompt
// assembly. Fixtures only. Report aggregate sizes, not memory or prompt text.
import assert from 'node:assert/strict';
import {memoFixture} from './memo-fixture.mjs';

const result=await memoFixture(async()=>{
  const h=memo,{db,app,at}=h;
  const owner=h.seed('gallery',{noMem:true}), reader=h.seed('friend');
  h.seed('other');h.seed('silent');
  await owner.rolePrefs({share:true});
  const key='warmth.mem.meta.gallery';
  localStorage.setItem(key,JSON.stringify({locks:{locked:true}}));
  const image='data:image/png;base64,'+'B'.repeat(96*1024);
  const attachment=JSON.stringify({name:'test',data:'C'.repeat(16384)});
  db.tx(()=>{
    const add=(id,t,who='gallery',scope='all',recipients=null,source=null,picture=null)=>
      db.run('INSERT INTO memories(id,character_id,kind,content,created_at,scope,scope_to,source_message_id,'+
        'image,image_name,card,source_quote,fix_quote,kwords,pinned) VALUES(?,?,?,?,?,?,?,?,?,?,?,?,?,?,1)',
        id,who,'fact',id==='shared'?'海邊圖書館的展覽主題是透明風箏':'收藏紀錄 '+id,at+t,
        scope,recipients,source,picture,picture?'遠方展覽':null,attachment,'舊引文','修訂前的文字','["展覽主題"]');
    // One more than the original cutoff after the source/privacy filters.
    add('too_old',0);
    for(let n=1;n<=295;n++)add('private_'+n,n,'gallery','some','["other"]',null,n%6===0?image:null);
    add('locked',296);add('denied',297,'silent');
    add('shared',298,'gallery','some','["friend"]',null,image);
    add('public',299);
    add('wrong',300,'gallery','some','["friend_id"]');
    add('secret',301,'gallery','me');
    add('source_blocked',302,'gallery','all',null,owner.ids[1]);
    add('own',303,'friend');
  });
  const read=()=>testMemo.ywSharedRows(app,'friend');
  const original=db.all, stats={bodies:0,attachments:0,quotes:0,records:0};
  let rows;
  db.all=function(sql,...args){
    const list=original.call(this,sql,...args);
    if(/\bmemories\b/i.test(sql))for(const m of list){
      if('content' in m)stats.bodies++;
      for(const k of ['image','card'])if(typeof m[k]==='string')stats.attachments+=m[k].length;
      if(m.source_quote || m.fix_quote)stats.quotes++;
      stats.records++;
    }
    return list;
  };
  try { rows=read(); } finally { db.all=original; }
  const samples=[];
  for(let n=0;n<7;n++){
    const start=performance.now();read();samples.push(+(performance.now()-start).toFixed(2));
  }
  const trace={};
  const text=testMemo.Gm(app,'friend','海邊圖書館的展覽主題是什麼？',6,
    {rows:[],trace,flashback:0,total:3});
  const has=()=>read().map(m=>m.id);
  const revoked=[];
  await owner.rolePrefs({share:false});
  revoked.push(has());
  await owner.rolePrefs({share:true});
  localStorage.setItem(key,'{');
  revoked.push(has());
  localStorage.setItem(key,JSON.stringify({locks:{locked:true}}));
  await reader.rolePrefs({longTerm:false});
  revoked.push(has());
  await reader.rolePrefs({longTerm:true});
  const resumed=has();
  const src=db.get('SELECT image,card,source_quote,fix_quote FROM memories WHERE id=?','shared');
  return {stats,samples,ids:rows.map(m=>m.id),revoked,resumed,
    pinned:rows.some(m=>m.pinned),
    reference:trace.refs.some(r=>r.id==='' && r.t.includes('透明風箏')),
    label:text.includes('透明風箏')&&text.includes('遠方展覽')&&text.includes('讀者'),
    saved:src.image===image&&src.card===attachment&&src.source_quote==='舊引文'&&src.fix_quote==='修訂前的文字'};
});
assert.deepEqual(result.ids,['public','shared']);
assert.deepEqual(result.resumed,result.ids);
assert.deepEqual(result.revoked,[[],[],[]]);
assert.equal(result.label,true);
assert.equal(result.reference,true);
assert.equal(result.pinned,false);
assert.equal(result.saved,true);
assert.equal(result.stats.attachments,0);
assert.equal(result.stats.quotes,0);
assert.equal(result.stats.bodies,2);
console.log('✓ sharing, recipient identity and locks checked before reading any prompt content');
