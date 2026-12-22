import {test} from 'node:test';
import assert from 'node:assert/strict';
import {ReplayDeck,stampMs} from '../../os/air/replay.mjs';
import {timeline} from '../../os/air/music.mjs';
import {replay,replayResults,replayButtons} from '../../os/air/views.mjs';

const at=value=>new Date(Date.UTC(2031,9,10,0,0,value)).toISOString();
const feed=timeline([
  {seq:1,at:at(0),kind:'open'},
  {seq:2,at:at(1),kind:'song',track:'orbit',name:'長頸鹿',text:'沒排到的歌'},
  {seq:3,at:at(2),kind:'play',cue:at(4),track:'kite',played:{tracks:['kite','paper','pool'],ms:55600}},
  {seq:4,at:at(6),kind:'note',text:'第一封來信',name:'禾'},
  {seq:5,at:at(10),kind:'question',text:'是風箏嗎？',name:'阿鯨',mine:true},
  {seq:6,at:at(15),kind:'cast',text:'ＷａｒｍＴＨ  燈塔  <img>',artist:'晴',name:'河岸'},
  {seq:7,at:at(21),kind:'chat',text:'<script> & 你好',name:'月'},
  {seq:8,at:at(59.6),kind:'stop'},
  {seq:9,at:at(60),kind:'play',track:'signal',cue:at(62),played:{ms:0,tracks:['signal']}},
  {seq:10,at:at(61),kind:'end'}
]);
test('Only visible text and reached cues, NFKC, safe result snippets and separate requests',()=>{
  const d=new ReplayDeck(feed);
  assert.deepEqual(d.find('music','').map(i=>d.entries[i].seq),['3-0','3-1']);
  assert.deepEqual(d.find('hosts','').map(i=>feed[i].seq),[4,6]);
  assert.deepEqual(d.find('roles','燈塔 晴 warmth'),[5]);
  assert.deepEqual(d.find('mine',''),[4]);
  assert.deepEqual(d.find('questions','阿鯨'),[4]);
  assert.deepEqual(d.find('requests','近地軌道'),[1]);
  assert.deepEqual(d.find('all','潮池倒影'),[]);
  assert.deepEqual(d.find('toString',''),[]);
  const hits=replayResults(d,d.find('all',''),0).html;
  assert.doesNotMatch(hits,/<script>|<img>|data-id="8"/);
  assert.match(hits,/&lt;script&gt; &amp; 你好/);
  assert.match(hits,/下一頁/);
  assert.match(replayResults(d,d.find('all',''),1).html,/上一頁/);
});
test('Paused score resumes in the right segment, follows text, loses no time after throttled timers',()=>{
  const d=new ReplayDeck(feed);
  assert(d.jump(2));
  d.play(5);d.tick(1510);
  assert.equal(d.offset,1505);
  assert.equal(d.cue().track,'kite');
  d.pause(2005);d.tick(60000);
  assert.equal(d.offset,2000);
  assert.equal(d.cue(),null);
  d.play(62000);d.tick(63000);
  assert.equal(d.entry.kind,'note');
  assert.equal(d.at-Date.parse(d.cue().cue),3000);
  d.tick(63000);d.tick(0);d.tick(63000);
  assert.equal(d.at-Date.parse(d.cue().cue),3000);
  d.skip(1,63100);
  assert.equal(d.entry.kind,'question');
  assert.equal(d.cue().track,'kite');
  d.jump(8);d.play(71000);
  assert.equal(d.entry.kind,'stop');assert.equal(d.cue(),null);
  d.tick(170000);
  assert(d.done);assert(!d.rolling);
  d.play(175000);assert.equal(d.at,0);
  assert.equal(d.entry.kind,'open');
});
test('Modes retain source indices. Omitted posts switch to all. Last song plays even when selected directly',()=>{
  const d=new ReplayDeck(feed);
  assert(d.select('stage'));
  assert.deepEqual(d.list.map(row=>feed[row.index].seq),['3-0',4,6,'3-1']);
  assert(d.select('music',2));
  assert.match(replayButtons(d,false).html,/開啟配樂並播放/);
  assert.equal(d.duration,55600);
  d.play(0);d.tick(48000);
  assert.equal(d.current,1);
  assert.equal(d.entry.track,'paper');
  assert.equal(d.cue().lengthMs,7600);
  d.pause(48200);d.play(180000);
  assert.equal(d.index,7);
  assert.equal(d.offset,200);
  d.tick(187399);assert(!d.done);
  d.tick(187400);assert(d.done);
  d.seek(48400);assert.equal(d.offset,400);
  assert(d.jump(4));assert.equal(d.mode,'all');assert.equal(d.entry.kind,'question');
  assert(!d.rolling);
  assert(!d.select('music',Infinity));assert(!d.jump(200));
  assert.equal(d.index,4);
  d.seek(NaN);assert.equal(d.index,4);
  assert.equal(stampMs(7501000),'125:01');
});
test('No music offered without a real track. Speed, no missing boundary, and a 2400-entry timeline',()=>{
  const entries=Array.from({length:2400},(_,i)=>({seq:i+1,kind:'chat',text:'日記 '+i}));
  const d=new ReplayDeck(entries);
  assert.deepEqual(d.modes,['all']);
  assert(!d.select('music'));
  assert.doesNotMatch(replay({deck:d},.5).html,/只聽配樂/);
  const n=d.duration;
  assert(d.select('all',2));
  assert.equal(d.duration,n/2);
  for(let i=0;i<d.list.length;i++){
    const {start,end}=d.list[i];
    d.seek(start);assert.equal(d.index,i);
    d.seek(end-.01);assert.equal(d.index,i);
  }
  assert.equal(d.find('all','日記').length,2400);
  assert.equal(d.find('all','日記 2399').at(-1),2399);
});

test('Two occurrences of one song have distinct, seekable positions',()=>{
  const entries=timeline([{seq:20,kind:'play',at:at(0),cue:at(2),track:'paper',played:{tracks:['paper','paper'],ms:81250}}]);
  const d=new ReplayDeck(entries);
  assert.deepEqual(d.find('music','紙飛機'),[0,1]);
  assert(d.select('music'));
  d.play(0);
  d.tick(47999);assert.equal(d.cue().seq,'20-0');
  d.tick(48000);assert.equal(d.cue().seq,'20-1');
  assert.equal(d.cue().lengthMs,33250);
  d.jump(1,1200);d.play(80000);
  assert.equal(d.at,49200);
});
