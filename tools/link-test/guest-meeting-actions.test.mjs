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
    '19:30，我已更新行事曆。','阿文，晚上七點半，已同步。','19:30。已設定提醒。','19:30，我已经设好闹钟。',
    '阿文，19:30。已同步日历。','19:30，我通知大家了。','19:30，已寄出邀請。','19:30，我替你改好了。',
    '19:30，我幫你記在待辦了。','已預訂晚上七點半。','19:30，我已訂位。','19:30，我會通知群友。',
    '晚上七點半，我已更新行 事\u200b曆。','19:30, added to your calendar.','I booked it for 19:30.',
    '19:30，我已發送邀請。','19:30，提醒已設定。'
  ])assert.equal(answer(s),'',s);
}
console.log('Group time corrections reject unsupported calendar, reminder, contact and booking claims.');
