// Full and built-in sticker reads use the same disposable SQLite database.
import assert from 'node:assert/strict'
import {withAngel} from './angel-fixture.mjs'

await withAngel(async page=>{
  const result=await page.evaluate(async()=>{
    const db=YWVecMemApp.db
    db.tx(()=>{
      for(let i=0;i<40;i++)db.run('INSERT INTO sticker_cats(id,name,sort,cover,created_at) VALUES(?,?,?,?,?)',
        'lib'+i,'分類'+i,Math.floor(i/2),i===1?'f40':i===2?'missing':i===3?null:'f'+(i+390),44)
      db.run("WITH RECURSIVE s(i) AS (SELECT 0 UNION ALL SELECT i+1 FROM s WHERE i<4095) "+
        "INSERT INTO stickers_ai(id,name,url,meaning,created_at,character_id,cat_id) "+
        "SELECT 'f'||i,'私人'||i,'/uploads/demo'||i,'不能在背景載入',100,'actor'||i%31,'lib'||(i%39) FROM s")
      db.run("INSERT INTO stickers_ai(id,name,url,meaning,created_at) VALUES('a','夜','/assets/stk/s002.webp?v=3','筆記',2),"+
        "('b','光','https://warmth.test/os/assets/stk/s001.webp','',1),('c','日','/assets/stk/s001.webp.old','',2)")
    })
    const truth=db.all('SELECT * FROM sticker_cats ORDER BY sort,created_at,id').map(c=>{
      const members=db.all('SELECT * FROM stickers_ai WHERE cat_id=? ORDER BY created_at,id',c.id)
      const picked=members.find(x=>x.id===c.cover)
      return {id:c.id,name:c.name,sort:c.sort,cover:picked?.id||null,coverUrl:(picked||members[0])?.url||'',count:members.length}
    })
    async function sample(route,body,method) {
      const reads=[],raw=db.raw,prior=raw.prepare
      raw.prepare=function(sql){
        if(/\bsticker(s_ai|_cats)\b/i.test(sql))reads.push(sql)
        return prior.apply(this,arguments)
      }
      try {
        const response=await fetch('/api/'+route,body?{method:method||'POST',headers:{'content-type':'application/json'},body:JSON.stringify(body)}:{})
        const text=await response.text()
        if(!response.headers.get('content-type')?.includes('json'))throw Error(route+' '+response.status+' '+text.slice(0,80))
        const data=JSON.parse(text)
        return {data,count:reads.length,size:new TextEncoder().encode(text).length,status:response.status}
      } finally {raw.prepare=prior}
    }
    const small=await sample('sticker-lib?view=builtin'),big=await sample('sticker-lib')
    const flag=big.data.stickers.find(s=>s.id==='f0')
    const key=big.data.revision
    const readKnown=revision=>sample('sticker-lib?known='+encodeURIComponent(revision))
    db.setSetting('test:unrelated',true)
    await __yuwenLocal.flush()
    const warm=await readKnown(key)
    db.setSetting('stickers_off',['f14'])
    const changed=await readKnown(key)
    // Imported data can also be written below the application wrapper.
    db.raw.db.run("UPDATE stickers_ai SET name='新名字' WHERE id='f14'")
    const direct=await readKnown(changed.data.revision)
    db.raw.db.run("CREATE TEMP TRIGGER touch_stickers AFTER INSERT ON settings WHEN NEW.key='test:with-trigger' BEGIN UPDATE stickers_ai SET name='觸發更新' WHERE id='f14'; END")
    db.setSetting('test:with-trigger',true)
    const triggered=await readKnown(direct.data.revision)
    db.raw.db.run('DROP TRIGGER touch_stickers')
    const prior=window.YWIdn
    let denied
    try {
      window.YWIdn={isCurrent:()=>false}
      const blocked=await readKnown(triggered.data.revision)
      denied=[blocked.status,!!blocked.data.stickers,!!blocked.data.unchanged]
    } finally {window.YWIdn=prior}
    db.setSetting('stickers_off',[])
    const pair=await sample('sticker-cats/lib1',{name:'不能只改一半',cover:'f0'},'PUT')
    const unchanged=db.get("SELECT name FROM sticker_cats WHERE id='lib1'").name
    const ok=await sample('sticker-cats/lib1',{name:'新名稱',cover:'f1'},'PUT')
    const ids=Array.from({length:498},(_,i)=>'f'+i)
    const move=await sample('stickers/move',{catId:'lib39',ids:[...ids,'f1','missing']})
    const moved=db.get("SELECT COUNT(*) n FROM stickers_ai WHERE cat_id='lib39'").n
    const reject=await sample('stickers/move',{catId:'wrong',ids})
    const sorted=await sample('sticker-cats/order',{ids:['lib39','lib39','lib0']})
    const reordered=sorted.data.cats.find(x=>x.id==='lib39')
    const after=await sample('sticker-lib')
    const everyone=await sample('stickers/move',{catId:null,ids:['f0','unknown',...Array.from({length:4096},(_,i)=>'f'+i)]})
    const remain=db.get("SELECT COUNT(*) AS n FROM stickers_ai WHERE cat_id IS NOT NULL").n
    const index=db.all('EXPLAIN QUERY PLAN SELECT id,url FROM stickers_ai WHERE cat_id=? ORDER BY created_at,id LIMIT 1','lib0').map(r=>r.detail)
    return {
      small:[small.count,small.size,small.data.stickers.length],full:[big.count,big.size,big.data.stickers.length],
      known:[warm.status,warm.size,warm.count,warm.data.unchanged,!!warm.data.stickers,
        !!key&&warm.data.revision===key,changed.data.revision!==key,changed.data.off?.includes('f14'),
        direct.data.stickers?.find(s=>s.id==='f14')?.name,triggered.data.stickers?.find(s=>s.id==='f14')?.name,denied],
      samples:small.data.stickers.length<10?small.data.stickers:null,
      cats:big.data.cats,truth,flag,
      pair:[pair.status,unchanged,ok.status,ok.data.name,ok.data.cover,ok.count],
      move:[move.count,move.data.moved,moved,reject.status,reordered.count,reordered.coverUrl],
      after:after.data.stickers.length,brand:after.data.cats.find(x=>x.id==='lib1'),
      index,models:sim.calls,all:[everyone.count,everyone.data.moved,remain]
    }
  })
  const {cats,truth,flag,samples,brand,...summary}=result
  console.log(JSON.stringify(summary))
  assert.deepEqual(cats,truth)
  assert.ok(summary.known[1]<100)
  assert.deepEqual(summary.known.slice(2),[0,true,false,true,true,true,'新名字','觸發更新',[409,false,false]])
  assert.deepEqual(summary.pair.slice(0,5),[400,'分類1',200,'新名稱','f1'])
  assert.ok(summary.pair[5]<=5)
  assert.deepEqual(summary.move.slice(1),[498,498,404,498,'/uploads/demo429'])
  assert.ok(summary.move[0]<=3)
  assert.equal(brand.cover,null)
  assert.equal(summary.small[2],2)
  assert.ok(summary.small[0]===1&&summary.small[1]<500)
  assert.deepEqual(samples,[{id:'a',name:'夜',url:'/assets/stk/s002.webp?v=3'},{id:'b',name:'光',url:'https://warmth.test/os/assets/stk/s001.webp'}])
  assert.equal(summary.full[2],4099)
  assert.equal(summary.full[0],2)
  assert.equal(summary.after,4099)
  assert.equal(flag.meaning,'不能在背景載入')
  assert.ok(summary.index.some(v=>v.includes('idx_sticker_category')))
  assert.deepEqual(summary.all,[2,4096,0])
  assert.equal(summary.models,0)
})
