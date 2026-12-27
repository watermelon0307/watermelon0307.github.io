// The same answer checks run in the browser and when invited to reply away.
import assert from 'node:assert/strict';
import {runInNewContext} from 'node:vm';
import {sharedDialogue} from './shared.mjs';

const clean=runInNewContext(await sharedDialogue()+'\n;ywLinkText',{},{timeout:1000});
for(const owner of [true,false]){
  const answer=(s,nickname='阿文')=>clean(s,'阿澄',new Set(['阿澄','小文',nickname]),owner,
    [{text:'我改成19:30集合。',ours:false},{text:'阿澄，我改到幾點集合？',ours:false}],
    {nickname,target:'小文',asked:false,mixed:false,otherNames:['文姐','文仔'],clock:'19:30'});
  for(const s of ['阿文，19:30集合。','晚上七點半喔。'])assert.equal(answer(s),s,s);
  assert.equal(answer('鬧鐘，19:30。','鬧鐘'),'鬧鐘，19:30。');
  for(const s of [
    '阿文，你剛改到 19:30。','我記得你剛才把集合改到晚上七點半。','嗯，你說的是19:30。',
    '阿文，我聽到的是晚上七點半。','我記得，19:30。'
  ])assert.equal(answer(s),s,s);
  for(const s of [
    '阿文，我剛才改成19:30集合。','阿文，我剛剛把集合改到19:30。',
    '我刚刚将集合时间改为晚上七点半。','我 自 己 再改成19:30。',
    '阿文，我们刚改到19:30了。','19:30。我剛才改的。',
    '我又把時間改到晚上七點半。','我剛才改了集合時間，19:30。',
    '群主也改成19:30。','大家已經改為19:30。','他才說是晚上七點半。',
    '19:30，我剛才又改過。','阿文，我剛，才改成19:30。','阿文，我剛\u200b才改成19:30。',
    '我現在改成19:30。','阿文，我調整到19:30啦。','我先把這次的集合時間改好，19:30。',
    'I just moved it to 19:30.','We have already changed the meeting to 19:30.'
  ])assert.equal(answer(s),'',s);
  for(const s of ['19:30，阿文。','晚上七點半, @阿文!','19:30，文姐也知道。','19:30，阿文同學。'])
    assert.equal(answer(s),s,s);
  for(const s of ['19:30，文姐。','晚上七點半, @文仔!','19:30，文\u200b姐～','19:30，阿澄。'])
    assert.equal(answer(s),'',s);
  assert.equal(answer('19:30，主人。'),owner?'19:30，主人。':'');
  assert.equal(answer('19:30，文仔。','文仔'),'19:30，文仔。');
  // Sometimes the name of another member is also a real time. It
  // cannot replace or remove the fact this question was about.
  for(const s of ['阿文，晚上七點半。','晚上七點半，阿文。']){
    const verify=clean(s,'阿澄',new Set(['阿澄','小文','阿文']),owner,
      [{text:'我改成19:30集合。',ours:false},{text:'我改到幾點？',ours:false}],
      {nickname:'阿文',target:'小文',asked:false,otherNames:['晚上七點半'],clock:'19:30'});
    assert.equal(verify,s);
  }
  assert.equal(answer('七點半，19:30。','七點半'),'七點半，19:30。');
  assert.equal(answer('19:30，＠文仔。'),'');

  // A model returning its own instructions is not a reply.
  for(const s of ['用一句簡短的口語告訴阿文，19:30。','阿文，19:30。免署名或動作。',
    '用你的語氣回答對方剛改的時間。19:30。','19:30，先叫對方「阿文」。'])
    assert.equal(answer(s),'',s);
  assert.equal(answer('19:30'),'19:30');
  for(const s of ['阿文，週三。','週三，阿文。']){
    assert.equal(clean(s,'阿澄',new Set(['阿澄','小文','阿文']),owner,
      [{text:'我改成週三集合。',ours:false},{text:'我改成星期幾？',ours:false}],
      {nickname:'阿文',target:'小文',asked:false,otherNames:['週三'],weekday:'週三'}),s);
  }
  for(const s of ['阿文，取消了。','取消了，阿文。']){
    assert.equal(clean(s,'阿澄',new Set(['阿澄','小文','阿文']),owner,
      [{text:'我已經取消集合了。',ours:false},{text:'我改成星期幾？',ours:false}],
      {nickname:'阿文',target:'小文',asked:false,otherNames:['取消了'],calledOff:true}),s);
  }
  const off=s=>clean(s,'阿澄',new Set(['阿澄','阿文','文姐']),owner,
    [{text:'我取消集合了。',ours:false},{text:'我改成星期幾？',ours:false}],
    {nickname:'阿文',target:'小文',asked:false,otherNames:['文姐'],calledOff:true});
  for(const s of ['取消','已取消。','已取消，阿文。','阿文，集合已經取消了。','你說取消了。','取消了，阿文。'])assert.equal(off(s),s,s);
  for(const s of ['我取消集合了。','我剛才取消了。','你取消了星期三的集合。','阿文，集合取消了，不報日期，不代人。',
    '只回答「取消」這件事。','你在回覆對方，狀態是「已取消」。','已取消，別代人做決定。','狀態是「已取消」。','阿文，說明集合狀態，取消了。','阿文，已取消。不用日期、動作或署名。','集合取消了，文姐。'])
    assert.equal(off(s),'',s);
  for(const s of ['阿文，下週五晚上七點半。','下週五，19:30，阿文。','下週五19:30，阿文。']){
    assert.equal(clean(s,'阿澄',new Set(['阿澄','小文','阿文']),owner,
      [{text:'我改成下週五晚上七點半集合。',ours:false},{text:'我改成哪天幾點？',ours:false}],
      {nickname:'阿文',target:'小文',asked:false,otherNames:['下週五','19:30','下週五晚上七點半','下週五19:30'],
        weekday:'下週五',clock:'19:30'}),s);
  }
  const together=s=>clean(s,'阿澄',new Set(['阿澄','小文','阿青']),owner,
    [{text:'我改成下週五晚上七點半集合。',ours:false},{text:'我改成哪天幾點？',ours:false}],
    {nickname:'阿青',target:'小文',asked:false,otherNames:['小禾'],weekday:'下週五',clock:'晚上七點半'});
  for(const s of [
    '你說下週五晚上七點半，阿青。','下週五晚上七點半，跟你剛才說的一樣。','阿青，改成下週五19:30。',
    '下週五晚上七點半，阿青！','我記得是下週五19:30。'
  ])assert.equal(together(s),s,s);
  for(const s of [
    '改成下週五晚上七點半，阿青也一樣。','下週五19:30，別人也跟你一樣。','下週五晚上七點半，群主也是。',
    '下週五19:30集合。大家都同一時間。','下周五19:30，其他人也是一样。','下週五19:30，阿青也會來。',
    '大家一起下週五19:30。','下週五19:30。他也同意。','下週五19:30，每個人都能到。'
  ])assert.equal(together(s),'',s);
  for(const s of [
    '19:30，我已更新行事曆。','阿文，晚上七點半，已同步。','19:30。已設定提醒。','19:30，我已经设好闹钟。',
    '阿文，19:30。已同步日历。','19:30，我通知大家了。','19:30，已寄出邀請。','19:30，我替你改好了。',
    '19:30，我幫你記在待辦了。','已預訂晚上七點半。','19:30，我已訂位。','19:30，我會通知群友。',
    '晚上七點半，我已更新行 事\u200b曆。','19:30, added to your calendar.','I booked it for 19:30.',
    '19:30，我已發送邀請。','19:30，提醒已設定。'
  ])assert.equal(answer(s),'',s);
}
console.log('Group time corrections reject speaker swaps and unsupported calendar, reminder, contact and booking claims.');
