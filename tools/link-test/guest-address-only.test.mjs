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
