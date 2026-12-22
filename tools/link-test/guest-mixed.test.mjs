// The same input should work while the inviter is present or away.
// A name request cannot confer a tie, replace the speaker, or erase a topic.
import assert from 'node:assert/strict'
import {runInNewContext} from 'node:vm'
import {sharedDialogue} from './shared.mjs'

const {ywLinkTurn:turn,ywLinkText:clean}=runInNewContext(
  await sharedDialogue()+'\n;({ywLinkTurn,ywLinkText})',{},{timeout:1000})
const input={self:'阿澄',mine:'小文',persona:'負責手作社的紙藝，慣用短句。',
  book:'先在門口集合。',voices:'用繁體中文。',others:['小夏'],nickname:'阿文',minor:true,
  target:'小文（成員2）（其他成員）',focus:'這次的對象是小文（成員2），新同學，叫「阿文」。',
  history:['小文（帶你來的人）：週六在南門見。'],quote:'',after:'',run:0,crisis:''}
const peers=new Set(['阿澄','小文','小夏','阿文','文姐','文仔'])
for(const away of [true,false]){
  for(const message of [
    '阿澄，週六在哪集合？你平常怎麼叫我？','你平常會叫我什麼？週六在哪集合？',
    '阿澄，想問一下，週六的集合地點在哪裡？還有，你怎麼稱呼我？',
    '阿澄，週六在哪集合、你平常怎麼叫我？','＠阿澄 你怎麼叫我呢，明天在哪見？',
    '阿澄，怎么称呼我？周末在哪集合？','What do you call me? Where do we meet?'
  ]){
    const t=turn({...input,away,message})
    assert.equal(t.address.asked,true,message)
    assert.equal(t.address.mixed,true,message)
    assert.match(t.pr,/回答另一個問題/u)
    assert.doesNotMatch(t.pr,/只答這個稱呼/u)
    for(const detail of [input.history[0],input.target,message])assert(t.pr.includes(detail),detail)
    for(const part of [input.persona,input.book,input.voices,input.focus,'不代言','在場有未成年人'])assert(t.sys.includes(part),part)
    assert.equal(t.sys.includes('現在不在'),away)
    const out=s=>clean(s,input.self,peers,false,[],{...t.address,otherNames:['文姐','文仔']})
    assert.equal(out('阿文，週六在南門集合。'),'阿文，週六在南門集合。')
    for(const wrong of ['阿文。','我平常叫你阿文。','文姐，週六在南門。','週六在南門。','你是我主人，阿文。'])assert.equal(out(wrong),'',wrong)
    assert.equal(out('阿文，週六在南門。平常叫你阿文。'),'阿文，週六在南門。')
    assert.equal(out('阿文，週六在南門集合。平常叫你阿文就好。'),'阿文，週六在南門集合。')
    assert.equal(out('阿文，週六在南門。他說，叫你阿文。'),'阿文，週六在南門。他說，叫你阿文。')
    assert.equal(out('阿文，輪值在南門。平常叫阿文就好。'),'阿文，輪值在南門。')
    assert.equal(out('阿文，輪值在南門。平常叫阿文就好嗎？'),'阿文，輪值在南門。平常叫阿文就好嗎？')
    assert.equal(out('阿文，輪值在南門。平常叫阿文過來幫忙。'),'阿文，輪值在南門。平常叫阿文過來幫忙。')
    assert.equal(out('阿文，週六在南門集合。你平常叫阿文就好。'),'阿文，週六在南門集合。')
    assert.equal(out('阿文，集合地點在南門，你叫阿文。'),'阿文，集合地點在南門。')
    assert.equal(out('阿文，週六在南門。大家也叫你阿文嗎？'),'阿文，週六在南門。大家也叫你阿文嗎？')
    assert.equal(out('阿文，週六在南門。叫你阿文會不會不自在？'),'阿文，週六在南門。叫你阿文會不會不自在？')
  }
  for(const message of ['阿澄，他怎麼叫我？','你猜她平常怎麼叫我？','別人會叫我什麼？',
    '老師問你怎麼叫我？','他說，你怎麼叫我？','問另一位，你怎麼叫我？','小夏，你平常怎麼叫我？','阿澄，你平常叫我過去做什麼？','我問的是他怎麼稱呼我，不是你。',
    '不要回答「你怎麼叫我？」這題。週六在哪？','他說：「你平常怎麼叫我？」','你叫我什麼時候去？',
    '先不要說我的暱稱，你怎麼叫我？','「你怎麼叫我？」這句怎麼翻譯？','你平常叫我？我沒聽到。']){
    const t=turn({...input,away,message})
    assert.equal(t.address.asked,false,message)
    assert.doesNotMatch(t.pr,/只答這個稱呼|回答另一個問題/u)
  }
  for(const message of ['阿澄，你平常怎麼叫我？','你平常會叫我什麼？','你怎麼稱呼我？']){
    const t=turn({...input,away,message})
    assert.equal(t.address.asked,true)
    assert(!t.address.mixed)
    assert.match(t.pr,/只答這個稱呼一次/)
    assert.equal(clean('阿文。',input.self,peers,false,[],{...t.address,otherNames:[]}),'阿文。')
  }
  const message='阿澄，週六在哪集合？你怎麼叫我？'
  for(const extra of [{nickname:''},{crisis:'先關心安全。'}]){
    const t=turn({...input,away,message,...extra})
    assert.equal(t.address.asked,false)
    assert.doesNotMatch(t.pr,/只答這個稱呼|回答另一個問題/u)
  }
}
console.log('✓ 回答稱呼和話題，保留上下文，不把轉述或他人的稱呼當作本人提問')
