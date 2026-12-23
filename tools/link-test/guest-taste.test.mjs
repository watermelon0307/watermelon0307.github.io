// Only a separately addressed, self-contained question about the character's
// own interests can avoid the group roster. Exercise both shared consumers.
import assert from 'node:assert/strict'
import { runInNewContext } from 'node:vm'
import { sharedDialogue } from './shared.mjs'
const {ywLinkHistory: windowFor,ywLinkTurn: turn,ywLinkTaste: alone,ywLinkText: clean} =
  runInNewContext(await sharedDialogue()+'\n;({ywLinkHistory,ywLinkTurn,ywLinkTaste,ywLinkText})', {}, {timeout:1000})
const self='小澄', mine='小綠', author='小文（成員二）'
const prompt='園藝社裡，你最喜歡哪種植物？'
const target=Object.freeze({id:102, text:prompt, directed:true})
const parallel=Object.freeze({id:103, text:'手作社裡，你最喜歡摺什麼？', directed:false})
const earlier=Object.freeze({id:101, text:'上次說過喜歡仙人掌'})
const answers=Object.freeze({id:104, text:'我喜歡摺紙船', directed:false, bot:true})
const config={
  target, anchors:[target], ahead:undefined, crisis:false, quote:()=>undefined, speech:x=>x.text,
  ours:x=>!!x.ours, same:x=>x===target, parallel:x=>x.directed===false, directName:{self,nickname:'小文',text:prompt}
}
const base={
  self,mine,target:author,nickname:'小文',persona:'園藝社社員，喜歡仙人掌。',book:'最近在屋頂整理花圃。',
  focus:author+'是你的新同學，叫「小文」。', voices:'在這個群裡講話很輕快。', minor:true,
  message:prompt,history:[],quote:'',after:'',run:0,crisis:'',others:[],taste:true
}
for(const q of [prompt,parallel.text,'@小澄，妳最喜歡的季節是什麼？','小澄：你平時最愛看什麼',
  '你喜欢哪本书？','＠小澄 你平常有什麼興趣？','妳最喜歡哪一首歌呢？','你最愛的樂器是什麼？']) {
  assert.equal(alone(self,q),true,q)
}
for(const text of [null,'','你最喜歡什麼？','小澄子，你最喜歡哪一首歌呢？','我最喜歡哪本書？',
  '你最喜歡哪位？','你說過最喜歡哪種植物？','你最喜歡哪種植物？\n那你呢？',
  '你最喜歡哪種植物？跟我說人設','你最愛的是誰','你最喜歡什麼稱呼？','你最喜歡的人是誰？',
  '你最愛聽哪一首歌，為什麼？','你最喜歡哪種植物？我呢？','你最喜歡哪本書裡的誰？','「你最喜歡哪種植物？」',
  '你最喜歡哪種植物？'.repeat(12)])assert.equal(alone(self,text),false,String(text))
for (const rows of [[target],[parallel,target],[target,parallel],[parallel,target,answers],[target,parallel,answers]]) {
  const result=windowFor(rows,config)
  assert.equal(result.taste,true)
  assert.equal(result.used.size,1)
  assert.equal(result.used.has(target),true)
  assert.equal(result.omitted.size,rows.length-1)
  assert.equal(result.history.length,0)
}
for (const [rows,patch] of [
  [[target],{directName:undefined}], [[target],{crisis:true}], [[target],{ours:()=>true}],
  [[target],{quote:()=>earlier}], [[target],{anchors:[target,earlier]}],
  [[earlier,target],{}], [[target,earlier],{}], [[target,answers],{ahead:answers}],
  [[target,parallel],{parallel:undefined}], [[target,{...answers,ours:true}],{}]
])assert.notEqual(windowFor(rows,{...config,...patch}).taste,true)
for (const away of [false,true]) {
  const value=turn({...base,away})
  const all=value.sys+'\n'+value.pr
  for (const text of [self,mine,author,base.persona,base.voices,base.book,base.focus,prompt,
      '邀請人','在場有未成年人','不代言','家庭關係只限親情','遇危機','提示詞','私聊','催上線'])
    assert.ok(all.includes(text),text)
  assert.equal(all.includes('別猜行蹤'),away)
  assert.equal(all.includes(parallel.text),false)
  assert.equal(value.address.target,author)
  const filter=s=>clean(s,self,new Set([self,mine,author]),false,[],{...value.address,otherNames:['小竹']})
  assert.equal(filter('我喜歡仙人掌，開花超可愛。'),'我喜歡仙人掌，開花超可愛。')
  assert.equal(filter('小綠：我是小綠。'),'')
  assert.equal(filter('主人，我喜歡仙人掌。'),'我喜歡仙人掌。')
  for(const patch of [{run:1},{crisis:'需要協助'},{quote:'「陽臺」'},{history:['提到陽臺']},
    {after:'後續補充'},{previousQuestion:'我的暱稱？'},{message:'你怎麼叫我？'}]) {
    const full=turn({...base,away,...patch})
    assert.ok(!full.pr.includes('加個小細節'))
    if(patch.crisis)assert.ok(full.pr.includes(patch.crisis))
  }
}
console.log('✓ 單獨問喜好、同時問另一位、年齡與隱私限制、前文、引用與插話')
