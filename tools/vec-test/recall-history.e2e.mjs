// The real local recall log across two branches. Fixtures are disposable,
// the API runs inside the page, and the model is never called.
import assert from 'node:assert/strict';
import {withAngel} from '../check/angel-fixture.mjs';

const size=Number(process.env.RECALL_HISTORY_ROWS||12000);
assert.ok(Number.isInteger(size)&&size>=100&&size<=100000);
await withAngel(async page=>{
  const stats=await page.evaluate(async count=>{
    const {db}=YWVecMemApp, now=sim.now;
    angelAdd('reader',{proactiveOff:true});
    angelAdd('author',{proactiveOff:true});
    const at=now-count-2000;
    const create=(id,type,members,settings={})=>{
      db.run('INSERT INTO conversations(id,type,title,members,settings,created_at) VALUES(?,?,?,?,?,?)',
        id,type,'閱讀',members,JSON.stringify(settings),at);
    };
    const msg=(id,room,kind,content,meta,t,from='user')=>{
      db.run('INSERT INTO messages(id,conversation_id,sender,kind,content,meta,created_at) VALUES(?,?,?,?,?,?,?)',
        id,room,from,kind,content,JSON.stringify(meta),t);
    };
    const terms=Array.from({length:5},(_,i)=>'觀測紀錄 '+i);
    const data={mems:terms,memIds:Object.fromEntries(terms.map((x,i)=>[x,'r'+i])),
      memWhy:{[terms[0]]:'地點接近'},memMark:{[terms[1]]:'miss'}};
    const large='PRIVATE_DATA_'+'.'.repeat(128*1024);
    db.tx(()=>{
      create('main','direct','["reader"]',{think:false});
      create('side','direct','[ "reader" ]',{branchOf:'main'});
      create('isolated','direct','["reader"]',{branchOf:'main',quiet:true,noRecall:true});
      create('onlybranch','direct','["author"]',{branchOf:'unused'});
      create('elsewhere','direct','["author"]',{branchOf:'unused'});
      create('both','group','["author","reader"]');
      create('solo-story','story','[ "reader" ]');
      create('bad-room','direct','[ "reader",');
      create('old-private','direct',' [ "reader" ] ',{noRecall:true});
      create('old-settings','direct',' ["reader"] ');
      db.run("UPDATE conversations SET settings='{' WHERE id='old-settings'");
      for (const id of ['solo-story','bad-room','old-private','old-settings']) {
        msg('m_'+id,id,'thinking','不應出現',data,now-306,'reader');
      }
      // Include unrelated history as well as ordinary and imported rooms.
      db.run(`WITH RECURSIVE n(k) AS (VALUES(1) UNION ALL SELECT k+1 FROM n WHERE k<2048)
        INSERT INTO conversations(id,type,members,created_at)
        SELECT 'room_'||k,'direct',CASE WHEN k%53=0 THEN '[ "Other" ]' ELSE json_array('other'||k) END,1 FROM n`);
      for(const [i,text] of terms.entries())db.run('INSERT INTO memories(id,character_id,title,content,source,created_at) VALUES(?,?,?,?,?,?)',
        'r'+i,i===4?'author':'reader',i===4?'private title':'標題'+i,text,'user',at+i);
      for(let i=0;i<46;i++){
        const room=i%2?'main':'side';
        const t=at+10+i*2;
        msg('u'+i,room,'text','  當天  天氣   '+i,{},t);
        if(i===44)msg('photo',room,'image',large,{caption:'天空',attachment:large},t);
        if(i===43)msg('sound',room,'voice',large,{transcript:'藍天',audio:large},t);
        if(i===42)msg('recalled',room,'text','已收回',{recalled:true},t);
        if(i===41)msg('quiet',room,'text','不要收錄',{noMem:t},t);
        if(i===40)msg('rejected',room,'text','未送出',{rejected:true},t);
        if(i===39)msg('hidden',room,'text','不在這個版本',{},t);
        if(i===38)msg('audio',room,'voice','data:audio/aac;base64,'+large,{},t);
        if(i===37)msg('video',room,'image',large,{video:large,caption:'天空的顏色'},t);
        msg('m_thought'+i,room,'thinking','想了一下',data,t+1,'reader');
        if(i===45)msg('future',room,'text','同時但在回答之後',{},t+1);
      }
      msg('m_wrong','main','thinking','別的角色',data,now-312,'author');
      msg('m_private','isolated','thinking','隔離頻道',data,now-311,'reader');
      msg('m_others','elsewhere','thinking','別的角色',data,now-310,'author');
      msg('m_group','both','thinking','多人',data,now-309,'reader');
      msg('m_hidden','main','thinking','其他版本',data,now-308,'reader');
      db.run("INSERT INTO turns(id,conversation_id,created_at,active_variant,variant_count) VALUES('vt','main',?,1,2)",now-309);
      db.run("UPDATE messages SET turn_id='vt',variant=0 WHERE id IN ('m_hidden','hidden')");
      // Real older thinking cards can predate the evidence field.
      msg('m_empty','main','thinking','空白',{},now-307,'reader');
      const flags=['hidden','error','visit','forgot','noMem','recalled','rejected'];
      for(const [i,flag] of flags.entries()) {
        msg('ignore_'+i,'main','thinking','受限制',{...data,[flag]:true},now-201+i,'reader');
        // Keep the ordinary quote one turn earlier. It must not replace a
        // redacted quote. No preview field should leave SQLite.
        db.run("UPDATE messages SET content=?,meta=? WHERE id=?",'PRIVATE_DATA_'+flag,
          JSON.stringify({[flag]:true}),'u'+(36-i));
      }
      db.run("UPDATE messages SET meta='[]' WHERE id='u29'");
      db.run("UPDATE messages SET meta='{' WHERE id='u28'");
      db.run("UPDATE messages SET meta='false' WHERE id='u27'");
      db.run("WITH RECURSIVE nums(k) AS (VALUES(1) UNION ALL SELECT k+1 FROM nums WHERE k<?) INSERT INTO messages(id,conversation_id,sender,kind,content,created_at) SELECT 'tail_'||k,'main','reader','text','日常的聊天',?+k FROM nums",count,at+1200);
      // A large archive of matching cards in both branches should not
      // turn the merge into a sort of every historical card.
      db.run(`WITH RECURSIVE nums(k) AS (VALUES(1) UNION ALL SELECT k+1 FROM nums WHERE k<?)
        INSERT INTO messages(id,conversation_id,sender,kind,content,meta,created_at)
        SELECT 'past_'||k,CASE WHEN k%2=1 THEN 'main' ELSE 'side' END,
          'reader','thinking','想起',?,?-k FROM nums`,Math.min(16000,Math.ceil(count/5)),JSON.stringify(data),at);
      db.run("UPDATE characters SET avatar=? WHERE id='reader'",large);
    });
    await __yuwenLocal.flush();
    const samples=[];
    const before=db.get('SELECT count(*) n FROM messages').n;
    const start=db.get('SELECT count(*) n FROM conversations').n;
    // The first real API call also imports the route. While the network is
    // pending the background relationship sweep and activity scheduler can
    // both read characters on the same connection. Exercise that cold path
    // separately, then count every table read for five full API calls.
    const began=performance.now(), cold=await api('characters/reader/recalls');
    const coldMs=+(performance.now()-began).toFixed(2);
    const original={get:db.get,all:db.all};
    const indexes=new Set();
    let current,first;
    try {
      for(const key of ['get','all'])db[key]=function(sql,...args){
        const rows=original[key].call(db,sql,...args);
        if(current&&/\bFROM\s+(?:messages|memories|characters|conversations)\b/i.test(sql)){
          current.reads++;
          if(!first && (/AS MATERIALIZED/.test(sql)||/FROM conversations/i.test(sql))) {
            for(const {detail} of original.all.call(db,'EXPLAIN QUERY PLAN '+sql,...args)){
              if (/SCAN conversations\b/.test(detail))indexes.add('full room scan');
              const index=detail.match(/USING (?:COVERING )?INDEX (idx_\w+)/);
              if(index)indexes.add(index[1]);
            }
          }
          if(/\bFROM\s+memories\b/i.test(sql))current.details++;
          for(const row of (Array.isArray(rows)?rows:[rows]))if(row){
            for(const v of Object.values(row))if(typeof v==='string'&&v.includes('PRIVATE_DATA_'))current.large++;
          }
        }
        return rows;
      };
      for (let i=0;i<5;i++){
        current={reads:0,details:0,large:0};
        const t=performance.now();
        const result=await api('characters/reader/recalls');
        current.ms=+(performance.now()-t).toFixed(2);
        samples.push(current);
        current=null;
        if(JSON.stringify(cold)!==JSON.stringify(result))throw Error('Recall results changed');
        first=result;
      }
    } finally {Object.assign(db,original);}
    // Changing owners or disabling recall must take effect immediately.
    // A room is in one lookup only, even after normalizing its JSON.
    async function visible(id){
      const result=await api('characters/reader/recalls');
      return result.list.filter(item=>item.id===id).length;
    }
    db.run("UPDATE conversations SET members=? WHERE id='side'",'["reader"]');
    if(await visible('m_thought44')!==1)throw Error('Missing or duplicate canonical room');
    db.run("UPDATE conversations SET members=? WHERE id='side'",'  [ "author" ] ');
    if(await visible('m_thought44'))throw Error('Previous owner retained access');
    db.run("UPDATE conversations SET members=?,settings=? WHERE id='side'",'[ "reader" ]','{"noRecall":true}');
    if(await visible('m_thought44'))throw Error('Private import retained access');
    db.run("UPDATE conversations SET settings=? WHERE id='side'",'{"branchOf":"main"}');
    if(await visible('m_thought44')!==1)throw Error('Restored import missing');
    const {list,on}=first;
    const none=await fetch('/api/characters/missing-reader/recalls');
    if(none.status!==404 || !/no-store/.test(none.headers.get('cache-control'))) throw Error('Unknown character history');
    const reply=await fetch('/api/characters/author/recalls');
    if(!reply.ok || !/no-store/.test(reply.headers.get('cache-control'))) throw Error('Private response was cacheable');
    const branch=await reply.json();
    if(branch.list.length!==1 || !branch.on) throw Error('Missing branch-only history');
    return {count,coldMs,samples,on,indexes:[...indexes],rows:list.length,first:list[0],last:list.at(-1)?.id,said:list.slice(0,19).map(m=>m.said),
      privateTitle:JSON.stringify(list).includes('private title'),calls:sim.calls,
      unchanged:before===db.get('SELECT count(*) n FROM messages').n&&start===db.get('SELECT count(*) n FROM conversations').n};
  },size);
  console.log('Recall reads',JSON.stringify({rows:stats.count,coldMs:stats.coldMs,samples:stats.samples}));
  assert.ok(!stats.indexes.includes('full room scan'),'each private branch must use an index lookup');
  assert.ok(stats.indexes.includes('idx_direct_members'));
  assert.ok(stats.indexes.includes('idx_direct_imports'));
  assert.ok(stats.indexes.includes('idx_messages_evidence'));
  assert.ok(stats.indexes.includes('idx_user_direct_msg'));
  assert.equal(stats.on,false);
  assert.equal(stats.calls,0);
  assert.equal(stats.unchanged,true);
  assert.equal(stats.privateTitle,false);
  assert.equal(stats.rows,40);
  assert.equal(stats.first.id,'m_thought45');
  assert.equal(stats.last,'m_thought6');
  assert.deepEqual(stats.said.slice(9),Array(10).fill(''),'private or unreadable previews stay blank');
  assert.deepEqual(stats.said.slice(0,9),['當天 天氣 45','[圖片] 天空','[語音] 藍天','','','','當天 天氣 39','[語音]','[影片] 天空的顏色']);
  assert.equal(stats.first.items.length,5);
  assert.deepEqual(stats.first.items[0],{text:'觀測紀錄 0',why:'地點接近',title:'標題0',memoryId:'r0',mark:''});
  assert.equal(stats.first.items[1].mark,'miss');
  assert.equal(stats.first.items[4].memoryId,'');
  for (const sample of stats.samples) {
    assert.equal(sample.large,0,'conversation previews and avatars stay out of the history query');
    assert.equal(sample.details,1,'all titles resolve in one owner-filtered read');
    assert.ok(sample.reads<=4,'fixed table read budget');
  }
  console.log('✓ 40 turns, 200 references, voice, images, retracted text, variants and character isolation');
});
