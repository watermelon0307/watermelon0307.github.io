// Uses real portable SQLite bytes within this disposable browser only.
// The authenticated transfer and review hold are covered in history-items.e2e.
import assert from 'node:assert/strict'

export async function verify(page,reboot){
  const id='offline_restore_96ad62'
  const source=await page.evaluate(async id=>{
    if(navigator.onLine)throw Error('offline required')
    const L=window.__yuwenLocal
    const api=async(path,body,method='POST')=>{
      const r=await fetch('/api/'+path,{method,headers:{'Content-Type':'application/json'},body:JSON.stringify(body)})
      if(!r.ok)throw Error(path+' '+r.status)
      return r.json()
    }
    const bytes=async()=>{
      await L.flush()
      return L.portableFiles().get(L.mergeAccess().key).slice()
    }
    await api('core/files',{op:'create',kind:'text',title:'離線稿',text:'第一頁',id})
    const task=await api('todos',{title:'筆記勘誤',note:'看第一頁',due:'2032-03-21T12:00:00Z'})
    const earlier=await bytes()
    await api('core/files',{op:'edit',id,rev:1,text:'第三頁'})
    await api('todos/'+task.id,{note:'看第三頁'},'PUT')
    const latest=await bytes()
    const order=[]
    const plan=await L.mergeAccess().fromHistory(
      ()=>{order.push('latest');return latest},
      ()=>{order.push('earlier');return earlier},7)
    if(!plan.current())throw Error('stale selection')
    const {openChoice}=await import('/yw-cloud-choice.mjs')
    const dialog=openChoice({
      earlier:true,lang:'zh-Hant',syncOn:false,
      back:()=>dialog.dispose(),
      apply:(selected,tree,dates)=>dialog.done(plan.apply(selected,tree,dates))
    })
    dialog.show({...plan,version:7,name:'平板',at:'03/20'})
    return {id:task.id,order,count:plan.entries.length}
  },id)
  assert.deepEqual(source.order,['latest','earlier'])
  assert.equal(source.count,2)
  const sheet=page.locator('#ywcm')
  const action=name=>sheet.locator('[data-do="'+name+'"]').click()
  await action('page')
  await action('review')
  assert.equal(await sheet.locator('input[data-dates]').isChecked(),false)
  await action('add')
  await sheet.getByText('已儲存到這台裝置').waitFor()
  await action('back')
  await page.evaluate(()=>__yuwenLocal.flush())
  await reboot()
  const result=await page.evaluate(({id,task})=>{
    const db=YWVecMemApp.db
    return {
      offline:!navigator.onLine,
      files:db.all("SELECT body,rev FROM os_documents WHERE id=? OR title='離線稿 (r7)' ORDER BY rev",id),
      tasks:db.all("SELECT note,due_at AS due FROM todos WHERE id=? OR title='筆記勘誤 (r7)' ORDER BY due_at",task),
      privateCopy:db.all("SELECT id FROM todos WHERE title='筆記勘誤 (r7)'")[0]?.id.startsWith('td_note_restore_'),
      receipts:db.all('SELECT category FROM os_merge_receipts WHERE revision=7 ORDER BY category').map(r=>r.category)
    }
  },{id,task:source.id})
  assert.deepEqual(result,{
    offline:true,privateCopy:true,files:[{body:'第一頁',rev:1},{body:'第三頁',rev:2}],
    tasks:[{note:'看第一頁',due:null},{note:'看第三頁',due:Date.parse('2032-03-21T12:00:00Z')}],
    receipts:['task','text']
  })
  return {checked:source.count,receipts:result.receipts,offline:result.offline}
}
