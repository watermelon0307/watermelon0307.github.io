// Exercise the private comparison and persistence using actual local SQLite
// snapshots after an offline update. Network authorization is tested with
// two authenticated devices in history-messages.e2e.mjs.
import assert from 'node:assert/strict'

export async function verify(page,reboot,memories=false,library=false){
  assert.ok(!(memories&&library))
  const seed=await page.evaluate(async ({memories,library})=>{
    if(navigator.onLine)throw Error('offline required')
    const L=window.__yuwenLocal
    const api=async(path,body,method='POST')=>{
      const r=await fetch('/api/'+path,{method,headers:{'Content-Type':'application/json'},body:JSON.stringify(body)})
      if(!r.ok)throw Error(path+' '+r.status)
      return r.json()
    }
    const snapshot=async()=>{
      await L.flush()
      return L.portableFiles().get(L.mergeAccess().key).slice()
    }
    const {conversationId:room,character}=await api('characters',{name:'春淺',kind:'custom',data:{}})
    const add=async text=>memories?(await api('characters/'+character.id+'/memories',{content:text,kind:'event'})).id:
      (await api('conversations/'+room+'/insert',{text,as:'user'})).message.id
    const id=library?crypto.randomUUID():await add('等天晴再出門。')
    const other=library?crypto.randomUUID():await add('這行不帶走。')
    const world=()=>api('world-studio',undefined,'GET')
    if(library){
      const data=await world()
      data.books.push({id:crypto.randomUUID(),title:'渡口',enabled:true,entries:[
        {id,title:'行程',content:'等天晴再出門。',enabled:true},
        {id:other,title:'夢境',content:'這行不帶走。',enabled:true,dreamKind:'forest'}
      ]})
      await api('world-studio',data,'PUT')
    }
    const before=await snapshot()
    let active=id
    if(library){
      const data=await world()
      const [open,hidden]=data.books.at(-1).entries
      open.content='先去書店。'
      hidden.content='回家再看。'
      delete hidden.dreamKind
      await api('world-studio',data,'PUT')
    }else if(memories){
      active=(await api('memories/'+id,{content:'先去書店。'},'PUT')).id
      await api('memories/'+other,{content:'回家再看。'},'PUT')
    }else{
      await api('messages/'+id,{text:'先去書店。'},'PUT')
      await api('messages/'+other,{text:'回家再看。',whisper:'略過私密內容'},'PUT')
    }
    const head=await snapshot()
    const order=[]
    const load=(key,bytes)=>async settings=>{
      order.push(key+(settings?'-settings':''))
      if(!settings)return bytes
      const {memorySettings}=await import('/yw-cloud-memory.mjs')
      return memorySettings(key==='before'?{['warmth.mem.meta.'+character.id]:JSON.stringify({locks:{[other]:true}})}:{})
    }
    const compare=library?L.mergeAccess().fromLibrary:memories?L.mergeAccess().fromMemories:L.mergeAccess().fromMessages
    const preview=await compare(load('head',head),load('before',before),library?84:memories?68:67)
    if(!preview.current())throw Error('stale preview')
    const {openChoice}=await import('/yw-cloud-choice.mjs')
    const sheet=openChoice({
      earlier:true,messages:!memories&&!library,memories,library,lang:'zh-Hant',syncOn:false,
      back:()=>sheet.dispose(),
      apply:(selected,tree,dates)=>sheet.done(preview.apply(selected,tree,dates))
    })
    sheet.show({...preview,version:library?84:memories?68:67,name:'平板',at:'03/20'})
    return {id:active,order,count:preview.entries.length,memories,library}
  },{memories,library})
  assert.deepEqual(seed.order,memories?['head-settings','head','before-settings','before']:['head','before'])
  assert.equal(seed.count,1)
  const dlg=page.locator('#ywcm')
  assert.equal(await dlg.locator('input:checked').count(),0)
  await dlg.locator('summary').click()
  await dlg.locator('details[open] .copy').nth(1).waitFor()
  assert.deepEqual(await dlg.locator('.copy').allTextContents(),['等天晴再出門。','先去書店。'])
  assert.doesNotMatch(await dlg.textContent(),/這行不帶走|回家再看|略過私密內容/)
  const click=name=>dlg.locator('[data-do="'+name+'"]').click()
  await dlg.getByRole('checkbox').check()
  await click('review')
  await click('add')
  await dlg.getByText('已儲存到這台裝置').waitFor()
  await click('back')
  await page.evaluate(()=>__yuwenLocal.flush())
  await reboot()
  const result=await page.evaluate(({id,memories,library})=>{
    const db=YWVecMemApp.db
    return {
      offline:!navigator.onLine,
      chat:library?db.getSetting('world.studio',{}).books.at(-1).entries.find(e=>e.id===id).content:
        db.get(memories?'SELECT content FROM memories WHERE id=? AND retracted_at IS NULL':'SELECT content FROM messages WHERE id=?',id).content,
      copies:db.all("SELECT f.body FROM os_documents f JOIN os_merge_receipts r ON f.id=r.target WHERE r.category='excerpt' AND r.revision=?",library?84:memories?68:67)
    }
  },seed)
  assert.deepEqual(result,{offline:true,chat:'先去書店。',copies:[{body:'等天晴再出門。'}]})
  return {offline:result.offline,count:result.copies.length}
}
