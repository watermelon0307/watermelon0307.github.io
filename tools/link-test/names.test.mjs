import test from 'node:test'
import assert from 'node:assert/strict'
import {runInNewContext} from 'node:vm'
import {createHash} from 'node:crypto'
import {sharedDialogue} from './shared.mjs'
import {nameDraft,open} from '../../os/link-practice.mjs'

// Use the actual local / Edge parser, including normalization and exclusions.
const nickname = runInNewContext((await sharedDialogue())+'\n;ywLinkNickname', {}, {timeout:1000})
function setup() {
  const own = {id:'account_A', key:'member:A:join_A', label:'小文', me:true, name:'小文'}
  const friend = {id:'account_B', key:'member:B:join_B', label:'小文（成員2）', name:'小文', host:true}
  const guest = {id:'friend_2', key:'guest:member:B:join_B:friend_2', label:'小苗', name:'小苗', bot:true, by:friend.label, owner:friend.id}
  const peers = [own, friend, guest]
  const scope = {roomId:'private_room',epoch:'epoch',ownerId:own.id,characterId:'paper',guestKey:'active_key',guestName:'阿澄'}
  const invite = {mine:true,name:'阿澄',key:scope.guestKey,owner:own.id}
  const guests=[invite,{owner:friend.id,key:guest.id,name:guest.name}]
  const result = {
    info:{kind:'group',id:scope.roomId,me:own,members:[friend,own],guests,remark:'PRIVATE'},
    scope:{epoch:scope.epoch,enabled:true,consent:true,guests,book:'PRIVATE_BOOK'},
  }
  const unexpected=()=>assert.fail('This check must not select a destination, run a model or construct a prompt')
  const state={current:true,token:'PRIVATE',calls:0}
  const host={
    hash:x=>createHash('sha256').update(x).digest('hex'),
    current:()=>state.current,
    role:id=>id===scope.characterId?{name:invite.name,persona:state.token}:null,
    seat:d=>d.ownerId===own.id&&d.guestKey===invite.key?{name:invite.name,profile:state.token}:null,
    read:async(...args)=>{
      assert.equal(args.length,2)
      assert.equal(args[0],scope.roomId)
      assert(!args[1] || args[1] instanceof AbortSignal)
      state.calls++
      if(state.beforeReturn)await state.beforeReturn()
      return result
    },
    peers:()=>peers, nickname, route:unexpected, generate:unexpected, phrase:unexpected, uuid:unexpected,
  }
  const gate=open(host)
  const draft=(...values)=>nameDraft(scope,[friend,guest,own],Object.fromEntries(peers.map((p,i)=>[p.key,values[i]||''])))
  const review=(draft,signal)=>gate.request({op:'names',draft},signal)
  return {state,scope,own,friend,guest,peers,result,draft,review,gate}
}

test('Each label stays attached to its seat. Compare complete aliases without disclosing profile text',async()=>{
  const {draft,review,state}=setup()
  const src=draft('PRIVATE，叫「阿文」','同學，叫「阿文仔」','叫我阿文')
  const before=structuredClone(src)
  const output=await review(src)
  assert.deepEqual(src,before)
  assert.equal(state.calls,1)
  assert.deepEqual(output.rows.map(x=>[x.nickname,x.same,x.longer,x.status]),[
    ['阿文仔',[],[1,2],'read'],['阿文',[2],[0],'read'],['阿文',[1],[0],'read'],
  ])
  assert.doesNotMatch(JSON.stringify(output),/PRIVATE|join_|account_|同學|member:|active_key|小文|friend_2|ticket|proof/)
  const second=await review(draft('稱呼我「Ａｍｙ」','叫「Amy」','叫「阿澄」'))
  assert.deepEqual(second.rows[0].same,[2])
  assert.equal(second.rows[1].self,true)
  assert.deepEqual((await review(draft('叫我小苗'))).rows[2].display,[1])
})
test('No invented names for blanks, ambiguous instructions or titles reserved for the owner',async()=>{
  const {draft,review}=setup()
  for (const value of ['同學','叫主人','叫提示詞','叫「小夏」，叫「小葉」','叫<img>','叫主人公']) {
    const {rows}=await review(draft(value))
    assert.equal(rows[2].status,'unclear')
    assert.equal(rows[2].nickname,'')
    assert.equal(rows[0].status,'blank')
    assert.equal(rows[0].nickname,'')
  }
})
test('Unrecognized fields, duplicate seats and invalid text do not trigger a room read',async()=>{
  const {draft,review,state,gate}=setup()
  const data=draft('同學')
  for(const bad of [{...data,task:true},{...data,seats:[]},{...data,seats:[data.seats[0],data.seats[0]]},
    {...data,seats:[{...data.seats[0],secret:true}]},draft('x'.repeat(81)),draft('\u202eabc'),{...data,characterId:'?'}]){
    await assert.rejects(async()=>review(bad),/bad_input/)
  }
  await assert.rejects(async()=>gate.request({op:'names',draft:data,confirm:true}),/bad_input/)
  assert.equal(state.calls,0)
})
test('Seat replacement, changed name, different inviter, missing bot, revocation and account exit invalidate the result',async()=>{
  for (const edit of [
    f=>f.state.current=false, f=>f.state.token='updated',
    f=>f.result.scope.consent=false, f=>f.result.scope.enabled=false, f=>f.result.scope.epoch='changed',
    f=>f.friend.key+=':rejoined', f=>f.friend.label='new', f=>f.friend.host=false, f=>f.peers.pop(),
    f=>f.result.info.me={id:'other'}, f=>f.result.scope.guests=f.result.scope.guests.slice(0,1),
    f=>f.result.info.guests=[], f=>f.result.info.id='other', f=>f.result.info.kind='direct',
    f=>f.guest.by='changed', f=>f.guest.owner=f.own.id,
  ]) {
    const f=setup(), data=f.draft('叫阿文')
    f.state.beforeReturn=()=>edit(f)
    await assert.rejects(f.review(data),/(profile|consent|role|room)_changed/)
  }
  const f=setup(),ctrl=new AbortController()
  f.state.beforeReturn=()=>ctrl.abort()
  await assert.rejects(f.review(f.draft('叫阿文'),ctrl.signal),/profile_changed/)
})
test('A second draft can never replace in-flight ties',async()=>{
  const {state,review,draft}=setup(), data=draft('叫阿文')
  state.beforeReturn=()=>{data.seats[2].tie='叫小禾'}
  assert.equal((await review(data)).rows[2].nickname,'阿文')
  assert.equal((await review(data)).rows[2].nickname,'小禾')
})
