// Local SQLite service. No network fixtures, search-result stubs or live accounts.
import assert from 'node:assert/strict'
import {withAngel} from './angel-fixture.mjs'

const size=Number(process.env.FIND_ARCHIVE_ROWS||9300)
assert.ok(Number.isSafeInteger(size)&&size>=9300&&size<=500000)
await withAngel(async page=>{
  const result=await page.evaluate(async count=>{
    const db=YWVecMemApp.db
    const route=body=>fetch('/api/core/find',{method:'POST',
      headers:{'Content-Type':'application/json'},body:JSON.stringify(body)})
    const day='2026-11-01',at=+new Date(day+'T00:00:00')
    const room='mail',onDay={room,day}
    const search=async(q,options={},after)=>{
      const r=await route({op:'search',group:'groups',q,...options,after})
      if(!r.ok)throw Error([r.status,await r.text()])
      return r.json()
    }
    const add=(id,text,time,meta={},kind='text',author='user')=>db.run(
      'INSERT INTO messages(id,conversation_id,sender,kind,content,meta,created_at) VALUES(?,?,?,?,?,?,?)',
      id,room,author,kind,text,JSON.stringify(meta),time)
    for(const id of ['north','south'])angelAdd(id,{proactiveOff:true})
    for(const id of [room,'hidden'])db.run(
      "INSERT INTO conversations(id,type,title,members,settings,created_at,last_message_at) VALUES(?,'group',?,?,?,?,?)",
      id,'散步',JSON.stringify(['north','south']),id==='hidden'?'{"locked":true}':'{}',at-500,at-500)
    add('prev','跨日散步',at-1)
    add('first','咖啡 Cafe\u0301 ／ ﾊﾟﾝ ／ ＰＬＡＮ',at)
    add('note','第一封信',at+10)
    add('next','跨日散步',+new Date('2026-11-02T00:00:00'))
    // Timestamp order and insertion order differ. Large gaps in rowid must
    // not shorten a batch or skip the next actual record.
    db.run(`WITH RECURSIVE seq(n) AS (SELECT 1 UNION ALL SELECT n+1 FROM seq WHERE n<?)
      INSERT INTO messages(rowid,id,conversation_id,sender,kind,content,created_at)
      SELECT 9000+n*5,'mail'||n,'mail','user','text','第'||n||'封信',? FROM seq`,count,at+10)
    await __yuwenLocal.flush()
    const original=db.all,query=db.get
    let transferred=0,maxRows=0
    const plans=new Set()
    const explained=new Set()
    const trace=fn=>function(sql,...args){
      if(!sql.includes('FROM messages'))return fn.call(this,sql,...args)
      if(!explained.has(sql)){
        explained.add(sql)
        for(const {detail} of original.call(this,'EXPLAIN QUERY PLAN '+sql,...args))plans.add(detail)
      }
      const data=fn.call(this,sql,...args),n=Array.isArray(data)?data.length:1
      transferred+=n
      maxRows=Math.max(maxRows,n)
      return data
    }
    const checks={}
    const times=[]
    const each=(p,text)=>p.items.length===1&&p.items[0].text.includes(text)
    const queries=['café','ぱん','plan']
    db.all=trace(original);db.get=trace(query)
    try{
      for(const q of queries){
        const start=performance.now(),p=await search(q,onDay)
        times.push(Math.round(performance.now()-start))
        checks[q]=each(p,'咖啡')
      }
    }finally{db.all=original;db.get=query}
    checks.seek=[...plans].some(p=>p.includes('idx_messages_conv')&&p.includes('rowid<?'))&&
      ![...plans].some(p=>p.includes('TEMP B-TREE'))
    checks.bounded=maxRows<=192&&transferred<count
    checks.dates=!(await search('跨日散步',onDay)).items.length&&(await search('跨日散步',{room})).items.length===2
    checks.noJoin=!(await search('封信第')).items.length
    checks.normalized=each(await search('ぱん'),'ﾊﾟﾝ')
    // Rows on both sides of the small batch and large negative window,
    // surrounding a full window with no match and a missing index key.
    const ids=[0,1,11,12,191,192,193,1151,1152,1153,4312,4313,4314,4315,4316,4317,4318,4319,4320,4321,
      4322,4323,4324,4325,4326,4327,9000].map(i=>count-i)
    for(const id of ids)db.run("UPDATE messages SET content='潮汐記號 '||? WHERE id=?",id,'mail'+id)
    db.run("DELETE FROM messages WHERE id=?",'mail'+(count-2500))
    db.run("UPDATE messages SET conversation_id='hidden',content='保密片段' WHERE id='mail25'")
    db.run("UPDATE messages SET meta='{',content='保密片段' WHERE id='mail26'")
    db.run("UPDATE messages SET content=char(0)||'中段' WHERE id='mail27'")
    db.run("UPDATE messages SET content='界線'||char(1)||'辨識' WHERE id='mail28'")
    db.run("UPDATE messages SET deleted_at=?,content='保密片段' WHERE id='mail29'",at)
    add('read','[[工具 保密片段]]',at+60)
    add('wrong','保密片段',at+60,{},'text','unknown')
    add('private','保密片段',at+60,{private:true})
    add('oversized','保密片段'+'山'.repeat(22000),at+60)
    add('long','雲'.repeat(1300)+'長篇標記',at+60)
    add('speech','保密片段',at+60,{transcript:'雨後花園'},'voice','north')
    add('voice-wide','保密片段',at+60,{transcript:'Ｍｏｒｎｉｎｇ ﾗｼﾞｵ'},'voice','north')
    add('voice-long','保密片段',at+60,{transcript:'晴'.repeat(1500)+'風向轉南'},'voice','south')
    add('voice-meta','保密片段',at+60,{transcript:{bad:true}},'voice','south')
    add('voice-hidden','錄音',at+60,{transcript:'保密片段',noMem:true},'voice','south')
    add('voice-fallback','先前的錄音',at+60,{transcript:''},'voice','north')
    add('voice-cut','保密片段',at+60,{transcript:'雨聲\u0000停雨了'},'voice','north')
    add('voice-marker','保密片段',at+60,{transcript:'起風\u0001晴空'},'voice','north')
    db.run("INSERT INTO turns(id,conversation_id,active_variant,variant_count,created_at) VALUES('tied',?,1,2,?)",room,at)
    for(const n of [0,1]){
      add('turn'+n,n?'採用版本':'保密片段',at+60,{},'text','south')
      db.run("UPDATE messages SET turn_id='tied',variant=? WHERE id=?",n,'turn'+n)
    }
    for(const [label,opts] of [['all',{}],['day',onDay]]){
      const seen=[],texts=p=>p.items.map(i=>Number(i.text.split(' ')[1]))
      let prev,p=await search('潮汐記號',opts)
      while(p&&seen.length<=ids.length){
        seen.push(...texts(p))
        if(p.back&&prev){
          const back=await search('潮汐記號',opts,p.back)
          if(texts(back).join()!==texts(prev).join())throw Error('back')
        }
        prev=p
        p=p.more?await search('潮汐記號',opts,p.more):null
      }
      checks[label]=seen.join()===ids.join()
      checks[label+'Privacy']=!(await search('保密片段',opts)).items.length
      checks[label+'VoiceFold']=each(await search('morning らじお',opts),'ﾗｼﾞｵ')
      for(const q of ['採用版本','雨後花園','長篇標記','中段','辨識','第一封信',
        '風向轉南','先前的錄音','停雨了','晴空'])
        checks[label+q]=each(await search(q,opts),q)
    }
    const page=await search('潮汐記號',onDay)
    db.run("UPDATE conversations SET settings=? WHERE id=?",'{"locked":true}',room)
    checks.revoked=(await route({op:'open',ticket:page.items[0].ticket})).status===409&&
      (await route({op:'search',group:'groups',q:'潮汐記號',...onDay,after:page.more})).status===409&&
      !(await search('潮汐記號')).items.length
    checks.offline=sim.calls===0
    return {times,transferred,maxRows,checks}
  },size)
  const failed=Object.keys(result.checks).filter(k=>!result.checks[k])
  console.log('group archive',size,'after flush',result.times,'SQL rows',result.transferred,
    'maximum batch',result.maxRows,'checks',Object.keys(result.checks).length,failed)
  assert.deepEqual(failed,[])
})
