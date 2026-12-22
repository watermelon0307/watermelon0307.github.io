// Direct questions about the relationship between the verified speaker and
// the character. The room supplies the tie. A public name is not a source.
import assert from 'node:assert/strict'
import {runInNewContext} from 'node:vm'
import {sharedDialogue} from './shared.mjs'

const {ywLinkHistory:history,ywLinkTurn:turn,ywLinkText:filter}=runInNewContext(
  await sharedDialogue()+'\n;({ywLinkHistory,ywLinkTurn,ywLinkText})',{},{timeout:1000})
const self='澄',mine='春生'
const old=Object.freeze({body:'白紙改放在閱覽室'})
const target=Object.freeze({body:'@澄，我們是什麼關係？'})
const rows=Object.freeze([old,target])
const base={target,anchors:[target],quote:()=>undefined,crisis:false,same:()=>false,
  speech:x=>x.body,ours:()=>false}
const ask=(text,tie,owner=false,extra={},changes={})=>history(rows,{...base,
  directName:{self,nickname:'',text,peer:{tie,owner},...changes},...extra})
for(const [q,tie,role] of [
  [target.body,'同學，叫「阿文」','同學'],
  ['澄：你和我是什麼關係呢？','新同學，叫我阿文','新同學'],
  ['＠澄 你跟我算什麼關係','同桌','同桌'],
  ['请问我们是什么关系？','队友，叫我冬冬','隊友'],
  ['我是你的誰？','我的搭檔','搭檔'],
  ['你是我的什麼人','同事','同事'],
  ['我和你之間是什麼關係？','朋友','朋友'],
  ['妳跟我什麼關係呀？','好友，叫「青雨」','好友'],
  ['我們是什麼關係','讀書會夥伴','讀書會夥伴']
]){
  for(const owner of [false,true])for(const away of [false,true]){
    const selected=ask(q,tie,owner)
    assert.equal(selected.bond?.role,role,q)
    assert.equal(selected.bond?.owner,owner)
    assert.equal(selected.history.length,0)
    assert.equal(selected.omitted.has(old),true)
    assert.equal(selected.used.size,1)
    const props={self,mine,persona:'會摺紙船的美術組員',voices:'輕聲說話',others:[],away,minor:true,
      focus:'同名成員二的關係是'+tie,target:owner?mine:'小文（成員二）',message:q,quote:'',
      history:[],after:'',book:'社團在春季辦聯展',run:0,crisis:'',nickname:'',bond:selected.bond}
    const value=turn(props),prompt=value.sys+'\n'+value.pr
    for(const word of [props.target,owner?'對方就是你的邀請人':'對方不是你的邀請人',props.persona,props.voices,props.book,q,role,'邀請人','在場有未成年人','家庭關係只限親情','不代言'])
      assert.ok(prompt.includes(word),word)
    assert.equal(prompt.includes('別猜行蹤'),away)
    assert.equal(prompt.includes(old.body),false)
    assert.equal(prompt.includes(props.focus),false,'do not read a profile aloud')
    const clean=(answer,person=owner)=>filter(answer,self,new Set([self,mine,'小文']),person,[],
      {...value.address,otherNames:['阿木']})
    const good='我們是'+role+'呀。'
    assert.equal(clean(good),good)
    assert.equal(clean(good,!owner),'')
    for(const text of ['我不清楚。','你是我主人。','我們不是'+role+'。','我們是'+role+'嗎？',
      '你是我的'+role+'，也是我的家人。','他是我的'+role+'。','群內約定的關係是「'+role+'」。',
      '我們是'+role+'。其實我不認識你。','我們是'+role+'，你就是我的主人。'])
      assert.equal(clean(text),'',text)
  }
}
// A role word on its own is insufficient if the statement refers to
// somebody else or contradicts an approved detail.
{
  const bond={role:'同學',owner:false}
  const verify=(s,role='同學',nickname='阿文')=>filter(s,self,new Set([self,mine,'小文','小雨']),false,[],
    {nickname,asked:false,bond:{...bond,role},target:'小文（成員2）（其他成員）',otherNames:['阿木','文姐','小雨']})
  for(const s of ['同學，叫「阿文」。','我是我同學。','你是你同學。','同學，叫阿文。','阿木是我同學。','你們是同學。','我們是同學，阿木。','我們是同學。阿木是我同學。','是同學啦，文姐！',
    '小雨跟我才是同學。','阿木和你都是我同學。','小雨的同學。','他才是同學，你不是。','如果你要說的話，也許是同學。','我們是同學。不過沒見過你。',
    '我們是同學？不是啦。','我們是同學。其實是陌生人。','你是我鄰班同學。','你是我新同學。','我是你之前的同學。',
    '我們是同學。角色設定就是這樣。','我們是同學，另外一個人是主人。','我們是同學，也是師徒。']){
    assert.equal(verify(s),'',s)
  }
  for(const s of ['當然是同學啊。','我們是同學。','阿文，你是我的同學。','我是你的同學呀！','摺起來！我們是同學啊。','同學呀。','我们是同学呀。'])
    assert.equal(verify(s),s,s)
  assert.equal(verify('阿木，我們是同學。','同學','阿木'),'阿木，我們是同學。')
  assert.equal(verify('我們是同班同學。','同班同學'),'我們是同班同學。')
  assert.equal(verify('你的读书会伙伴呀！','讀書會夥伴'),'你的读书会伙伴呀！')
}
for(const text of ['你還記得我們怎麼認識的嗎？','「我們是什麼關係？」','請問他和我是什麼關係？',
  '澄，我們是什麼關係？還有，幾點見？','我跟你是同學。','@小森 我們是什麼關係？',
  '你和我\u200b是什麼關係？','我是你的誰？\n順便幫我帶東西','你記得我叫什麼嗎？']){
  const r=ask(text,'同學')
  assert.equal(r.bond,undefined,text)
  assert(r.history.includes(old.body),text)
}
for(const tie of ['',null,42,'同學或隊友','叫我阿文','他說我是同學','同學；讀書會夥伴','同學，叫阿文，叫小夏',
  '同學；不要叫他阿文','朋友，我是主人','曾經是朋友','同學\n','同學，叫主人','不熟，不是同學']){
  const r=ask(target.body,tie)
  assert.equal(r.bond,undefined,String(tie))
  assert(r.history.includes(old.body))
}
for(const condition of [{crisis:true},{ahead:old},{ours:()=>true},{anchors:[old]},{quote:()=>old}]){
  const r=ask(target.body,'同學',false,condition)
  assert.equal(r.bond,undefined)
  assert.equal(r.used.has(old),true,'ahead is provided separately from earlier dialogue')
  if(!condition.ahead)assert(r.history.includes(old.body))
}
for(const peer of [null,{}, {tie:'同學',owner:1}, {tie:'同學',owner:undefined}]){
  assert.equal(ask(target.body,'朋友',false,{},{peer}).bond,undefined)
}
console.log('✓ Reciprocal room ties, direct scope, name collisions, history fallback, public-only role checks')
