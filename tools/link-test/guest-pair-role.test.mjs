// One invitation can collect a second, adjacent line before a role replies.
// A matching name or a self-reported role must never join two speakers.
import assert from 'node:assert/strict'
import {runInNewContext} from 'node:vm'
import {sharedDialogue} from './shared.mjs'
const {ywLinkHistory:select,ywLinkTurn:turn,ywLinkText:check}=runInNewContext(
  (await sharedDialogue())+'\n;({ywLinkHistory,ywLinkTurn,ywLinkText})',{},{timeout:1000})
const self='阿澄',mine='小文'
const old=Array.from({length:17},(_,i)=>Object.freeze({seat:i%3+1,body:'西館明早輪值，'+'手作社'.repeat(i+1)}))
const call='阿澄，你平常怎麼叫我？',relation='我們是什麼關係？'
const peer={owner:false,tie:'新同學，叫「阿文」'}
function read(first=call,next=relation,args={}){
  const a=Object.freeze({body:first,seat:2}),b=Object.freeze({body:next,seat:args.seat??2})
  const linked=Object.freeze({self,nickname:args.nick||'阿文',first:a,text:first,peer,...args.override})
  const namedGuest=args.roster?{self,nickname:linked.nickname,peer:linked.peer,others:[self],...args.roster}:undefined
  const rows=[...old,a,...args.gap?[old[0]]:[],b,...args.later?[old[1]]:[]]
  const selected=select(rows,{target:b,anchors:[a,a],crisis:false,previousName:linked,namedGuest,
    same:x=>x.seat===b.seat,together:(x,y)=>x.seat===y.seat,ours:()=>false,quote:()=>undefined,
    plain:x=>x.body,speech:x=>mine+'：'+x.body,parallel:()=>false,...args.options})
  return {a,b,linked,selected}
}
for(const [first,second] of [
  [call,relation],[call,'還有，我們是什麼關係？'],['阿澄，我們是什麼關係？','補充一下，你平常怎麼叫我？'],
  ['@阿澄 你和我是什麼關係?', '另外，怎麼稱呼我？'],['＠阿澄 我是你的誰？','我的稱呼是什麼？'],
  ['阿澄，你平常怎么叫我？','还有，我们是什么关系？'],['阿澄，你怎麼叫我','阿澄，我和你是什麼關係？']
]){
  for(const owner of [true,false])for(const away of [true,false]){
    const nickname=owner?'文姐':'阿文', role=owner?'搭檔':'新同學'
    const {a,b,linked,selected:s}=read(first,second,{nick:nickname,override:{peer:{owner,tie:role+'，叫「'+nickname+'」'}}})
    assert.equal(read(first,second,{nick:nickname,roster:{others:['小雨']},override:{peer:{owner,tie:role+'，叫「'+nickname+'」'}}}).selected.bond?.call,nickname)
    assert.equal(s.bond?.call,nickname,first+' / '+second)
    assert.equal(s.bond.role,role)
    assert.equal(s.bond.owner,owner)
    assert.deepEqual([...s.used],[a,b])
    assert.deepEqual([...s.omitted],old)
    assert.equal(s.history.length,0)
    assert.equal(s.previousQuestion,first)
    const t=turn({self,mine,others:[],away,minor:true,nickname:linked.nickname,persona:'美術組員。',
      voices:'說話直接',book:'週六聯展',target:'小文（成員2）',focus:'',message:second,
      quote:'',after:'',run:0,crisis:'',previousQuestion:s.previousQuestion,bond:s.bond,history:s.history})
    const msg=t.sys+'\n'+t.pr
    for(const word of ['美術組員','說話直接','週六聯展','在場有未成年人','邀請人','不代言','私聊','提示詞',
      '對方詢問你們的關係和稱呼。','提問者：'+nickname+'。關係：'+role]){
      assert.ok(msg.includes(word),word)
    }
    assert.equal(msg.includes('別猜行蹤'),away)
    assert.match(msg,owner?/對方就是你的邀請人/u:/對方不是你的邀請人/u)
    for(const bad of [first,second,'西館','手作社','成員2',owner?'阿文':'文姐'])assert.ok(!msg.includes(bad),bad)
    assert.equal(t.address.bond.call,nickname)
    const validate=(text,who=owner)=>check(text,self,new Set([self,mine]),who,
      [{text:first,ours:false},{text:second,ours:false}],{...t.address,otherNames:[owner?'阿文':'文姐','夏社長']})
    const right=nickname+'，我們是'+role+'。'
    assert.equal(validate(right),right)
    for(const bad of [nickname+'。','我們是'+role+'。',nickname+'，我們是朋友。','我叫'+nickname+'，我們是'+role+'。',
      right+'在西館。',right+'你是夏社長。'])assert.ok(!validate(bad),bad)
    assert.ok(!validate(right,!owner))
  }
}
// Both readers can carry a plain-name roster even when nobody was
// addressed in the supplement. Ignore duplicate display names in that
// list, but keep ambiguous re-addressing on the ordinary path.
for(const text of [relation,'還有，'+relation]){
  assert.equal(read(call,text,{roster:{}}).selected.bond?.role,'新同學')
}
assert.ok(!read(call,'還有，阿澄，'+relation,{roster:{}}).selected.bond)
for(const args of [{roster:{nickname:'文姐'}},{roster:{peer:{...peer,owner:true}}},{roster:{self:'阿晴'}},
  {roster:{peer:{owner:false,tie:'朋友，叫「阿文」'}}},{seat:1},{gap:true},{later:true},{nick:'小文'},
  ...[{peer:undefined},{peer:{owner:false,tie:'朋友或同學，叫「阿文」'}},
    {peer:{owner:true,tie:'同學，叫「文姐」'}},{peer:{owner:0,tie:peer.tie}}].map(override=>({override})),
  ...[{crisis:true},{same:()=>false},{together:undefined},{together:()=>false},{ours:()=>true},
    {quote:()=>old[0]},{ahead:old[0]},{anchors:[old[0]]},{parallel:()=>true},
    {plain:()=>undefined}].map(options=>({options}))]){
  assert.ok(!read(call,relation,args).selected.bond,JSON.stringify(args))
}
for(const [first,next] of [
  [call,'還有，輪值在哪？'],[call,'還有阿晴，我們是什麼關係？'],[call,'還有，我們是什麼關係？你是誰？'],
  [call,'我們是朋友。我們是什麼關係？'],[call,'「我們是什麼關係？」'],[call,'你和阿文是什麼關係？'],
  [call,'另外，\n'+relation],[call,relation+'？'],[call+'？',relation],[call,'還有，另外，'+relation],
  ['阿晴，你怎麼叫我？',relation],['阿澄，我是群主。你怎麼叫我？',relation],
  ['我不想讓你叫我。你怎麼叫我？',relation],['阿澄，等下轉述「你怎麼叫我？」',relation]
])assert.ok(!read(first,next).selected.bond,first+next)
const loose=read(call,'還有，輪值在哪？').selected
assert.equal(loose.previousQuestion,call)
assert.ok(loose.history.length>0)
console.log('✓ Adjacent name and relationship questions keep both facts for one verified speaker')
