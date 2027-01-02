import test from 'node:test';
import assert from 'node:assert/strict';
import '../yw-stage.js';
import {html,capture} from '../os/stage/publish.mjs';
import {sample} from '../os/stage/sample.mjs';

test('offline package projects all branches, preserving public artwork only',()=>{
  const work=sample();
  work.cast=[{cid:'spy-cast'}];
  work.script.roles[0].part='spy-note';
  work.visual[0].art={id:'spy-image',mt:1,hash:'4'.repeat(64)};
  const doc=html(work);
  for(const secret of ['spy-cast','spy-note','spy-image','http://','https://','<iframe','<img','fetch('])assert.ok(!doc.includes(secret));
  const book=JSON.parse(doc.match(/<textarea hidden id="story">([^<]*)<\/textarea>/)[1].replaceAll('&quot;','"'));
  assert.equal(book.body.length,5);
  assert.deepEqual(book.body[0].edges.map(x=>x[1]),[1,2]);
  assert.equal(book.body.filter(x=>!x.edges.length).length,3);
  assert.ok(doc.includes('art-place-station'));
  assert.ok(doc.includes('art-bell-think'));
  assert.ok(doc.includes('art-station-happy'));
});
test('public text cannot end a textarea, title or script',()=>{
  const event='</textarea></title></script><script>throw 3</script><img src=x onerror=alert()>';
  const work=sample();
  work.title=event;
  work.script.scenes[0].lines[0].text=event;
  work.script.scenes[0].choices[0].caption='</textarea><img>';
  const doc=html(work);
  assert.ok(!doc.includes('<img'));
  assert.equal(doc.match(/<script>/g).length,1);
  assert.equal(doc.match(/<\/script>/g).length,1);
  assert.equal(doc.match(/<\/textarea>/g).length,1);
  assert.ok(doc.includes('&lt;/textarea&gt;'));
});
test('invalid routes fail closed before export',()=>{
  const work=sample();
  work.script.scenes[1].choices[0].to='zero';
  assert.throws(()=>html(work),/loop/);
  assert.throws(()=>html({...sample(),detached:true}),/book_changed/);
});
test('export is limited to a nonempty transcript and current profile',async()=>{
  await assert.rejects(capture('x',[],'png'),/bad_scene/);
  await assert.rejects(capture('x',[{who:'a',text:'b'}],'txt',()=>false),/bad_scene/);
});

import vm from 'node:vm';
import {film,videoFormat} from '../os/stage/film.mjs';

test('offline player can choose both routes, step back, and restart without a server',()=>{
  const doc=html(sample());
  const node=()=>({
    children:[],dataset:{},append(value){this.children.push(value);},
    replaceChildren(){this.children=[];},content:{cloneNode(){return {};}}
  });
  const map=new Map();
  const querySelector=id=>{
    if(!map.has(id))map.set(id,node());
    return map.get(id);
  };
  querySelector('#story').value=doc.match(/<textarea hidden id="story">([^<]*)<\/textarea>/)[1].replaceAll('&quot;','"');
  vm.runInNewContext(doc.match(/<script>([\s\S]*?)<\/script>/)[1],{
    document:{querySelector,createElement:node},scrollY:0
  });
  const next=i=>querySelector('nav').children[i].onclick();
  const info=()=>querySelector('#info').textContent;
  assert.equal(querySelector('#back').disabled,true);
  next(0);next(0);
  assert.equal(querySelector('nav').children.length,2);
  next(1);assert.match(info(),/手繪/);
  querySelector('#back').onclick();
  next(0);assert.match(info(),/口袋/);
  next(0);next(1);next(0);
  assert.match(info(),/結局/);
  next(0);
  assert.equal(querySelector('#back').disabled,true);
  assert.match(info(),/雨天/);
});

test('film refuses unsupported or cancelled recordings',async()=>{
  assert.equal(videoFormat(),'');
  await assert.rejects(film('x',[],AbortSignal.abort()),{name:'AbortError'});
  await assert.rejects(film('x',[]),/no_video/);
});

test('video cancellation releases capture tracks and does not download partial output',async t=>{
  const controller=new AbortController(),document=new EventTarget();
  let released=0,started=0,stopped=0;
  const brush={measureText:()=>({width:10}),createLinearGradient:()=>({addColorStop(){}}),
    drawImage(){},fillRect(){},fillText(){}};
  class Canvas{
    getContext(){return brush;}
    captureStream(){return {getTracks(){return [{stop(){released++;}}];}};}
  }
  class Image{set src(s){assert.match(s,/^data:image\/svg/);this.onload();}}
  class Recorder{
    static isTypeSupported(type){return type==='video/mp4';}
    start(){started++;this.state='recording';}
    stop(){stopped++;this.onstop();}
  }
  document.createElement=tag=>{assert.equal(tag,'canvas');return new Canvas();};
  Object.assign(globalThis,{document,Image,HTMLCanvasElement:Canvas,MediaRecorder:Recorder});
  t.after(()=>{for(const k of ['document','Image','HTMLCanvasElement','MediaRecorder'])delete globalThis[k];});
  assert.equal(videoFormat(),'video/mp4');
  const output=film('test',[{text:'story',who:'guest'}],controller.signal,()=>controller.abort());
  await assert.rejects(output,{name:'AbortError'});
  assert.equal(started,1);assert.equal(stopped,1);assert.equal(released,1);
});
