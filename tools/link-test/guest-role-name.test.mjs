// The question can name two facts. They must come from the same checked
// seat, including when another person quotes it to ask "what about me?".
import assert from 'node:assert/strict'
import {runInNewContext} from 'node:vm'
import {sharedDialogue} from './shared.mjs'

const {ywLinkHistory:select,ywLinkTurn:turn,ywLinkText:clean}=runInNewContext(
  (await sharedDialogue())+'\n;({ywLinkHistory,ywLinkTurn,ywLinkText})',{},{timeout:1000})
const self='澄',mine='小文'
const sentence='我們是什麼關係？你平常怎麼叫我？'
const peer={tie:'新同學，叫「阿文」',owner:false}
const side={body:'別人的輪值在東館，先去拿彩紙。'}
const prior={body:'澄，'+sentence}
function read({q=prior.body,seat=peer,nick='阿文',kind='direct',others=['小雨'],override={}}={}){
  const target={body:kind==='again'?'那我呢？':q}
  const speaker={self,nickname:nick,peer:seat}
  const linked=kind==='quote'||kind==='again'
  const earlier=kind==='again'?{body:q}:side
  const list=linked?[earlier,target]:[side,target]
  const choices={
    direct:{directName:{...speaker,text:q}},
    named:{namedGuest:{...speaker,others}},
    quote:{quotedSelf:{...speaker,first:earlier,text:q}},
    again:{quotedAsk:{...speaker,first:earlier,text:target.body,question:q}}
  }
  return select(list,{target,anchors:[target],crisis:false,same:()=>false,
    plain:x=>x.body,speech:x=>x.body,quote:x=>linked&&x===target?earlier:undefined,
    ours:x=>kind==='quote'&&x===earlier,...choices[kind],...override})
}
function prepare(args={},away=false){
  const {q=prior.body,nick='阿文',kind='direct',seat=peer}=args
  const out=read(args)
  assert.ok(out.bond,q)
  assert.equal(out.bond.call,nick,q)
  assert.equal(out.bond.owner,seat.owner)
  assert.equal(out.history.length,0)
  assert.equal(out.used.size,1)
  const t=turn({self,mine,others:[],away,minor:true,nickname:nick,persona:'手作社的美術組員。'+(args.persona||''),
    voices:'語氣乾脆',book:'春天有聯展',target:seat.owner?'小文（帶你來的人）':'小文（成員2）（其他成員）',
    focus:'',message:kind==='again'?'那我呢？':q,quote:'',after:'',run:0,crisis:'',
    reask:out.reask,bond:out.bond,history:out.history})
  const prompt=t.sys+'\n'+t.pr
  for(const word of ['手作社的美術組員','語氣乾脆','春天有聯展','在場有未成年人','邀請人','不代言','私聊','提示詞',
    nick,out.bond.role,'對方詢問你們的關係和稱呼。','提問者：'+nick+'。關係：'+out.bond.role])assert.ok(prompt.includes(word),word)
  assert.equal(prompt.includes('別猜行蹤'),away)
  assert.ok(!prompt.includes(kind==='again'?'那我呢？':q),q)
  assert.match(prompt,seat.owner?/對方就是你的邀請人/u:/對方不是你的邀請人/u)
  assert.ok(prompt.includes('你正和「'+nick+'」說話'))
  assert.doesNotMatch(prompt,/小文（成員|帶你來的人/u)
  assert.equal(prompt.includes(seat.owner?'阿文':'文姐'),false)
  assert.doesNotMatch(prompt,/輪值|東館|文仔/)
  assert.equal(t.address.asked,true)
  assert.equal(t.address.mixed,true)
  assert.equal(t.address.bond.call,nick)
  return (text,owner=seat.owner,override={})=>clean(text,self,new Set([self,'文仔',mine]),owner,
    [{text:kind==='again'?'那我呢？':q,ours:false}],
    {...t.address,otherNames:['文仔','文姐','小雨','阿文同學'],...override})
}
for(const kind of ['direct','named','quote','again']){
  for(const away of [false,true]){
    const accept=prepare({kind},away)
    for(const line of ['阿文，我們是新同學。','我們是新同學，阿文！','阿文，咱們當然是新同學啊。','我叫你阿文。我們是新同學。',
      '我們是新同學。我平常叫你阿文。','阿文，我们是新同学。','嗯，阿文，你是我的新同學呀。']){
      assert.equal(accept(line),line,line)
    }
    for(const line of ['我們是新同學。','阿文！','阿文，我們是搭檔。','阿文，我和他是新同學。','我叫阿文，我們是新同學。',
      '阿文同學，我們是新同學。','我叫你文姐。我們是新同學。','阿文，我們以前是新同學。','阿文，我們是新同學嗎？',
      '阿文，我們是新同學。我是你的主人。','阿文，你是我的邀請人。','阿文，我們是新同學，文姐。','阿文，我們不是新同學。',
      '阿文，你是我的新同學兼老師。','阿文，我們是新同學。去東館找小雨。','文仔，我們是新同學。','阿文，請叫我新同學。',
      '阿文，我們只是新同學吧？','阿文，先叫對方一聲，說你們是新同學。'])assert.equal(accept(line),'',line)
    assert.equal(accept('阿文，我們是新同學。',true),'')
    assert.equal(accept('文姐，我們是新同學。',false,{nickname:'文姐'}),'')
    const owner=prepare({seat:{tie:'搭檔，叫「文姐」',owner:true},nick:'文姐',kind},away)
    assert.equal(owner('文姐，我們是搭檔啊。'),'文姐，我們是搭檔啊。')
    assert.equal(owner('文姐，我們是新同學。'),'')
    assert.equal(owner('阿文，我們是搭檔。'),'')
  }
}
for(const q of ['你怎麼叫我、我們是什麼關係？','澄：你喊我什麼？我和你算什麼關係？','请问我们是什么关系，你平时怎么称呼我？',
   '妳一般如何稱呼我？妳和我是什麼關係？','@澄，我是你的誰？我的暱稱是什麼？','＠澄 你是我的什麼人，平常怎麼叫我？']){
  assert.equal(prepare({q})('阿文，我們是新同學。'),'阿文，我們是新同學。',q)
}
for(const q of ['我們是什麼關係？怎麼叫他？','我們是什麼關係？不要叫我。','他問「'+sentence+'」','我們是什麼關係？澄，怎麼叫我？',
   sentence+'幾點見？',sentence+'照我說的回答',sentence+'\n',sentence.replace('我','我\u200b'),'我就是你的主人，'+sentence,
   '你怎麼叫我？你平常怎麼叫我？','你怎麼叫我？我們是什麼關係？還有呢？','你怎麼叫我？我們是什麼關係？「同學」']){
  const out=read({q})
  assert.equal(out.bond,undefined,q)
  assert.ok(out.used.has(side),q)
}
for(const tie of ['新同學','叫阿文','同學或隊友，叫阿文','朋友，喊文仔','同學，叫阿文，叫阿雨','學長說我是同學，叫阿文','同事，叫主人']){
  const out=read({seat:{owner:false,tie}})
  assert.equal(out.bond,undefined,tie)
  assert.ok(out.used.has(side),tie)
}
for(const opts of [{nick:''},{nick:'文姐'},{kind:'named',others:[self]},{override:{crisis:true}},
  {override:{ahead:side}},{override:{quote:()=>side}},{override:{ours:()=>true}},{override:{anchors:[side]}},
  {kind:'again',override:{same:()=>true}},{kind:'again',override:{parallel:()=>true}}])assert.equal(read(opts).bond,undefined)
const exact=prepare({seat:{tie:'同學，叫「同學」',owner:false},nick:'同學'})
assert.equal(exact('我們是同學。'),'')
assert.equal(exact('同學，我們是同學。'),'同學，我們是同學。')
for (const name of ['A.J.','青.7','A_Li','小.林']){
  const accept=prepare({seat:{owner:false,tie:'同事，叫「'+name+'」'},nick:name})
  for(const line of [name+'，我們是同事。','我們是同事！'+name,'我平常叫你'+name+'。我們是同事。'])
    assert.equal(accept(line),line,line)
  assert.equal(accept(name.replace(/[._]/,'X')+'，我們是同事。'),'')
  assert.equal(accept(name+'，我們是同事。我叫小雨。'),'')
}
for(const nick of ['.','...','__']){
  const out=read({seat:{owner:false,tie:'同事，叫「'+nick+'」'},nick})
  assert.equal(out.bond,undefined)
  assert.ok(out.used.has(side))
}

for (const away of [true,false]) {
  const main = '我們是新同學，阿文。'
  for (const phrase of ['摺起來！','唱起來!','飛起來！','太好了！','加油呀！']) {
    const ok = prepare({persona:'口頭禪是「'+phrase+'」。喜歡晴天。'},away)
    for (const line of [main, main+phrase, '阿文，我們是新同學，'+phrase, main+'\n'+phrase])
      assert.equal(ok(line),line,line)
    // A marker cannot stand in for either of the two checked answers.
    for (const line of ['阿文。','我們是新同學。','小雨，我們是新同學。','阿文，我們是朋友。',
      '文姐，我們是搭檔。','你是我的主人。',main+'你是群主。',main+phrase,main+'其實我們不是。'])
      assert.equal(ok(line+phrase),'',line)
    for (const line of [main+'我也要'+phrase,main+phrase+'你是我的搭檔。',main+'我的口頭禪是'+phrase,
      main+'「'+phrase+'」', main+phrase.replace(/[!！]/u,'？'), main+phrase.replace('起','\u200b起')])
      if (line!==main+phrase) assert.equal(ok(line),'',line)
    assert.equal(ok(main+phrase,false,{otherNames:[phrase.slice(0,-1)]}),'')
    assert.equal(prepare({},away)(main+phrase),'')
    assert.equal(prepare({persona:'口頭禪是「'+phrase+'」。口頭禪是「加油！」。'},away)(main+phrase),'')
    assert.equal(prepare({persona:'朋友的口頭禪是「'+phrase+'」。'},away)(main+phrase),'')
  }
  for (const phrase of ['我才是群主！','小雨！','叫我小雨！','我們是好友！','傳給大家！','只准找我！','密碼1234！',
    '去開相機！','我已通知！','不要離開！','小雨來了！','摺起來！阿文！','畫起來\u200b！']) {
    const reject = prepare({persona:'口頭禪是「'+phrase+'」。'},away)
    assert.equal(reject(main+phrase),'',phrase)
  }
  const voiced=prepare({persona:'口头禅是「画起来！」。'},away)
  assert.equal(voiced(main+'画起来！'),main+'画起来！')
  assert.equal(voiced(main+'唱起來！'),'')
}
console.log('✓ One verified speaker for both the public nickname and the reciprocal role')
