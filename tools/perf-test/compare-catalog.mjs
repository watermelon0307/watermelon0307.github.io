// Compare two trusted local WARMTH entries with the same production catalog
// and browser fixture. Timed regions exclude setup and correctness checks.
// See docs/universe/catalog-startup.md for the procedure and interpretation.
import assert from 'node:assert/strict'
import {readFile,writeFile} from 'node:fs/promises'
import {resolve} from 'node:path'
import {fileURLToPath} from 'node:url'
import {localBrowser} from '../check/browser-fixture.mjs'
import {readLibrary} from '../roles/library.mjs'
import {loadRosterPage} from './role-migration-fixture.mjs'

assert.ok(process.env.RECORE_BASE,'Set RECORE_BASE to the previous WARMTH tree')
const old=resolve(process.env.RECORE_BASE)
const next=fileURLToPath(new URL('../../',import.meta.url))
const before=await readFile(resolve(old,'index.app.js'),'utf8')
const after=await readFile(resolve(next,'index.app.js'),'utf8')
const {cards,links,bytes}=readLibrary(after)
const previous=readLibrary(before)
assert.ok(bytes.equals(previous.bytes),'Catalog versions differ')
assert.equal(JSON.stringify(links)===JSON.stringify(previous.links),true,'Relationship versions differ')
const trials=Number(process.env.RECORE_RUNS||48), warm=6
assert.ok(Number.isInteger(trials) && trials>0 && trials<=200)
const sizes=['fresh','reopen','few','many','mixed']
const ids=cards.map(x=>x.id)
const edges=links.map(([a,b])=>[a,b])
const errors=[],states=[],rows=[]
try{
  for(const source of [before,after]){
    const state=await localBrowser()
    states.push(state)
    const {page}=state
    page.on('pageerror',e=>errors.push(e.name))
    await loadRosterPage(state,source)
    await page.evaluate(({ids,edges})=>{
      const {create,run,seed}=__catalogProbe
      const db=create()
      const e={...YWVecMemApp,db,now:()=>new Date(1798804800000),bus:{publish(){}}}
      run(e)
      const pairs=edges.map(([a,b])=>[a,b,'測試同學','測試同事'])
      let main
      const cuts=pairs.filter((_,idx)=>idx%29===1).map(([a,b])=>[a,b])
      window._mount=(which)=>{
        if (main?.db)main.db.raw.close()
        const ctx={...e,db:create()}
        main=ctx
        const {db}=ctx
        if(which==='reopen'||which==='fresh') {run(ctx);return}
        const insert=which==='few'?ids.slice(0,16):ids
        db.tx(()=>{
          for(const id of insert)db.run("INSERT INTO characters(id,kind,name,data,created_at,updated_at) VALUES(?,'custom','測試','{}',1,1)",id)
          for(const [a,b] of edges)db.run("INSERT INTO relations(a,b,description) VALUES(?,?,'手動修改')",a,b)
        })
      }
      window._go=(which,n)=>{
        const local=main.db
        const empty=which==='fresh'
        const statuses=[]
        let total=0
        for(let i=0;i<n;i++){
          if(empty)local.run("DELETE FROM settings")
          if(which==='mixed')local.tx(()=>{for(const [a,b]of cuts)local.run("DELETE FROM relations WHERE a=? AND b=?",a,b)})
          const then=performance.now()
          if(which==='fresh'||which==='reopen')run(main)
          else seed(main,pairs)
          total+=performance.now()-then
          if(empty||which==='reopen'){
            statuses.push([local.get("SELECT COUNT(*) n FROM settings").n,local.get("SELECT COUNT(*) n FROM characters").n])
          }else{
            statuses.push([local.get("SELECT COUNT(*) n FROM relations").n,local.get("SELECT COUNT(*) n FROM relations WHERE description='手動修改'").n])
          }
        }
        const view=which==='fresh'||which==='reopen'?local.all("SELECT key,value FROM settings ORDER BY key"):local.all("SELECT * FROM relations ORDER BY a,b")
        return {elapsed:total,counts:statuses,view}
      }
    },{ids,edges})
  }
  for(const who of sizes){
    const n=({fresh:4,reopen:10,few:12,many:2,mixed:2})[who]
    for(const state of states)await state.page.evaluate(k=>_mount(k),who)
    const xs=[]
    for(let i=0;i<trials+warm;i++){
      const result=[null,null]
      for(const side of i%2?[1,0]:[0,1]){
        result[side]=await states[side].page.evaluate(args=>_go(...args),[who,n])
      }
      assert.deepEqual(result[0].counts,result[1].counts)
      assert.equal(JSON.stringify(result[0].view)===JSON.stringify(result[1].view),true,'content')
      if(i>=warm)xs.push(result.map(r=>Math.round(r.elapsed*1000/n)/1000))
    }
    const summary=[0,1].map(v=>{
      const values=xs.map(row=>row[v]).sort((a,b)=>a-b)
      return [0.5,0.75,.95,1].map(p=>values[Math.ceil(p*values.length)-1])
    })
    console.log(who,JSON.stringify(summary),xs.filter(x=>x[0]>x[1]).length)
    rows.push({name:who,n,summary,xs})
  }
  assert.deepEqual(errors,[])
  if(process.env.RECORE_OUT){
    // Export timings and counts alone, never labels or profile fields.
    const report={rows,cards:ids.length,links:edges.length,trials}
    await writeFile(process.env.RECORE_OUT,JSON.stringify(report,null,2)+'\n',{flag:'wx'})
  }
}finally{
  for(const {browser,srv} of states){
    try{ await browser.close() }finally{srv.close()}
  }
}
