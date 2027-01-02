// Public stage only. No casting assignments, role notes, device media, private
// scene IDs, progress, user profiles, remote URLs or ambient audio are embedded.
import {h} from '../shared/markup.mjs';
import {t,lang} from './strings.mjs';
import {backdrop} from './backdrop.mjs';
import {draw} from './figures.mjs';
import {skin,weather} from './cues.mjs';

function download(title,ext,blob){
  const a=document.createElement('a');
  a.download=(String(title||'').replace(/[\\/:*?"<>|\x00-\x1f\u202a-\u202e\u2066-\u2069]/g,'-').trim().slice(0,72)||'Story')+'.'+ext;
  a.href=URL.createObjectURL(blob);
  document.body.append(a);
  try{a.click();}finally{a.remove();setTimeout(()=>URL.revokeObjectURL(a.href),60000);}
}

export function exportScript(title,script){
  const checked=globalThis.YWStage.script(script,true);
  download(title,'stage.json',new Blob([JSON.stringify(checked)],{type:'application/json'}));
}

export function publish(row){
  download(row.title,'html',new Blob([html(row)],{type:'text/html;charset=utf-8'}));
}

export function html({script,visual=[],title,detached}){
  if(detached)throw Error('book_changed');
  const D=globalThis.YWStage;
  // production validates branches, remaps IDs and strips non-public fields.
  const {roles,scenes,cues}=D.production(script,visual);
  const labels={previous:t('上一句'),next:t('下一句'),scene:t('接下一幕'),
    again:t('重新演出'),end:t('結局'),narrator:t('旁白')};
  const library=new Map();
  const body=scenes.map((scene,index)=>{
    const look=cues[scene.id];
    const place='place-'+scene.set;
    if(!library.has(place))library.set(place,backdrop(scene.set,place));
    const air='air-'+look.air;
    if(!library.has(air))library.set(air,weather(look));
    const lines=scene.lines.map(({role,feeling,text})=>{
      const who=roles.find(r=>r.id===role)?.name||labels.narrator;
      const model=look.figures[role];
      const actor=model&&model!=='none'?model+'-'+feeling:'';
      if(actor&&!library.has(actor))library.set(actor,draw(model,feeling,''));
      return {who,text,actor};
    });
    const edges=scene.choices.map(c=>[c.caption,scenes.findIndex(s=>s.id===c.to)]);
    if(scene.exit==='next'&&index+1<scenes.length)edges.push([labels.scene,index+1]);
    return {place,air,skin:skin(look),title:scene.title,lines,edges};
  });
  // Only constant code is executable. All strings, including the JSON in
  // textarea, go through h() escaping and are read back as text.
  const doc=h`<!doctype html>
<html lang="${lang()}"><head><meta charset="utf-8">
<meta http-equiv="Content-Security-Policy" content="default-src 'none';script-src 'unsafe-inline';style-src 'unsafe-inline';base-uri 'none';form-action 'none'">
<meta name="viewport" content="width=device-width, initial-scale=1, viewport-fit=cover">
<title>${title||t('未命名')}</title>
<style>
*{box-sizing:border-box}body{margin:0;color:#f9f5ef;background:#101124;font:16px/1.6 system-ui,sans-serif;overflow-wrap:anywhere}
main{min-height:100vh;min-height:100dvh;max-width:1040px;margin:auto;display:flex;flex-direction:column}
header,nav,footer{display:flex;align-items:center;gap:10px}header{padding:18px clamp(16px,4vw,38px);justify-content:space-between}
header b{font:600 20px/1.25 Georgia,serif}small{font-size:13px;letter-spacing:.05em;color:#e5cb9b}
section{flex:1;display:flex;flex-direction:column;overflow:hidden;border-radius:22px 22px 0 0}
figure{flex:1;min-height:200px;min-height:clamp(190px,42dvh,500px);position:relative;overflow:hidden;margin:0}
#place,#air,.scenery,.weather,#actor{position:absolute;inset:0;width:100%;height:100%}
#actor{display:grid;place-items:end center;top:9%;height:91%}.actor-art{position:absolute;bottom:0;height:100%;max-width:90%;filter:drop-shadow(0 5px 10px #160e3440)}
.shot-left .actor-art{left:9%}.shot-right .actor-art{right:9%}.shot-close .actor-art{height:137%;bottom:-37%}.shot-wide .actor-art{height:72%}
.light-warm #place{filter:sepia(.35) saturate(1.35)}.light-cyan #place{filter:hue-rotate(-18deg)}.light-mono #place{filter:grayscale(1)}.light-dusk #place{filter:brightness(.7) hue-rotate(12deg)}
.weather i{position:absolute;width:4px;height:4px;background:white;opacity:.6;border-radius:50%;animation:float 3s ease-in-out infinite alternate}
.air-glow i{background:#ffd981;box-shadow:0 0 12px 5px #fff39680}.air-rain i{width:1px;height:22px;animation:fall 1s linear infinite}.air-snow i,.air-leaves i{animation:fall 8s linear infinite}.air-leaves i{width:10px;height:7px;border-radius:12px 0;background:#ffb975}
@keyframes float{to{transform:translate(-10px,30px);opacity:.1}}@keyframes fall{from{transform:translate(12px,-75vh)}to{transform:translate(-54px,75vh)}}
article,footer{padding:20px clamp(16px,4vw,38px)}article{min-height:154px;background:linear-gradient(135deg,#383452,#23213d);color:#fff8ef}
.skin-ink article{background:#161a2f}.skin-paper article{background:#f7ecd8;color:#2e2130}
#text{white-space:pre-wrap;font:clamp(18px,2.5vw,22px)/1.8 Georgia,serif;margin:8px 0 0}
footer{justify-content:space-between;align-items:flex-start;padding-bottom:max(20px,env(safe-area-inset-bottom))}
nav{justify-content:flex-end;flex-wrap:wrap}button{min-height:44px;background:#f4d599;color:#201a26;cursor:pointer;border:0;border-radius:15px;padding:10px 16px;font:inherit;max-width:100%;overflow-wrap:anywhere}
#back,#restart{background:#ffffff12;color:inherit;flex-shrink:0}button:disabled{opacity:.35;cursor:auto}button:focus-visible{outline:3px solid #64d2ee;outline-offset:4px}
@media(max-width:560px){section{border-radius:0}footer{flex-wrap:wrap}nav{width:100%;flex-direction:column}nav button{width:100%}#back{order:1}header{flex-wrap:wrap}}
@media(prefers-reduced-motion:reduce){.weather i{animation:none}}
</style></head>
<body>
<main>
  <header><b>${title||t('未命名')}</b><button id="restart">${labels.again}</button></header>
  <section>
    <figure aria-hidden="true"><div id="place"></div><div id="actor"></div><div id="air"></div></figure>
    <article aria-live="polite" aria-atomic="true"><strong id="who"></strong><div id="text"></div></article>
  </section>
  <footer><button id="back">${labels.previous}</button><small id="info"></small><nav></nav></footer>
</main>
${Array.from(library,([key,art])=>h`<template id="art-${key}">${art}</template>`)}
<textarea hidden id="story">${JSON.stringify({body,labels})}</textarea>
`;
  return doc.html+`<script>
'use strict';
const $=q=>document.querySelector(q);
const {body,labels}=JSON.parse($('#story').value);
const path=[[0,0]];
function show(target,key){
  const node=$(target);
  if(node.dataset.key===key)return;
  node.dataset.key=key;
  node.replaceChildren();
  if(key)node.append($('#art-'+key).content.cloneNode(true));
}
function paint(){
  const [i,j]=path[path.length-1],scene=body[i],line=scene.lines[j];
  $('section').className=scene.skin;
  show('#place',scene.place);
  show('#actor',line.actor);
  show('#air',scene.air);
  $('#who').textContent=line.who;
  $('#text').textContent=line.text;
  $('#back').disabled=path.length===1;
  const end=j===scene.lines.length-1&&!scene.edges.length;
  $('#info').textContent=scene.title+' · '+(j+1)+' / '+scene.lines.length+(end?' · '+labels.end:'');
  const nav=$('nav');
  nav.replaceChildren();
  function button(caption,action){
    const b=document.createElement('button');
    b.textContent=caption;
    b.onclick=()=>{action();paint();};
    nav.append(b);
  }
  if(j+1<scene.lines.length)button(labels.next,()=>path.push([i,j+1]));
  else if(end)button(labels.again,()=>path.length=1);
  else for(const [caption,k] of scene.edges)button(caption,()=>path.push([k,0]));
  if(scrollY>0)$('article').scrollIntoView({block:'nearest'});
}
$('#back').onclick=()=>{if(path.length>1)path.pop();paint();};
$('#restart').onclick=()=>{path.length=1;paint();};
paint();
</script></body></html>`;
}

// Paginate measured text below common mobile canvas limits. Long exports
// arrive as one archive, so browsers never have to accept automatic downloads.
async function pages(title,lines){
  const canvas=document.createElement('canvas');
  const width=960,margin=58,limit=7680;
  const ctx=canvas.getContext('2d');
  if(!ctx)throw Error('no_canvas');
  const blocks=[];
  const segmenter=globalThis.Intl?.Segmenter?new Intl.Segmenter(lang(),{granularity:'grapheme'}):null;
  function add(value,font,height,gap,colour){
    ctx.font=font;
    function row(text){
      blocks.push({text,font,height,gap,colour});
      gap=0;
    }
    for(const para of value.split(/\r\n?|\n/)){
      let text='',w=0;
      for(const part of segmenter?segmenter.segment(para):para){
        const glyph=part.segment??part;
        const advance=ctx.measureText(glyph).width;
        if(text&&w+advance>width-margin*2){row(text);text='';w=0;}
        text+=glyph;
        w+=advance;
      }
      row(text);
    }
  }
  add(title,'bold 44px serif',68,12,'#2a223b');
  for(const {who,text} of lines){
    if(who)add(who,'bold 26px sans-serif',42,28,'#845838');
    add(text,'32px sans-serif',52,who?4:22,'#262039');
  }
  const images=[];
  for(let i=0;i<blocks.length;){
    let y=115;
    const start=i;
    while(i<blocks.length){
      const b=blocks[i];
      if(y+b.gap+b.height>limit-75)break;
      b.y=y+b.gap;
      y=b.y+b.height;
      ++i;
    }
    canvas.width=width;
    canvas.height=y+75;
    ctx.fillStyle='#fbf5e9';
    ctx.fillRect(0,0,width,canvas.height);
    ctx.fillStyle='#272241';
    ctx.fillRect(0,0,width,82);
    ctx.fillStyle='#f7dbab';
    ctx.font='bold 23px sans-serif';
    ctx.fillText('W A R M T H     /     S T A G E',margin,50);
    ctx.fillText(String(images.length+1).padStart(2,'0'),824,50);
    ctx.textBaseline='top';
    for(let k=start;k<i;k++){
      const b=blocks[k];
      ctx.fillStyle=b.colour;
      ctx.font=b.font;
      ctx.fillText(b.text,margin,b.y,width-margin*2);
    }
    const png=await new Promise(resolve=>canvas.toBlob(resolve,'image/png'));
    if(!png)throw Error('no_canvas');
    images.push(png);
  }
  canvas.width=canvas.height=0;
  if(images.length===1)return {blob:images[0],ext:'png'};
  if(!globalThis.fflate?.zipSync)await import('../../vendor/fflate/fflate.umd.js');
  const files={};
  for(const [i,png] of images.entries()){
    files['story-'+String(i+1).padStart(3,'0')+'.png']=new Uint8Array(await png.arrayBuffer());
  }
  const zip=globalThis.fflate.zipSync(files,{level:0});
  return {blob:new Blob([zip],{type:'application/zip'}),ext:'zip'};
}

export async function capture(title,lines,format,current=()=>true){
  if(!current()||!['txt','png'].includes(format)||!Array.isArray(lines)||!lines.length)throw Error('bad_scene');
  const items=lines.map(({who,text})=>({who:String(who??''),text:String(text??'')}));
  const heading=String(title||t('未命名'));
  if(format==='txt'){
    const file=[heading,...items.map(({who,text})=>who?who+'\n'+text:text)].join('\n\n');
    download(heading,'txt',new Blob(['\ufeff',file],{type:'text/plain;charset=utf-8'}));
  }else{
    const {blob,ext}=await pages(heading,items);
    if(current())download(heading,ext,blob);
  }
}
