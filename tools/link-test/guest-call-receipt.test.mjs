import assert from 'node:assert/strict'
import {readFileSync} from 'node:fs'
import {runInNewContext} from 'node:vm'
import {test} from 'node:test'

const source=readFileSync(new URL('../../os/link.js',import.meta.url),'utf8')
const begin=source.indexOf('  function groupTextReceipt('),end=source.indexOf('  async function sendDirect(',begin)
assert(begin>0&&end>begin)
const pending={kind:'text',room:'club',sender:'writer',body:'下一章呢？',meta:{reply:5},cid:'deviceA-row17'}
const message={...pending,id:17,reply:5,meta:{}}
function run({room={},local={},incoming={},pendingHere=true,uid='writer'}={}){
  const calls=[]
  const notify=runInNewContext(source.slice(begin,end)+'\nnotifyReceipt',
    {S:{me:{id:uid}},guestNudge:(C,m)=>calls.push({room:C.id,id:m.id})})
  const p={...pending,...local},m={...message,...incoming}
  const c={info:{kind:'group'},id:pending.room,pend:pendingHere?[p]:[],...room}
  return {calls,notify:fromFeed=>notify(c,p,m,fromFeed),p}
}

test('ordinary group send, echo and HTTP reply wake exactly once, in either order',()=>{
  for(const first of [false,true])for(const plain of [false,true]){
    const ctx=run(plain?{local:{meta:{}},incoming:{reply:null}}:{})
    ctx.notify(first);ctx.notify(!first);ctx.notify(first)
    assert.deepEqual(ctx.calls,[{room:'club',id:17}])
    assert(ctx.p.notified)
  }
})
test('past history, account or room switch, changed quote, mismatched text or seat cannot answer',()=>{
  for(const patch of [{pendingHere:false},{uid:'twin'},{room:{cleared:5}},{room:{cleared:18}},
      {room:{id:'different'}},{local:{notified:true}},{local:{cid:''}},
      ...[{id:0},{id:4},{id:'17'},{sender:'twin'},{room:'other'},{body:'改過了'},
        {cid:'deviceB-row17'},{kind:'bot'},{edited:'today'},{recalled:true},{reply:6},
        {reply:'5'},{reply:null},{meta:{to_guest:{owner:'twin'}}},{meta:{answered:3}}].map(incoming=>({incoming}))]){
    for(const fromFeed of [true,false]){
      const {notify,calls}=run(patch)
      notify(fromFeed)
      assert.deepEqual(calls,[],JSON.stringify(patch))
    }
  }
})
test('directed sends still require the exact seat and the ordinary private-chat path stays HTTP only',()=>{
  const role={owner:'a',key:'cloud',name:'青'}
  const d=run({local:{destination:role},incoming:{meta:{to_guest:role}}})
  d.notify(true);d.notify(false)
  assert.equal(d.calls.length,1)
  const wrong=run({local:{destination:role},incoming:{meta:{to_guest:{...role,owner:'b'}}}})
  wrong.notify(true);wrong.notify(false)
  assert.equal(wrong.calls.length,0)
  const privateChat=run({room:{info:{kind:'direct'}}})
  privateChat.notify(true)
  assert.equal(privateChat.calls.length,0)
  privateChat.notify(false)
  assert.equal(privateChat.calls.length,1)
})
