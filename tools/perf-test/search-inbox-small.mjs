// A grouped preview must be identical to individually authorized reads.
// Includes real anachronistic imports: repeated timestamps, NULs and a
// second "primary" row for a now private direct channel.
export async function compareSmallRooms(page){
  const result=await page.evaluate(async()=>{
    const {db,now}=YWVecMemApp,stamp=now().getTime();
    const rooms=Array.from({length:19},(_,i)=>['room_'+(i+1),'reader_'+(i+1)]);
    const run=async(q,list=rooms)=>{
      const r=await fetch('/api/chat/previews',{method:'POST',headers:{'Content-Type':'application/json'},
        body:JSON.stringify({v:2,kind:'',rooms:list,q})});
      if(!r.ok)throw Error('Preview status '+r.status);
      const {groups,failed}=await r.json();
      return {groups,failed};
    };
    const plain=async q=>{
      const groups=[];
      let failed=0;
      for(const [slot,pair] of rooms.entries()){
        const res=await run(q,[pair]);
        failed+=res.failed;
        if(res.groups.length) groups.push({...res.groups[0],slot});
      }
      return {groups,failed};
    };
    db.tx(()=>{
      const update=(i,j,text,extra={})=>db.run('UPDATE messages SET content=?,meta=?,created_at=? WHERE id=?',
        text,JSON.stringify(extra),stamp,'read_'+i+'_'+j);
      update(1,2,'A\u0301ＢＣ');
      update(1,3,'ábc');
      update(1,4,'ＡＢＣ');
      update(3,4,'ＡＢＣ', {recalled:true});
      update(4,5,'ＡＢＣ', {hidden:true});
      update(5,4,'火車🚂抵達');
      update(6,4,'隔開\u0000之後');
      update(7,4,'長'.repeat(1200)+'段落');
      update(3,9,'\u0001\u0002三');
      update(5,5,'ΟΣ');
      update(9,3,'ὈΔΥΣΣΕΎΣ');
      db.run("UPDATE conversations SET settings=? WHERE id='room_9'",JSON.stringify({sealAt:stamp-1}));
      update(4,3,'ｶﾀｶﾅ');
      update(11,2,'隔開', {sub:'\u0000'});
      update(12,1,'\\\\\\\\"\n');
      // An unseen newer primary still prevents returning the older one.
      db.run("INSERT INTO conversations(id,type,title,members,last_message_at,created_at,settings) VALUES('shadow','direct','',?,?,?,?)",
        JSON.stringify(['reader_18']),stamp+100,stamp,JSON.stringify({hidden:true}));
    });
    await __yuwenLocal.flush();
    const sql=db.all;
    let scans=0;
    db.all=function(s,...args){
      if(s.includes('yw_inbox_page('))++scans;
      return sql.call(this,s,...args);
    };
    try{
      const results=[];
      for(const q of ['空集合一','ábc','abc','🚂','段落','三','ὀδυσσεύς','ος','かたかな','第','號訊息']){
        const fast=await run(q),original=await plain(q);
        if(JSON.stringify(fast)!==JSON.stringify(original))throw Error('Diverged batch '+results.length);
        results.push(fast.groups.length);
        if(q==='號訊息' && (!fast.failed || fast.groups.some(item=>item.slot===17)))throw Error('Exposed hidden room');
      }
      if(results.slice(1,9).some(n=>n!==1))throw Error("Missing Unicode row "+results);
      if(!scans || !db.raw.previewPages?.size)throw Error('No short room hints');
      const before=scans;
      const again=await run('空集合二');
      if(again.groups.length || scans-before>=4)throw Error('No short page reuse '+[before,scans]);
      db.run("UPDATE conversations SET settings=? WHERE id='room_9'",JSON.stringify({sealAt:stamp}));
      if((await run("ὀδυσσεύς")).groups.length)throw Error('Stale history after seal moved');
      const old=db.raw.previewPages;
      db.run("UPDATE messages SET content='空集合二' WHERE id='read_16_9'");
      if(old.size||db.raw.previewPages)throw Error('Retained an invalid directory');
      const changed=await run('空集合二');
      if(changed.groups?.[0]?.hits?.[0]?.id!=='read_16_9')throw Error('New hit missed');
      // Simulate a lost SQLite helper, which is optional for the fast path.
      db.all=function(s,...args){
        if(s.includes('yw_inbox_page('))throw Error('Unavailable');
        return sql.call(this,s,...args);
      };
      const fallback=await run('空集合二');
      if(JSON.stringify(changed)!==JSON.stringify(fallback))throw Error('Incomplete fallback');
      return {scans,results};
    }finally{db.all=sql;}
  });
  console.log('Short preview parity',JSON.stringify(result));
}
