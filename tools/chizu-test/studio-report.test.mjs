import test from 'node:test';
import assert from 'node:assert/strict';
import {prepareReport} from '../../chizu/modules/media/report.mjs';
import {looksTimed} from '../../chizu/modules/media/markers.mjs';
import {chapters,parseTrack,timelineText,when} from '../../chizu/modules/media/timeline.mjs';
import {pairDraft,sources,revise,empty} from '../../chizu/modules/media/model.mjs';

const clips='\uFEFF2\r\n00:01:01,020 --> 00:01:07,100\r\n相同的台詞 📚\r\n\r\n'+
  '1\r\n00:00:01,000 --> 00:00:03,000\r\n相同的台詞 📚\r\n\r\n'+
  '3\r\n00:01:08,000 --> 00:01:10,000\r\n待辦 整理讀書會的筆記。\r\n\r\n';
const selection='[1] V2 · 00:00:00.100\n資料甲\n書單二\n\n[2] V1 · 00:00:04.000\n不同影片\n\n[3] V2 · 00:00:00.400\n分享';
const vtt='WEBVTT\n\nNOTE 測試\n不要包含此註解\n\nfirst\n00:00.400 --> 00:02.150 align:start\n第一行\n第二行 🎙️\n\nthird\n00:04.000 --> 00:05.000\n第三行';
const docs=[{name:'發言.srt',text:clips},{name:'影格筆記',text:selection},{name:'會議紀錄.txt',text:'📚 讀書會\n決議：下次一起讀散文。\n待辦 準備便利貼\n哪一天集合？'}];
function report(files,mode){
  const out=prepareReport(files,{mode,interval:60,now:'2026-12-30T08:00:00+08:00'});
  for(const ref of out.references){
    const raw=files[ref.index].text.replace(/\r\n?/g,'\n');
    assert.ok(ref.text.trim());
    assert.equal(raw.slice(ref.from,ref.to),ref.text);
  }
  return out;
}

test('字幕按播放時間排序，重複的句子仍各自對到正確位置',()=>{
  for(const text of [clips,selection,vtt,'[00:08] 開場\n[61:01] 續集','[00:00:00.123] 試聽']){
    assert.ok(looksTimed(text));
    const track=parseTrack(text,true);
    assert.ok(track.length);
    for(const row of track)assert.equal(text.replace(/\r\n?/g,'\n').slice(row.from,row.to),row.text);
  }
  const [a,b,c]=parseTrack(clips);
  assert.ok(a.from>b.from);assert.equal(a.text,b.text);
  assert.deepEqual([a,b,c].map(when),['00:00:01–00:00:03','00:01:01.020–00:01:07.100','00:01:08–00:01:10']);
  assert.equal(parseTrack('[61:01] 續集')[0].t,3661);
  assert.equal(parseTrack(vtt).length,2);
  assert.ok(!timelineText([{name:'測試',text:vtt}]).includes('不要包含'));
  assert.equal(parseTrack('今天 13:00 自習').length,0);
  assert.equal(parseTrack('[12:61] 不合法').length,0);
  assert.equal(parseTrack('購物 19:30\n[1] 125 元').length,0);
  assert.throws(()=>parseTrack('00:00:02,100 --> 00:00:01,500\n第一行',true),/有效時間/);
});
test('多段影片、錄音分開計時，無時間不猜秒數，完整匯出包含後段',()=>{
  const out=report(docs,'時間軸與章節');
  assert.match(out.text,/2 個章節 · 3 段/);
  assert.match(out.text,/V1 · 00:00:04/);assert.match(out.text,/V2 · 00:00:00.100/);
  assert.match(out.text,/沒有時間標記/);assert.equal(out.references.length,6);
  assert.equal(chapters(parseTrack(selection),60).length,2);
  assert.equal(chapters(parseTrack(clips),180).length,1);
  assert.throws(()=>report([docs[2]],'時間軸與章節'),/找不到有效時間/);
  const more=[{name:'訪談',text:Array.from({length:55},(_,i)=>'['+i+':00] 內容'+i).join('\n')}];
  const list=report(more,'時間軸與章節');
  assert.equal(list.references.length,55);assert.match(list.text,/僅列前 24 章/);
  assert.doesNotMatch(list.text,/內容54/);
  assert.match(timelineText(more,60),/00:54:00\n內容54/);
});
test('會議紀錄、課堂、研究和簡報各用不同格式，摘錄能回到原始文字',()=>{
  const a=report(docs,'會議紀錄');
  assert.match(a.text,/決議原文\n- 第 2 行　決議：下次一起讀散文/);
  assert.match(a.text,/待釐清/);assert.match(a.text,/待辦建議/);
  assert.ok(a.tasks.some(t=>t.title==='整理讀書會的筆記'));
  assert.ok(a.tasks.some(t=>t.title==='準備便利貼'));
  const b=report(docs,'重點摘要');
  assert.match(b.text,/00:00:01–00:00:03/);assert.match(b.text,/V2 · 00:00:00.100/);
  assert.doesNotMatch(b.text,/-->/);
  const c=report(docs,'課堂筆記'),d=report(docs,'研究報告');
  assert.match(c.text,/關鍵詞/);assert.match(d.text,/僅整理已選文件/);
  assert.match(report(docs,'簡報大綱').text,/^# 簡報大綱\n\n## \[1\] 發言.srt\n-/);
  const e=report([{text:'[p.1]\n序言\n[p.2]\n決議：週末的活動移到下午。',name:'讀書會.PDF'}],'會議紀錄');
  assert.ok(e.references.some(x=>x.page==='2'&&x.text.includes('活動')));
  const code=report([{name:'課堂.mjs',text:'// TODO review\nexport function check(){throw Error("不可執行");}'}],'程式解釋');
  assert.match(code.text,/沒有執行程式/);
  assert.match(code.text,/export function check/);
  assert.equal(code.references.length,2);
});
test('原稿與新稿對調只提取目前新稿的建議，與模型整理共用規則',()=>{
  const docs=[{name:'甲',text:'待辦 買牛奶'},{name:'乙',text:'待辦 寄信'}];
  const a=empty(),b=revise(a,pairDraft(a,docs)),c=revise(b,pairDraft(b,[...docs].reverse()));
  assert.equal(c.rows.length,2);assert.equal(c.reverse,true);
  for(const extrasOnly of [false,true]){
    const use=data=>prepareReport(sources(data),{mode:data.mode,extrasOnly}).tasks.map(t=>t.title);
    assert.deepEqual(use(b),['寄信']);assert.deepEqual(use(c),['買牛奶']);
  }
});

test('僅用目前顯示的時間段提供標籤和待辦，摘要則保留沒有時間的開頭',()=>{
  const f={name:'錄音',text:'待辦 整理開場資料\n\n[00:14] 今天開會\n決議：週日讀書。\n待辦 整理讀書會筆記\n[01:42] 謝謝。'};
  const a=report([f,docs[2]],'會議紀錄');
  assert.match(a.text,/整理開場資料/);
  assert.match(a.text,/決議原文\n- 00:00:14　決議：週日讀書/);
  assert.ok(a.references.some(r=>r.line===1&&!r.stamp));
  for(const extra of [false,true]){
    const b=prepareReport([f,docs[2]],{mode:'時間軸與章節',extrasOnly:extra});
    assert.deepEqual(b.tasks.map(t=>t.title),['整理讀書會筆記']);
    assert.deepEqual(b.tags,prepareReport([f],{mode:'時間軸與章節',extrasOnly:extra}).tags);
    const ref=b.tasks[0].origin;
    assert.equal(ref.index,0);
    assert.equal(ref.stamp,'00:00:14');
    assert.equal(f.text.slice(ref.from,ref.to),'整理讀書會筆記');
  }
  const long=report([{name:'會議',text:'[00:15] '+('社團會議。\n'.repeat(8680))+'[02:00] 決議：不該看見。'}],'會議紀錄');
  assert.match(long.text,/前 5 萬字/);
  assert.doesNotMatch(long.text,/不該看見/);
  assert.ok(long.references.every(r=>!r.text.includes('不該看見')));
});
