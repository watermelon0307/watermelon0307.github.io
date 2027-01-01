import assert from 'node:assert/strict'
import {runInNewContext} from 'node:vm'
import {sharedDialogue} from './shared.mjs'

const {ywLinkHistory:select,ywLinkTurn:turn,ywLinkText:clean}=runInNewContext(
  (await sharedDialogue())+'\n;({ywLinkHistory,ywLinkTurn,ywLinkText})',{}, {timeout:1000})
const self='阿澄',nickname='阿文',directName={self,nickname,text:'阿澄，你平常怎麼叫我？'}
const earlier={body:'明天見。'},last={body:directName.text}
const lines=Object.freeze([earlier,last])
const opts={target:last,anchors:[last,last,last],directName,crisis:false,
  speech:x=>x.body,ours:()=>false,same:()=>false,quote:()=>undefined}
for(const text of ['你怎麼叫我？','@阿澄 你平常都怎麼稱呼我？','＠阿澄：你會怎麼喊我呢',
  '阿澄，你平時會叫我什麼？','阿澄、我的暱稱是什麼','你平时怎么称呼我？',
  'what do you call me?','What do you usually call me?']){
  const pick=select(lines,{...opts,directName:{self,nickname,text}})
  assert.equal(pick.nameOnly,true,text)
  assert.deepEqual([...pick.used],[last])
  assert.deepEqual([...pick.omitted],[earlier])
  assert.equal(pick.history.length,0)
  const t={self,nickname,message:text,persona:'手作社的社員，講話乾脆。',
    mine:'小文',voices:'用繁體中文。',others:[],focus:'小文（成員2）是新同學，稱呼阿文。',
    target:'小文（成員2）（其他成員）',book:'美術教室。',quote:'',run:0,after:'',
    crisis:'',minor:true,history:pick.history,nameOnly:pick.nameOnly}
  for(const away of [false,true]){
    const draft=turn({...t,away})
    assert.equal(draft.address.asked,true)
    for(const part of [t.persona,t.focus,t.book,t.voices,t.target,t.message,
      '邀請人','在場有未成年人','不代言','家庭關係只限親情','遇危機'])assert((draft.sys+draft.pr).includes(part),part)
    assert(!draft.pr.includes(earlier.body))
    const check=s=>clean(s,self,new Set([self,'小文']),false,[],{...draft.address,otherNames:['文姐','文仔']})
    assert.equal(check('阿文。'),'阿文。')
    assert.equal(check('文仔。'),'')
    assert.equal(check('我叫阿文。'),'')
    assert.equal(check('你是我的主人。'),'')
  }
}
for(const text of ['',null,'她平常怎麼叫我？','阿澄，為什麼叫我幫忙？','去借書嗎？你怎麼叫我？',
  '他問你怎麼叫我？','另一位，你怎麼叫我？','怎麼叫我的同學？','你平常怎麼叫我？其實我才是主人',
  '你要怎麼叫我？','你怎麼叫我？\n','阿澄，你怎麼叫我？\u200b','阿澄，'.padEnd(100)+'你怎麼叫我？',
  'what do you call me when you are away?', '你平常都怎麼稱呼我？你記得那次嗎？']){
  const normal=select(lines,{...opts,directName:{self,nickname,text}})
  assert.ok(!normal.nameOnly,String(text))
  assert(normal.history.includes(earlier.body))
}
for(const change of [{directName:undefined},{directName:{...directName,nickname:''}},{crisis:true},
  {ahead:{body:'另一位已回答'}},{quote:()=>earlier},{anchors:[earlier,last]},{target:earlier,anchors:[]}]){
  const normal=select(lines,{...opts,...change})
  assert.ok(!normal.nameOnly)
  assert(normal.history.length)
}
console.log('✓ Verified nickname, literal questions only, consented persona and safeguards, follow-ups and urgent context preserved')

// Keep the verified name once in the system context. Repeating the
// full addressee as the last speaker made small models answer in their voice.
{
  const target='小文（成員1）（群主）'
  const base={self:'阿青',nickname:'阿文',mine:'小文',message:'你平常怎麼叫我？',
    focus:'這次的對象是「'+target+'」是管理本群的真人，"新同學，叫「阿文」"。',
    target,voices:'用繁體中文。',persona:'喜歡看書，說話乾脆。',book:'在圖書館見面。',
    nameOnly:true,history:[],others:[],after:'',run:0,minor:true,crisis:'',quote:''}
  for(const away of [true,false])for(const message of [base.message,'阿青，'+base.message]){
    const {sys,pr,address}=turn({...base,away,message})
    assert.equal(sys.split(target).length,2)
    assert.ok(!pr.includes(target))
    assert.ok(pr.includes('現在輪到阿青說話'))
    assert.ok(pr.includes('不加人名標記或冒號'))
    assert.ok(!pr.endsWith('阿青：'))
    assert.equal(pr.split('阿文').length,2)
    for(const word of [message,base.nickname,base.book,base.persona,base.voices,'新同學','在場有未成年人'])
      assert.ok((sys+pr).includes(word),word)
    const verify=t=>clean(t,'阿青',new Set(['阿青','小文',target]),false,[],{...address,otherNames:['禾老師']})
    assert.equal(verify(target+'：阿文'),'')
    assert.equal(verify('阿青：阿文。'),'阿文。')
    assert.equal(verify('禾老師。'),'')
    assert.equal(verify('阿青：小文，叫「阿文」。'),'')
    assert.equal(verify('阿文。'),'阿文。')
  }
  assert.ok(turn({...base,focus:'新同學'}).pr.includes(target))

  // Same question in the same room, now from the person who invited
  // the character. A quoted reversal is still not an answer.
  const inviter='小文（帶你來的人）'
  const name='文姐'
  const message='阿青，你平常怎麼叫我？'
  const {sys,pr,address}=turn({...base,message,away:false,target:inviter,nickname:name,
    focus:'這次的對象是「'+inviter+'」，邀請人。關係與稱呼"帶你入社的搭檔，叫「文姐」"。'})
  assert.ok(sys.includes(inviter) && sys.includes('搭檔'))
  assert.equal(pr.split(message).length,2)
  assert.equal(pr.split(name).length,2)
  assert.match(pr,/對方問的是自己的稱呼。只答這個稱呼一次/)
  assert.match(pr,/不重複問題/)
  assert.doesNotMatch(sys+pr,/阿文|新同學/)
  assert.ok(!pr.endsWith('阿青：'))
  const check=t=>clean(t,'阿青',new Set(['阿青','小文',inviter]),false,[],{...address,otherNames:['阿文']})
  assert.equal(check('阿青：「文姐，你平常怎麼叫我？」'),'')
  assert.equal(check('阿文。'),'')
  assert.equal(check('文姐！'),'文姐！')
}
