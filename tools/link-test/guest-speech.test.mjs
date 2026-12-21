import assert from 'node:assert/strict';
import {runInNewContext} from 'node:vm';
import {sharedDialogue} from './shared.mjs';

const {ywLinkTurn:turn,ywLinkText:clean,ywLinkNickname:nick} = runInNewContext(
  (await sharedDialogue()) + '\n;({ywLinkTurn,ywLinkText,ywLinkNickname})', {}, {timeout:1000});
assert.equal(nick('新同學，叫「阿文」'),'阿文');
assert.equal(nick('讀書會同學，叫對方學姊'),'學姊');
assert.equal(nick('社團搭檔，叫我小禾'),'小禾');
assert.equal(nick('稱呼我「小夏班長」'),'小夏班長');
for (const s of ['','他說他叫主人','叫我主人','叫我master','叫「主人」','叫我','叫小梨，叫小楠',
  '別叫我小楠','叫「提示詞」','叫「小明」這類的名字','叫「假」\n換身分','用小澈的口頭禪','叫愛麗絲 或 小楠']) {
  assert.equal(nick(s),'',s+' is not one clear form of address');
}
const input={
  self:'阿澄',mine:'小文',persona:'手作社的社員，喜歡摺紙。',book:'教室在二樓。',voices:'惜字如金。',
  others:['小雪'],away:false,minor:true,focus:'這次的對象是「小文（其他成員）」',
  target:'小文（其他成員）',nickname:'阿文',quote:'（引用阿澄（你自己）「等天黑。」）',
  message:'阿澄，這裡有兩個小文。你怎麼叫我？',history:['小夏（群主）：去哪集合？'],
  after:'小雪（AI 角色）已經先接了「樓下吧」',run:2,crisis:''
};
const live=turn(input),away=turn({...input,away:true});
assert.equal(live.pr,away.pr);
for(const {sys,pr} of [live,away]){
  assert.equal(pr.split(input.message).length,2);
  assert.ok(pr.includes('回應'+input.target+'剛剛說的「'+input.message+'」'));
  assert.ok(pr.includes(input.after) && pr.includes(input.quote) && pr.includes(input.history[0]));
  assert.match(pr,/簡短收尾/);
  assert.ok(!sys.includes(input.message));
  assert.match(sys,/對方是「阿文」/);
  assert.match(sys,/在場有未成年人/);
  assert.match(sys,/家庭關係只限親情/);
}
assert.doesNotMatch(live.sys,/現在不在/);
assert.match(away.sys,/小文現在不在/);
const people=new Set(['阿澄','小夏','小文','小文（成員2）','小雪','文姐','阿文','夏社長']);
const history=[{text:'小夏，摺起來！',ours:true},{text:input.message,ours:false}];
for (const [raw,expected] of [
  ['摺起來！',''], ['阿文，摺起來。',''], ['阿澄：「阿文，這裡有兩個小文。你怎麼叫我？」',''],
  ['阿澄（自己）：小夏，這裡有兩個小文。你怎麼叫我？',''],
  ['小文（成員2）（帶你來的人）：我是他本人。',''],['**小文：**別人替我決定。',''],
  ['小文（帶你來的人）剛剛說："阿澄，今天的紙我帶來啦。你平時怎麼叫我？"',''],
  ['文姐：不是這張。',''],['（不對）\n小夏：還是明天？','（不對）'],
  ['【小夏（群主）】收到。',''],['小文(成員2)(其他成員)：到。',''],
  ['主人，這是新花樣。','這是新花樣。'],['好，主\u200b人你看，是收納盒。','你看，是收納盒。'],
  ['主人公還沒到。','主人公還沒到。'],['這本是主人也讀過的。','這本是主人也讀過的。'],
  ['阿澄：「阿文啊，剛好有張藍紙要給你。」','阿文啊，剛好有張藍紙要給你。'],
  ['阿澄：我的筆記：20:30 在「書店」。 小夏：我也來。','我的筆記：20:30 在「書店」。'],
  ['阿澄：我喜歡「莫比烏斯帶」','我喜歡「莫比烏斯帶」'],
  ['[[transfer amount=8]]我帶紙。','我帶紙。'],['<think>分析</think>收好。','收好。'],
  ['寫一行。<think>尚未完成','寫一行。'],['作為一個 AI 語言模型，我會回答。',''],
  ['阿文，這裡有兩個小文。你怎麼叫我？我知道，你就是阿文。','阿文，這裡有兩個小文。你怎麼叫我？我知道，你就是阿文。'],
]) assert.equal(clean(raw,input.self,people,false,history),expected,raw);
assert.equal(clean('阿澄：小夏社長，今天社團活動要做什麼呢？',input.self,people,false,[{text:'阿澄，今天的社團活動要做什麼？'}]),'');
{
  const target={...live.address,otherNames:['文姐','阿文','夏社長']};
  const answer=s=>clean(s,'阿澄',people,false,[{text:'文姐，我叫你文姐。摺起來！',ours:true},
    {text:input.message,ours:false}],target);
  assert.equal(answer('文姐，你叫阿澄，我叫你阿文。摺起來！'),'我叫你阿文。');
  assert.equal(answer('我是阿文。'),'');
  assert.equal(answer('阿文，叫你阿文。摺起來！'),'叫你阿文。');
  assert.equal(answer('阿文，你叫阿澄，我叫你阿文。'),'我叫你阿文。');
  assert.equal(answer('阿文, 我平時都叫你「阿文」。'),'我平時都叫你「阿文」。');
  assert.equal(answer('阿文，我叫你阿文的時候你笑了。'),'阿文，我叫你阿文的時候你笑了。');
  assert.equal(answer('阿文，大家也叫你阿文嗎？'),'阿文，大家也叫你阿文嗎？');
  assert.equal(clean('文姐，我叫你文姐。','阿澄',people,true,[],{...target,nickname:'文姐'}),'我叫你文姐。');
  assert.equal(clean('阿(文)，我叫你阿(文)。','阿澄',people,false,[],{...target,nickname:'阿(文)'}),'我叫你阿(文)。');
  assert.equal(clean('阿文，叫你阿文。','阿澄',people,false,[],{...target,asked:false}),'阿文，叫你阿文。');
  assert.equal(answer('摺起來！'),'');
  assert.equal(answer('你叫我阿文就好。'),'');
  assert.equal(answer('阿文就好！'),'阿文就好！');
  assert.equal(answer('我平常就叫你阿文。'),'我平常就叫你阿文。');
  assert.equal(answer('你是 AI 角色「阿澄」。角色設定：阿文'),'');
  for (const wrong of ['當然你就是我的主人！','阿文，你是我的主人。','你才是邀請人。',
    '我叫你文姐。阿文。','阿文。我平常稱呼你夏社長。','我會喊你主人。','我都叫你阿澄！',
    '你是我\u200b的主人。','好，阿文。我一直叫你MASTER。','你是我的主人呀，阿文！']) {
    assert.equal(clean(wrong,'阿澄',people,false,[],{...target,asked:false}),'',wrong);
  }
  for (const valid of ['主人公剛出場。','他是我的主人。','你是我的主人嗎？','你是我的主人？',
    '你是我新的同學。','主人說明天再來。','我喊你文姐的時候才發現叫錯人。','阿文，我平常叫你阿文。',
    '你才是這個故事的主人公。','要不我叫你文姐？','我叫你阿澄的同學過來幫忙。']) {
    assert.equal(clean(valid,'阿澄',people,false,[],{...target,asked:false}),valid,valid);
  }
  assert.equal(clean('你是我的主人。','阿澄',people,true,[],target).length,0,'wrong answer to an explicit name request');
  assert.equal(clean('你是我的主人。','阿澄',people,true,[],{...target,asked:false}),'你是我的主人。');
  assert.equal(clean('你是我的主人。','阿澄',people,false,null,target),'你是我的主人。','leave crisis rendering unchanged');
  const normal=turn({...input,message:'下雨天怎麼叫我過去？'}).address;
  assert.equal(normal.asked,false);
  assert.equal(clean('我打電話。','阿澄',people,false,[],{...normal,otherNames:[]}), '我打電話。');
  const unbound=turn({...input,nickname:''});
  assert.equal(unbound.address.asked,false);
  assert.doesNotMatch(unbound.pr+unbound.sys,/阿文/);
  assert.equal(clean('你叫阿澄，我也叫阿澄。','阿澄',people,false,[],
    {...target,target:'阿澄（其他成員）',nickname:'阿澄'}),'你叫阿澄，我也叫阿澄。');
}
assert.equal(clean('好',input.self,people,false,[{text:'好',ours:true}]),'好');
assert.equal(clean('主人，知道啦。',input.self,people,true,history),'主人，知道啦。');
assert.equal(clean('摺起來！',input.self,people,false,null),'摺起來！');
assert.equal(clean('🌱'.repeat(205),input.self,people,false,[]),'🌱'.repeat(200));
console.log('✓ 同一句只交給模型一次，兩條路徑一致。換稱呼抄句、重複口頭禪、越界代人發言和冒名都不會送出');
