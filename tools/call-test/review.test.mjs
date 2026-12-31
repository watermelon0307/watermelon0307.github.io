import assert from 'node:assert/strict';
import {digest} from '../../os/call-review.mjs';
const say=text=>({who:"user",text});
const reply=text=>({who:"char",text});
const rows=[
  reply("哈囉"),say("我星期三要交讀書筆記。"),reply("好啊。"),
  say("啊不對，我星期五要交讀書筆記。[[stay]]"),reply("星期五寫完就好。"),
  say("明天我要去圖書館借書。"),say("算了，不用了。"),
  reply("提醒我訂機票。"),say("他說「我要去跑步」。"),
  say("明天我要去嗎？"),say("我不要再去跑步了。"),
  reply("喂"),say("嗯嗯"),say("I need to review my notes."),
  say("I need to review my notes!"),reply("I'll make a note."),say("宿題をしなきゃ。"),
  say("한국어 연습을 해야 해."),say("我聽日要去圖書館。"),
  {who:"system",text:"不要摘錄這句話。"},
  {who:"user",shots:[{url:"private image"}],text:"[[internal]]"}
];
const bundle=digest(rows);
assert.deepEqual(bundle.tasks.map(r=>r.i),[3,13,16,17,18]);
assert.ok(bundle.highlights.length<=6&&bundle.highlights.length>0);
assert.ok(bundle.highlights.every(r=>!([1,5,12,19,20].includes(r.i))));
assert.doesNotMatch(JSON.stringify(bundle),/星期三|不要摘錄|internal|stay|private image/);
assert.deepEqual(digest([say("嗯"),reply("喂？"),reply("（唱了一首歌）")]).highlights,[]);
assert.deepEqual(digest([]).tasks,[]);
const long=digest(Array.from({length:2500},(_,n)=>say('我會去看第'+(n+1)+'集。')));
assert.equal(long.start,1750);
assert.equal(long.tasks.length,12);
assert.equal(long.tasks.at(-1).i,2499);
assert.deepEqual(long.highlights.map(r=>r.i),long.highlights.map(r=>r.i).sort((a,b)=>a-b));
console.log("✓ 本機通話摘錄限定來源、保留順序、濾除修正與非本人待辦，長對話限制處理範圍。");
