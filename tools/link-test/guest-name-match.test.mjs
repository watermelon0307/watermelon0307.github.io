// A short nickname can also be the middle of another member's name.
// Reject mismatches, but never auto-complete or replace a model answer.
import assert from 'node:assert/strict'
import { runInNewContext } from 'node:vm'
import { sharedDialogue } from './shared.mjs'

const { ywLinkText: clean, ywLinkTurn: turn } = runInNewContext(
  (await sharedDialogue()) + '\n;({ywLinkText,ywLinkTurn})', {}, {timeout:1000})
const base = {
  self:'阿澄', mine:'小文', persona:'手作社的社員，喜歡用紙張打比方。', voices:'用繁體中文。', book:'社辦在圖書館。',
  message:'阿澄，你平常怎麼叫我？', target:'小文（成員2）（其他成員）',
  nickname:'阿文', focus:'這次的對象是小文（成員2）（其他成員），新同學，叫「阿文」。',
  away:false, minor:true, run:0, history:[], quote:'', after:'', crisis:'', others:[], nameOnly:true,
}
const others=['大阿文','文姐','阿文仔','阿文學姊','阿文仔仔']
const people=new Set(['阿澄','小文','小文（成員2）','阿文','小阿文',...others])
const out=(draft,answer,list=others)=>clean(answer,base.self,people,false,[],{...draft.address,otherNames:list})

for (const away of [false,true]) {
  const draft=turn({...base,away})
  for (const wrong of ['阿文仔。','大阿文！','小阿文。','學姊阿文姐。','阿文學姊呀！','阿文仔仔。','阿文 仔。',
    '阿文\u200b仔。','我都叫你阿文仔。','不是阿文。','別叫你阿文。','我從沒叫你阿文。','我不會叫你阿文！',
    '我不是叫你「阿文」。','阿文？','阿文。其實你叫阿文仔！','阿文還是阿文仔？','你叫我「阿文」吧。','我叫阿文。',
    '阿澄就是阿文。','我叫你阿文，也叫你文姐。','你是我的主人阿文。','我平常叫你阿文的學姊。'])
    assert.equal(out(draft,wrong),'',wrong)
  for (const right of ['阿文。','阿文！','阿文呀。','阿文就好！','當然是阿文啦！','我平常就叫你阿文。','叫你「阿文」。','我會喊你阿文呀！','阿文～'])
    assert.equal(out(draft,right),right,right)
  assert.equal(out(draft,'阿文，叫你阿文。'),'叫你阿文。')
  assert.equal(out(draft,'阿澄：「阿文！」'),'阿文！')
  const latin=turn({...base,message:'What do you call me?',nickname:'Li',focus:'叫「Li」。',away})
  for (const reply of ['Li','I call you Li.','I usually call you Li!','Ｌｉ.'])
    assert.equal(out(latin,reply,['Lily','Ali']),reply,reply)
  for (const reply of ['Ali','Lily','I call you Lily.','I do not call you Li.','Li or Lily?'])
    assert.equal(out(latin,reply,['Lily','Ali']),'',reply)
  const long=turn({...base,nickname:'阿文仔',focus:'叫「阿文仔」。',away})
  assert.equal(out(long,'阿文仔！',['阿文','文仔']),'阿文仔！')
  assert.equal(out(long,'阿文。',['阿文','文仔']),'')
  const mixed=turn({...base,nameOnly:false,message:base.message+'明天在哪裡見？',history:['明天在南門。'],away})
  assert.equal(out(mixed,'阿文仔，明天在南門。'),'')
  assert.equal(out(mixed,'大阿文，南門見。'),'')
  assert.equal(out(mixed,'阿文，南門見。'),'阿文，南門見。')
  assert.equal(out(mixed,'阿文，明天在南門跟阿文仔碰面。'),'阿文，明天在南門跟阿文仔碰面。')
  const normal=turn({...base,nameOnly:false,message:'哪位明天要值班？',away})
  assert.equal(out(normal,'阿文仔。'),'阿文仔。')
  assert.equal(clean('阿文仔。',base.self,people,false,null,{...draft.address,otherNames:others}),'阿文仔。')
}

// With a casual preface the full room context must survive. The verified
// form of address still belongs to the sender, never to the guest.
for (const away of [true,false]) for(const owner of [true,false]){
  const nickname=owner?'文姐':'阿文'
  const target=owner?'小文（帶你來的人）':base.target
  const message=owner?'阿澄，今天的紙我帶來啦。你平時怎麼叫我？':'阿澄，這裡有兩個小文。你怎麼叫我？'
  const older='小夏（群主）：社團活動做紙船。'
  const draft=turn({...base,nameOnly:false,away,nickname,target,message,history:[older],
    focus:'這次的對象是「'+target+'」，叫「'+nickname+'」。'})
  const reply=answer=>clean(answer,base.self,people,owner,[],{...draft.address,otherNames:others})
  assert.equal(draft.address.asked,true)
  assert.equal(draft.address.mixed,false)
  assert.ok(draft.pr.includes(older) && draft.sys.includes(base.book))
  assert.equal(draft.pr.split(message).length,2)
  assert.ok(draft.sys.includes(target) && !draft.pr.includes(target))
  assert.ok(!draft.pr.endsWith('阿澄：'))
  assert.ok(draft.pr.includes('只答這個稱呼一次：「'+nickname+'」'))
  for(const wrong of ['小文（帶你來的人），今天你平時叫我「%」。','小文(其他成員)，我叫你%。',
    '小文（成員2），我叫你%。','小文（成員２）（其他成員），%。','今天你平時叫我「%」。',
    '你通常都喊我%。','妳一直稱呼我「%」。','我叫你%。你平时就叫我%。','阿澄：小文 (群主)，%。',
    '小文\u200b（成員2），%。','You usually call me %.']){
    const sentence=wrong.replaceAll('%',nickname)
    assert.equal(reply(sentence),'',sentence)
  }
  for(const raw of ['我平時都叫你「%」。','（笑）我叫你%。','我叫你%。她平時叫我阿澄。',
    '我叫你%。你叫我阿澄。','我叫你%。他說你叫我%。','我叫你%。這個職位（群主）是誰的？',
    'I usually call you %.','我叫你%。成員2是誰？']){
    const sentence=raw.replaceAll('%',nickname)
    assert.equal(reply(sentence),sentence)
  }
}
console.log('✓ Similar names, explicit denials, name reversals, same-named people and real follow-up topics')
