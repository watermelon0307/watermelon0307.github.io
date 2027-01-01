import assert from 'node:assert/strict'

// Exercise the actual sheet with a delayed role list and a held response.
// The disposable profile contains a mix of enabled and disabled stickers.
export async function verifyCategory(page,chat) {
  const role=await page.evaluate(()=>{
    const db=YWVecMemApp.db
    const role=db.get("SELECT id FROM characters WHERE kind <> 'npc' LIMIT 1").id
    db.tx(()=>{
      db.run("INSERT INTO sticker_cats(id,name,sort,created_at) VALUES('set1','天空',7,1)")
      const image='data:image/gif;base64,R0lGODlhAQABAAD/ACwAAAAAAQABAAACADs='
      for(let i=0;i<36;i++)db.run("INSERT INTO stickers_ai(id,name,url,meaning,character_id,created_at,cat_id) VALUES(?,?,?,'',?,?,'set1')",
        'item_'+i,'雲'+i,image,role,i)
      db.setSetting('stickers_off',['item_0','outside'])
    })
    return role
  })
  const snap=()=>page.evaluate(()=>{
    const db=YWVecMemApp.db
    return [db.get("SELECT name,cover FROM sticker_cats WHERE id='set1'"),
      db.all("SELECT DISTINCT character_id FROM stickers_ai WHERE cat_id='set1'").map(r=>r.character_id),
      db.getSetting('stickers_off',[]).sort()]
  })
  // A transient failure must not cause a retry loop, fall back to a single
  // character's library or silently present the partial list for editing.
  await chat.evaluate(()=>{
    const read=WOS.api
    window.libProbe={full:0,partial:0}
    WOS.api=async function(path){
      if(path==='/api/sticker-lib' && ++libProbe.full===1)throw Object.assign(new Error('unavailable'),{status:503})
      if(/^\/api\/characters\/[^/]+\/stickers$/.test(path))libProbe.partial++
      return read.apply(this,arguments)
    }
  })
  await chat.locator('.stkbtn[aria-label*="表情包"]').click()
  await chat.locator('.stkt [aria-label^="我的表情包"]').click()
  const retry=chat.locator('.stkc[aria-label^="重新"]')
  await retry.waitFor()
  assert.deepEqual(await chat.evaluate(()=>libProbe),{full:1,partial:0})
  await retry.click()
  await chat.locator('.stkt [aria-label*="全部 36 "]').waitFor()
  assert.deepEqual(await chat.evaluate(()=>libProbe),{full:2,partial:0})
  await chat.locator('.stkc[aria-label^="整理我的"]').click()
  await chat.locator('.sp-mgr [data-x="mcat"][data-v="set1"]').waitFor()
  await chat.locator('.sp-mgr [data-x="cats"]').click()
  const open=chat.locator('.sp-catl [data-x="cset"][data-id="set1"]')
  await open.waitFor()
  await chat.evaluate(()=>{
    const real=WOS.api
    window.probe={hold:true,calls:[],lookups:[],old:0}
    WOS.api=async function(path,opt){
      // Background checks can read a single active character, independently
      // of both pickers. Only intercept the collection request.
      if((path==='/api/characters' || path.startsWith('/api/characters?')) && !opt?.body){
        probe.lookups.push(path)
        if(probe.hold)await new Promise(resolve=>probe.resume=resolve)
      }
      if(path==='/api/sticker-cats/set1/changes'){
        probe.calls.push(opt.body.changes)
        const result=await real.apply(this,arguments)
        if(probe.defer)await new Promise(resolve=>probe.ack=resolve)
        return result
      }
      if(/\/(off|assign)$/.test(path)&&opt?.body)probe.old++
      return real.apply(this,arguments)
    }
  })
  await open.click()
  const sheet=chat.locator('.sp-cset'),who=sheet.locator('[data-who]'),on=sheet.locator('[data-on]'),save=sheet.locator('[data-x="save"]')
  await chat.waitForFunction(()=>!!probe.resume)
  assert.equal(await who.isDisabled(),true)
  assert.equal(await who.inputValue(),role)
  assert.equal(await on.evaluate(v=>v.indeterminate),true)
  await sheet.locator('[data-n]').fill('晴天')
  await save.click()
  await sheet.waitFor({state:'detached'})
  await chat.evaluate(()=>{probe.hold=false;probe.resume()})
  assert.deepEqual(await snap(),[{name:'晴天',cover:null},[role],['item_0','outside']])
  assert.deepEqual(await chat.evaluate(()=>probe.calls),[{name:'晴天'}])
  await chat.waitForFunction(()=>document.querySelector('.sp-catl .sp-crow b')?.textContent==='晴天')
  await open.click()
  await chat.waitForFunction(()=>!document.querySelector('.sp-cset [data-who]')?.disabled)
  await who.selectOption('')
  await on.evaluate(el=>{el.indeterminate=false;el.checked=false;el.dispatchEvent(new Event('change',{bubbles:true}))})
  await sheet.locator('[data-x="cov"][data-v="item_4"]').click()
  await chat.evaluate(()=>{probe.defer=true})
  await save.evaluate(el=>{el.click();el.click()})
  await chat.waitForFunction(()=>!!probe.ack)
  assert.equal(await save.isDisabled(),true)
  assert.equal(await sheet.getAttribute('aria-busy'),'true')
  const result=await chat.evaluate(()=>{
    const {calls,lookups,old}=probe
    probe.ack()
    return {calls,lookups,old}
  })
  await sheet.waitFor({state:'detached'})
  assert.deepEqual(result.calls,[{name:'晴天'},{cover:'item_4',characterId:null,off:true}])
  assert.equal(result.old,0)
  assert.ok(result.lookups.length>=2&&result.lookups.every(path=>path==='/api/characters?view=labels'))
  assert.deepEqual(await snap(),[{name:'晴天',cover:'item_4'},[null],['outside',...Array.from({length:36},(_,i)=>'item_'+i)].sort()])
  console.log('PASS delayed labels, preserving mixed permissions on rename, one combined category write, double click guard')
}
