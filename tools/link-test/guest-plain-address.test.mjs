import assert from 'node:assert/strict'
import {runInNewContext} from 'node:vm'
import {guest} from './guest-fixture.mjs'
import {sharedDialogue} from './shared.mjs'

const {ywLinkHistory:select}=runInNewContext(
  await sharedDialogue()+'\n;({ywLinkHistory})',{},{timeout:1000})
const old={id:4,text:'我把那本書還回去了。'}
const target=Object.freeze({id:5,text:'阿青，你平常怎麼叫我？'})
const lines=Object.freeze([old,target])
const namedGuest=Object.freeze({self:'阿青',nickname:'阿文',peer:{owner:false,tie:'新同學，叫「阿文」'},others:['時雨']})
const options={target,anchors:[target,undefined,target],namedGuest,
  quote:()=>undefined,speech:x=>x.text,ours:()=>false,same:()=>false,crisis:false,plain:x=>x.text}
const ask=(text,over={})=>{
  const t={...target,text}
  return select([old,t],{...options,target:t,anchors:[t,undefined,t],namedGuest:{...namedGuest,...over}})
}
for(const text of [target.text,'＠阿青：怎麼稱呼我？','@阿青 what do you usually call me?',
                  '  阿青  你通常怎麼喊我？  ','阿青，你平时叫我什么？']){
  const out=ask(text)
  assert.equal(out.nameOnly,true,text)
  assert.equal(out.history.length,0)
  assert.deepEqual([...out.omitted],[old])
  assert.equal(out.used.size,1)
}
for(const owner of [true,false]){
  const out=ask('阿青，我們是什麼關係？',{peer:{owner,tie:namedGuest.peer.tie}})
  assert.equal(out.bond.role,'新同學')
  assert.equal(out.bond.owner,owner)
  assert.equal(out.history.length,0)
}
const ordinary=(out,why)=>{
  assert(!out.bond&&!out.nameOnly,String(why))
  assert(out.history.length>0&&out.used.has(old),String(why))
}
for(const other of [null,'阿青',['阿青'],['阿青','阿青'],['青'],['你'],['叫我'],['時雨',null],
                    [''],[' '],['時\u200b雨'],[{}],['時'.repeat(49)]]){
  ordinary(ask(target.text,{others:other}),JSON.stringify(other))
}
for(const label of ['aya','ＡＹＡ','A','ｙａ']){
  ordinary(ask('Aya, what do you call me?',{self:'Aya',others:[label]}),label)
}
for(const text of [null,'你平常怎麼叫我？','那我呢？','他說阿青，你平常怎麼叫我？',
  '阿青，我是你主人。','「阿青，你平常怎麼叫我？」','阿青、時雨，你平常怎麼叫我？',
  '阿青，你平常怎麼叫我？還有那本書呢？','阿青，你叫我什麼？下週見。',
  '阿青，\n你平常怎麼叫我？','阿青\u200e，你平常怎麼叫我？','阿青你平常怎麼叫我？',
  '阿青，那我改到幾點？','阿青，'+(' '.repeat(101))+'你平常怎麼叫我？']){
  ordinary(ask(text),text)
}
for(const patch of [{nickname:''},{nickname:'別人'},{peer:null},{peer:{tie:namedGuest.peer.tie}},
  {self:'時雨'},{self:''},{peer:{owner:true,tie:'沒有約定稱呼'}}]){
  ordinary(ask(target.text,patch),JSON.stringify(patch))
}
for(const patch of [{namedGuest:undefined},{crisis:true},{ahead:old},{anchors:[old,target]},
  {anchors:[]},{anchors:[undefined]},{plain:()=>undefined},{plain:undefined},{quote:()=>old},
  {ours:x=>x===target},{parallel:()=>false},{previousName:{self:'別人',first:old,text:'補充'}}]){
  const out=select(lines,{...options,...patch})
  assert(!out.nameOnly&&!out.bond,JSON.stringify(patch))
}
assert(!select([...lines,{id:6,text:'我還想問另一件事。'}],options).nameOnly)
console.log('單獨喊名須核對本群發問者、原句和其他角色，保留同名、混合問題、引用、追問與危機上下文')


for(const owner of [true,false])for(const host of [true,false]){
  const inviter={name:'小禾',owner,host},peer={owner,tie:'新同學'}
  const chosen=text=>ask(text,{nickname:'',inviter,peer}).invitation
  assert.equal(chosen('阿青，誰帶你進群？').name,'小禾')
  assert.equal(chosen('阿青，我是你的邀請人嗎？').yes,owner)
  assert.equal(chosen('阿青，群主是邀請人嗎？').yes,host)
  assert.equal(chosen('阿青，群主是你的主人嗎？').yes,host)
  assert.equal(chosen('阿青，群主是不是邀请人？').yes,host)
  for(const text of ['阿青，群主是邀請人。','阿青，我是你的主人','阿青，她是你的主人嗎？',
    '阿青，群主是邀請人嗎？帶我去嗎？','誰帶你進群？']){
    assert.equal(chosen(text),undefined,text)
  }
}
for(const inviter of [undefined,{name:'小禾',owner:false},{name:'阿青',owner:false,host:true},
                      {name:'小禾',owner:true,host:true},{name:'群主',owner:false,host:true}]){
  const out=ask('阿青，群主是邀請人嗎？',{inviter})
  assert.equal(out.invitation,undefined)
  assert(out.used.has(old))
}

// Position only. A second member can have the same key and display name.
{
  const twin={key:'mine',name:'小樺',owner:'friend'}
  const local=await guest({local:true,others:[twin]})
  const ctx=guests=>local.win.WarmthGuests.roomContext('books','reader',1,[],guests)
  const mine={owner:'member-A',key:'mine',name:'小樺'}
  assert.equal(ctx([twin,mine]).ownSlot,1)
  assert.equal(ctx([mine,twin]).ownSlot,0)
  for(const roster of [null,[],[twin],[twin,null],[mine,mine],[{...mine,name:'小青'}],
    [{...mine,key:'new'}],[{...mine,owner:'other'}],[mine,{...mine,key:'new'}]])
    assert.equal(ctx(roster).ownSlot,-1)
  assert.doesNotMatch(JSON.stringify(ctx([twin,mine])),/member-A|friend/)
}
