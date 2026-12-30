import test,{beforeEach,afterEach} from 'node:test';
import assert from 'node:assert/strict';
import {File as BufferFile} from 'node:buffer';
import {listen,listening} from '../../chizu/core/speech.mjs';
import {startRecording,audioSuffix} from '../../chizu/modules/voice/recorder.mjs';
import {rowsOf,clock,timeOf,asCaptions,canExport,plain,hasTime,activeCue,shiftTimes,correctedTime,asNotes,secondsFor,safeName,highlights} from '../../chizu/modules/voice/transcript.mjs';

globalThis.File??=BufferFile;
globalThis.window={SpeechRecognition:class{start(){throw Error('不能開第二個麥克風');}}};
const vtt='\uFEFFWEBVTT\r\n\r\nNOTE 只給編輯的人\r\n這不是字幕\r\n\r\na\r\n00:01.250 --> 00:02.075 line:85%\r\n第一行\r\n第二行\r\n\r\n00:01:03.100 --> 00:01:05.210\r\n最後一句\r\n';
test('匯入 WebVTT 註解與多行字幕，SRT 與 VTT 轉換保留每段原文和毫秒',()=>{
  const rows=rowsOf(vtt);
  assert.deepEqual(rows,[{t:1.25,end:2.075,text:'第一行\n第二行'},{t:63.1,end:65.21,text:'最後一句'}]);
  assert.equal(asCaptions(rows,'srt'),'1\n00:00:01,250 --> 00:00:02,075\n第一行\n第二行\n\n2\n00:01:03,100 --> 00:01:05,210\n最後一句\n');
  for(const type of ['srt','vtt'])assert.deepEqual(rowsOf(asCaptions(rows,type)),rows);
  assert.equal(secondsFor(rows),65.21);
  assert.deepEqual([0,1.25,2.074,2.075,54,64,65.21].map(t=>activeCue(rows,t)),[-1,0,0,-1,-1,1,-1]);
  assert.equal(clock(3599.9999,true),'01:00:00.000');
  assert.equal(timeOf('10:30:00,555'),37800.555);
});
test('沒有起訖時間不猜測，錯誤時間不悄悄丟棄，空白段落也不可輸出',()=>{
  const rows=[{t:0,end:0,text:'只有文字'}];
  assert.equal(plain(rows),'只有文字');
  assert.equal(canExport(rows),false);
  assert.throws(()=>asCaptions(rows),/完整時間/);
  assert.equal(canExport([{t:2,end:3,text:' '}]),false);
  assert.equal(hasTime({t:3,end:3.00002}),false);
  for(const s of ['WEBVTT','00:70.001 --> 00:80.001\n內容',vtt+'\n2\n壞時間\n文字','00:01.000 --> 00:00.999\n不可能']){
    assert.throws(()=>rowsOf(s),/字幕/);
  }
  assert.equal(safeName('../報告.mp3'),'_報告');
  assert.equal(safeName(''), '語音筆記');
});
test('逐字稿和手動時間標記分開保留，手動修正後從新文字重新擷取待辦',async()=>{
  const rows=rowsOf(vtt);
  rows[0].text='修正文字';
  const text=asNotes({rows,marks:[{t:4,text:'決議'}]});
  assert.match(text,/\[00:00:04\] 決議/);
  assert.match(text,/\[00:00:01\.250\] 修正文字/);
  assert.equal(text.includes('第一行'),false);
  const report=await highlights('明天下午四點前寄出簡報。\n待辦：整理測試筆記。','2026-12-29T08:00:00+08:00');
  assert.equal(report.partial,false);
  assert.ok(report.tasks.some(s=>/整理測試筆記/.test(s)));
});

test('口述的待辦標籤可以用停頓或空格，核對時帶上完整日期和時間',async()=>{
  const now='2026-12-28T09:00:00+08:00';
  const sample='待辦 整理訪談筆記\n明天下午 3 點參加讀書會\n午餐 120 元\n咖啡 65 元\n合計 185';
  assert.deepEqual((await highlights(sample,now)).tasks,['整理訪談筆記']);
  const repeated=await highlights('讀書會討論主題。'.repeat(270)+'\n待辦 明天下午五點交回草稿。',now);
  assert.equal(repeated.points.length,new Set(repeated.points).size);
  assert.deepEqual(repeated.tasks,['2026-12-29 17:00 交回草稿']);
  const text='待辦，明天下午五點交回草稿\n待办 12/31 前寄出簡報。\n待辦 已完成了作業。\n待辦 這是什麼？';
  assert.deepEqual((await highlights(text,now)).tasks,['2026-12-29 17:00 交回草稿','2026-12-31 寄出簡報']);
  assert.deepEqual((await highlights('待辦事項：領包裹\nTODO send email',now)).tasks,['領包裹','send email']);
});

test('逐句校正可使用秒數或時間碼，不能逆序、倒轉或改掉文字',()=>{
  const rows=rowsOf(vtt),original=asCaptions(rows);
  const row=correctedTime(rows,1,'2,750','00:01:06.200');
  assert.deepEqual(row,{text:'最後一句',t:2.75,end:66.2});
  assert.throws(()=>correctedTime(rows,0,'64','68'),/前後/);
  assert.throws(()=>correctedTime(rows,1,'0.01','9'),/前後/);
  for(const bad of ['0','-1','',null,1.0001,'abc','00:62.000',Infinity])assert.throws(()=>correctedTime(rows,0,1,bad));
  assert.equal(asCaptions(rows),original);
  assert.ok(asNotes({rows:[row],marks:[{t:1.287,text:'細節'}]}).includes('[00:00:01.287] 細節'));
});

test('重疊字幕保留仍在播放的長句，整體校時保留相對位置與毫秒，不裁切起點',()=>{
  const rows=[{t:.1,end:6,text:'長句'},{t:1,end:3,text:'短句'},{t:1,end:2,text:'同時開始'}];
  assert.deepEqual([0,.1,1,2,3,6].map(t=>activeCue(rows,t)),[-1,0,2,1,0,-1]);
  const next=shiftTimes(rows,'0,125',1);
  assert.equal(next[0].t,.225);
  assert.equal(next[0].end,6.125);
  assert.deepEqual(shiftTimes(next,'0.125',-1),rows);
  assert.equal(shiftTimes(rows,'0.1',-1)[0].t,0);
  assert.throws(()=>shiftTimes(rows,'0.101',-1),/零秒/);
  assert.throws(()=>shiftTimes(rows,'36000000',1),/範圍/);
  for(const v of ['0.0001','-1','0','abc','1.2345','Infinity','',null])assert.throws(()=>shiftTimes(rows,v,1));
  assert.throws(()=>shiftTimes(rows,1,0));
  assert.throws(()=>shiftTimes([{text:'未定時'}],1,1));
  assert.deepEqual(rowsOf(asCaptions(next)),next);
  assert.equal(rows[0].t,.1);
});

let log,ms,request,tracks,record,rec,settings;
const stream=()=>({getTracks:()=>tracks,getAudioTracks:()=>tracks});
beforeEach(()=>{
  ms=0;rec=null;log={acquired:0,options:[],state:null};
  tracks=[Object.assign(new EventTarget(),{enabled:true,stopped:false,stop(){this.stopped=true;}})];
  request=async()=>stream();
  Object.defineProperty(globalThis,'navigator',{configurable:true,value:{mediaDevices:{
    getUserMedia(opts){log.options.push(opts);return request();}
  }}});
  globalThis.MediaRecorder=class {
    mimeType='audio/mp4';
    state='inactive';
    constructor(){log.acquired++;record=this;}
    start(){this.state='recording';}
    pause(){this.state='paused';}
    resume(){this.state='recording';}
    chunk(text){this.ondataavailable?.({data:new Blob([text],{type:'audio/mp4'})});}
    stop(){
      this.state='inactive';
      queueMicrotask(()=>{this.chunk('尾段');this.onstop?.();});
    }
  };
  settings={now:()=>ms,setState:s=>{log.state=s;},limit:90000};
});
afterEach(()=>{rec?.discard();assert.equal(listening.peek(),null);});

test('停止等待權限後才收到麥克風，不建立錄音器且關閉每一條音軌',async()=>{
  let release;
  request=()=>new Promise(ok=>release=ok);
  rec=startRecording(settings);
  assert.equal(log.state.phase,'waiting');
  rec.stop();
  assert.equal(await rec.done,null);
  release(stream());await Promise.resolve();
  assert.equal(tracks[0].stopped,true);
  assert.equal(log.acquired,0);
});
test('只要求聲音，暫停時間不累計，同頁聽寫不可同時啟用，停止後保留最後片段',async()=>{
  rec=startRecording(settings);await Promise.resolve();
  assert.equal(log.state.phase,'recording');
  assert.deepEqual(log.options,[{audio:true,video:false}]);
  await assert.rejects(listen(),/使用中/);
  assert.throws(()=>startRecording(settings),/使用中/);
  ms=2100;
  record.chunk('第一段');
  rec.pause();ms+=4000;
  assert.equal(rec.elapsed(),2.1);assert.equal(tracks[0].enabled,false);
  rec.pause();
  assert.equal(tracks[0].enabled,true);
  ms+=250;
  rec.stop();rec.stop();
  assert.ok(tracks[0].stopped);
  const result=await rec.done;
  assert.equal(result.file.type,'audio/mp4');assert.match(result.file.name,/\.m4a$/);
  assert.equal(await result.file.text(),'第一段尾段');
  assert.equal(result.seconds,2.35);assert.equal(result.limitHit,false);
  assert.equal(audioSuffix('audio/ogg; codecs=opus'),'ogg');
});
test('錄音達到容量或音軌中斷會停止並回收資源，權限拒絕也能重新使用',async()=>{
  rec=startRecording({...settings,limit:4});await Promise.resolve();
  record.chunk('1234');
  assert.equal((await rec.done).limitHit,true);
  assert.ok(tracks[0].stopped);
  tracks[0].stopped=false;
  rec=startRecording(settings);await Promise.resolve();
  tracks[0].dispatchEvent(new Event('ended'));
  assert.equal((await rec.done).limitHit,false);
  assert.ok(tracks[0].stopped);
  request=()=>Promise.reject(new DOMException('denied','NotAllowedError'));
  rec=startRecording(settings);
  await assert.rejects(rec.done,/允許使用麥克風/);
});

// 無限長度的串流標頭只有 25 位元組 Info；測試只用自行產生的中繼資料，不需要音訊取樣。
test('WebM 只替新錄的串流補長度，已知長度或不同容器完整保留',async()=>{
  const {durationHeader,withDuration}=await import('../../chizu/modules/voice/webm.mjs');
  const raw=Buffer.from('1a45dfa39f4286810142f7810142f2810442f381084282847765626d42878104428581021853806701ffffffffffffff1549a966992ad7b1830f42404d80864368726f6d655741864368726f6d651654ae6b8055aa','hex');
  const before=Buffer.from(raw),out=durationHeader(raw,2.326);
  assert.equal(out.to,78);
  assert.equal(new DataView(out.bytes.buffer).getFloat64(out.to+3),2326);
  assert.deepEqual(raw,before);
  const original=new File([raw],'memo.webm',{type:'audio/webm;codecs=opus'});
  const fixed=await withDuration(original,2.326);
  const bytes=new Uint8Array(await fixed.arrayBuffer());
  assert.equal(fixed.size,original.size+11);
  assert.deepEqual(Buffer.from(bytes.slice(out.to+11)),raw.slice(out.to));
  assert.equal(durationHeader(bytes,4.2),undefined);
  assert.equal(await withDuration(fixed,2.7),fixed);
  assert.equal(await withDuration(original,0),original);
  const different=new File([raw],'demo.m4a',{type:'audio/mp4'});
  assert.equal(await withDuration(different,9),different);
  for(let i=0;i<out.to+4;i++)assert.equal(durationHeader(raw.slice(0,i),1.2),undefined);
  const finite=Buffer.from(raw);finite[47]=1;
  assert.equal(durationHeader(finite,1.2),undefined);
  const indexed=Buffer.from(raw);indexed[48]=0x11;
  assert.equal(durationHeader(indexed,1.2),undefined);
});
