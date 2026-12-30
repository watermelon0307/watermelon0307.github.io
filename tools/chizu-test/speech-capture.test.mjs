// 可控制 Web Speech 時序，不連接語音服務、不啟用真實麥克風。
import test, {beforeEach,afterEach} from 'node:test';
import assert from 'node:assert/strict';
let raw = '{}';
globalThis.localStorage = {
  getItem() { return raw; }, setItem(_,v) { raw=v; }
};
const {settings}=await import('../../chizu/core/settings.mjs');
const {listen,listening,speak,speaking,stopSpeak,speechParts}=await import('../../chizu/core/speech.mjs');

let availability,current,starts,aborts,played,stops,voices;
class Ears {
  static available(){return availability;}
  processLocally=false;
  start(){current=this;starts++;}
  stop(){this.onend();}
  abort(){aborts++;this.onend();}
  hear(...entries){
    this.onresult({resultIndex:Math.max(0,entries.length-1),
      results:entries.map(([transcript,isFinal=true])=>({0:{transcript},isFinal}))});
  }
}
test('離開分頁會取消準備中的辨識和進行中的連續聽寫，回到前景不自行收音',async()=>{
  const page=globalThis.document=Object.assign(new EventTarget(),{hidden:false});
  const leave=()=>{page.hidden=true;page.dispatchEvent(new Event('visibilitychange'));};
  try{
    const check=deferred();
    availability=check.promise;
    const preparing=listen();
    leave();
    await assert.rejects(preparing,{name:'AbortError'});
    check.resolve('available');
    await assert.rejects(listen(),{name:'AbortError'});
    assert.equal(starts,0);
    page.hidden=false;
    availability='available';
    const seen=[],active=await listen({continuous:true,onText:t=>seen.push(t)});
    current.hear(['前景']);
    leave();
    assert.equal(await active.done,'');
    assert.equal(aborts,1);
    current.hear(['背景']);
    current.onend();
    page.hidden=false;
    page.dispatchEvent(new Event('visibilitychange'));
    assert.deepEqual(seen,['前景']);
    assert.equal(starts,1);
  }finally{delete globalThis.document;}
});

function deferred(){
  let resolve;
  const promise=new Promise(ok=>{resolve=ok;});
  return {resolve,promise};
}
beforeEach(()=>{
  availability='unavailable';
  starts=aborts=stops=0;played=[];current=null;
  voices=[{lang:'zh-TW',voiceURI:'net',localService:false}];
  globalThis.window={SpeechRecognition:Ears};
  globalThis.speechSynthesis={
    getVoices(){return voices;},
    speak(u){played.push(u);u.onstart?.({charIndex:0});},
    cancel(){stops++;}
  };
  globalThis.SpeechSynthesisUtterance=class{constructor(text){this.text=text;}};
  settings.set('ai.localOnly',false);
});
afterEach(()=>{
  stopSpeak();
  assert.equal(listening.peek(),null);
  assert.equal(speaking.peek(),null);
});

test('瀏覽器重送或撤回同一輪暫時結果，不重複附加、不保留舊尾巴',async()=>{
  const events=[];
  const cap=await listen({onText:(t,last)=>events.push([t,last])});
  current.hear(['今天'],['午餐',false]);
  current.hear(['今天'],['午餐',false],['五',false]);
  current.hear(['今天'],['午餐',false]);
  current.hear(['今天'],['午餐'],['一百二十元']);
  current.hear(['今天'],['午餐'],['一百二十元']);
  cap.stop();
  assert.equal(await cap.done,'今天午餐一百二十元');
  current.hear(['已結束的聽寫']);
  current.onerror({error:'not-allowed'});
  assert.equal(cap.complete,true);
  assert.deepEqual(events,[['今天午餐',false],['今天午餐五',false],['今天午餐',false],['今天午餐一百二十元',true]]);
});
test('只有暫時結果或內容被收回時，不能當成已定稿',async()=>{
  const first=await listen();
  current.hear(['可能是誤聽',false]);current.onend();
  assert.equal(await first.done,'可能是誤聽');
  assert.equal(first.complete,false);
  const second=await listen();
  current.hear(['已收回',false]);current.hear();
  second.stop();
  assert.equal(await second.done,'');
  assert.equal(second.complete,false);
});
test('重開連續聽寫只銜接已確認文字，前景輸入接手後舊工作不再重啟',async()=>{
  const cap=await listen({continuous:true,who:'background'});
  const old=current;
  current.hear(['早安'],['暫時',false]);current.onend();
  current.hear(['下一句']);current.onend();
  assert.equal(starts,3);
  await assert.rejects(listen({continuous:true}),/使用中/);
  const next=await listen({who:'foreground'});
  assert.equal(await cap.done,'');
  assert.equal(aborts,1);
  old.onend();old.hear(['我不應覆蓋下一輪']);
  assert.equal(starts,4);
  assert.equal(listening.peek().who,'foreground');
  current.hear(['下一輪']);
  next.stop();
  assert.equal(await next.done,'下一輪');
});
test('等待語言包時取消、切換工作或關頁，遲到的結果都不得打開麥克風',async()=>{
  const ctl=new AbortController(),query=deferred();
  availability=query.promise;
  const first=listen({signal:ctl.signal});
  ctl.abort();
  await assert.rejects(first,{name:'AbortError'});
  await assert.rejects(listen({signal:ctl.signal}),{name:'AbortError'});
  const second=listen();
  availability='available';
  const live=await listen({who:'new'});
  await assert.rejects(second,{name:'AbortError'});
  query.resolve('available');await Promise.resolve();
  assert.equal(starts,1);
  assert.equal(listening.peek().who,'new');
  assert.equal(current.processLocally,true);
  live.abort();assert.equal(await live.done,'');
});
test('純本機模式阻擋線上辨識，也在使用者剛修改設定時停止正在傳送的語音',async()=>{
  const words=[];
  const net=await listen({onText:t=>words.push(t)});
  current.hear(['未完成',false]);
  settings.set('ai.localOnly',true);
  await assert.rejects(net.done,/停止線上聽寫/);
  current.hear(['不接受遲來結果']);
  assert.equal(aborts,1);assert.deepEqual(words,['未完成']);
  await assert.rejects(listen(),/純本機模式/);
  availability='available';
  const local=await listen();
  assert.equal(current.processLocally,true);
  settings.set('ai.localOnly',false);settings.set('ai.localOnly',true);
  current.hear(['離線成功']);local.stop();
  assert.equal(await local.done,'離線成功');
  assert.equal(starts,2);
});
test('可用性查詢不能繞過本機限制，缺少裝置辨識能力時須中止',async()=>{
  availability='available';
  window.SpeechRecognition=class {
    static available(){return 'available';}
    start(){starts++;}
  };
  await assert.rejects(listen({localOnly:true}),/離線聽寫/);
  window.SpeechRecognition=Ears;
  const query=deferred();availability=query.promise;
  const prep=listen();
  settings.set('ai.localOnly',true);
  query.resolve('unavailable');
  await assert.rejects(prep,/純本機模式/);
  assert.equal(starts,0);
});
test('朗讀按照原文回報位置，長句切段不切斷中文字、合成字和表情',()=>{
  const text='  這是開頭。 \n'+'字'.repeat(159)+'𠮷'+'字'.repeat(157)+'👨‍👩‍👧‍👦'+'a'.repeat(150)+'e\u0301'+
    '字'.repeat(2000)+'。   '+('one two three '.repeat(38)).trim()+'？';
  const parts=Array.from(speechParts(text));
  assert.ok(parts.length>13);
  assert.equal(parts.map(p=>p.text).join('').replace(/\s/g,''),text.replace(/\s/g,''));
  for(const p of parts){
    assert.ok(p.text.length>0&&p.text.length<=160);
    assert.equal(text.slice(p.at,p.at+p.text.length),p.text);
    assert.ok(!/^[\uDC00-\uDFFF\u0301\u200d]|[\uD800-\uDBFF\u200d]$/.test(p.text));
  }
  assert.ok(parts.some(p=>p.text.includes('👨‍👩‍👧‍👦')));
});
test('改用純本機時停止線上朗讀，遲到事件不得接著念下一句',async()=>{
  const read=speak('第一句。之後這句不應該說。');
  await Promise.resolve();
  const late=played[0].onend,was=stops;
  settings.set('ai.localOnly',true);
  late();await read;
  assert.equal(stops,was+1);
  assert.deepEqual(played.map(u=>u.text),['第一句。']);
  assert.equal(speaking.peek(),null);
  await assert.rejects(speak('純本機'),/離線聲音/);
  assert.equal(played.length,1);
});
test('朗讀各句只用該語言的本機音色，取消舊工作不會清除新狀態',async()=>{
  const tw={voiceURI:'device',lang:'zh_TW',localService:true};
  const en={voiceURI:'english',lang:'en-US',localService:true};
  voices.push(en,tw);
  settings.set('ai.localOnly',true);
  const first=speak('第一段。',{id:'same'});
  await Promise.resolve();
  const stale=played[0].onend;
  const second=speak('第二段。Hello!',{id:'same',voice:'english'});
  await Promise.resolve();stale();await first;
  assert.equal(played[1].voice,tw);
  assert.equal(speaking.peek().id,'same');
  played[1].onend();await Promise.resolve();
  assert.equal(played[2].voice,en);
  played[2].onend();await second;
  assert.equal(speaking.peek(),null);
});

test('沒有裝置語音服務的無介面瀏覽器不查詢語言包，純本機要求不可轉送',async()=>{
  let probes=0;
  window.navigator={userAgent:'Mozilla/5.0 HeadlessChrome/153.0.0.0'};
  window.SpeechRecognition=class extends Ears{
    static install(){}
    static available(){probes++;return 'available';}
  };
  await assert.rejects(listen({localOnly:true}),/離線聽寫/);
  assert.equal(probes,0);
  assert.equal(starts,0);
});
