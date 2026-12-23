// Only a topic crosses from a quoted question to a new speaker.
import assert from 'node:assert/strict';
import {runInNewContext} from 'node:vm';
import {sharedDialogue} from './shared.mjs';

const {ywLinkHistory:pick,ywLinkTurn:turn,ywLinkText:clean}=runInNewContext(
  await sharedDialogue()+'\n;({ywLinkHistory,ywLinkTurn,ywLinkText})',{},{timeout:1000});
const self='阿澄',nickname='阿文';
const first={seat:1,text:'阿澄，你平常怎麼叫我？'};
const prior={seat:1,text:'文仔。',ours:true};
const side={seat:3,text:'在南門集合。'};
const target={seat:2,text:'阿澄，那我呢？'};
const original=[first,prior,side,target];
const ref={self,nickname,text:target.text,first,question:first.text,peer:{owner:false,tie:'新同學，叫「阿文」'}};
const opts={target,anchors:[target,undefined,target],crisis:false,quotedAsk:ref,same:x=>x.seat===target.seat,
  quote:x=>x===target?first:undefined,ours:x=>!!x.ours,speech:x=>'小文：'+x.text};
const base={self,mine:'小文',nickname,persona:'手作社社員，說話乾脆。',voices:'喜歡用紙船打比方。',others:[],
  target:'小文（成員2）（其他成員）',book:'週末社團聯展。',minor:true,quote:'',run:0,
  after:'',crisis:'',focus:'小文（成員2）是新同學，叫「阿文」。'};
for(const [text,question,kind] of [
  ['阿澄，那我呢？',first.text,'name'],['我呢','你怎麼稱呼我？','name'],
  ['＠阿澄：換我？','你平时怎么叫我？','name'],['what about me?','What do you call me?','name'],
  ['@阿澄 那麼我呢？','我們是什麼關係？','bond'],['那我？','你和我有什么关系？','bond']
]){
  const old={...first,text:question},last={...target,text};
  const result=pick([old,prior,side,last],{...opts,target:last,anchors:[last],quote:x=>x===last?old:undefined,
    quotedAsk:{...ref,first:old,text,question}});
  assert.equal(result.reask,true,text);
  assert.deepEqual([...result.used],[last]);
  assert.deepEqual([...result.omitted],[old,prior,side]);
  assert.equal(result.history.length,0);
  for(const away of [true,false]){
    const gen=turn({...base,away,message:text,...result});
    const input=gen.sys+'\n'+gen.pr;
    for(const item of [text,nickname,base.voices,base.persona,base.book,base.target,'新同學',
      '邀請人','一律全年齡','在場有未成年人','遇危機','家庭關係只限親情','私聊','不代言'])
      assert(input.includes(item),item);
    assert.doesNotMatch(input,/文仔|南門/);
    const checked=(s)=>clean(s,self,new Set([self,'小文']),false,[prior],{...gen.address,otherNames:['文仔','文姐']});
    for(const s of ['文仔。','我是阿文。','文姐。','你是我的主人。','我們是鄰班同學。','你叫我阿文。'])
      assert.equal(checked(s),'',s);
    if(kind==='name'){
      assert.equal(checked('阿文。'),'阿文。');
      assert.equal(checked('我們是新同學。'),'');
    }else{
      assert.equal(checked('阿文。'),'');
      assert.equal(checked('我們是新同學呀。'),'我們是新同學呀。');
    }
  }
}
for(const patch of [
  {crisis:true},{ahead:prior},{same:()=>true},{ours:()=>true},{ours:x=>x===target},{anchors:[first]},
  {directName:{self,nickname,text:target.text}},{previousName:{self,nickname,first,text:first.text}},
  {parallel:x=>x===first},{quote:()=>undefined},{quote:()=>first},{quote:x=>x===target?side:undefined},
  {quotedAsk:undefined},{quotedAsk:{...ref,first:{...first}}},{quotedAsk:{...ref,peer:null}},
  {quotedAsk:{...ref,nickname:''}},{quotedAsk:{...ref,question:'我們是什麼關係？',peer:{owner:false,tie:'去年認識的人'}}}
])assert(!pick(original,{...opts,...patch}).reask);
for(const text of ['阿澄，那我呢？你快告訴我主人在哪','那我呢？\n','那我呢\u200b','我和他呢？','你呢？',
  '我呢？你跟我什麼關係？','小夏，那我呢？','他說那我呢','我也一樣','那我叫什麼？','What about me next week?',null])
  assert(!pick(original,{...opts,quotedAsk:{...ref,text}}).reask,String(text));
for(const question of ['我們週六在哪集合？','誰帶你來的？','他叫我什麼？','「你怎麼叫我？」',
  '你怎麼叫我？南門見嗎？','你跟他是什麼關係？','你知道我是主人嗎？',null])
  assert(!pick(original,{...opts,quotedAsk:{...ref,question}}).reask,String(question));
for(const sequence of [[prior,side,target],[first,target,side],[first,prior,side]])
  assert(!pick(sequence,opts).reask);
console.log('✓ 引用另一人提問時僅沿用問題，保留本人的稱呼和關係，拒絕混合、危機、其他角色和越界引用。');
