// Review a proposed timeline against originals chosen for this window.
// Never probe personal projects on receipt or tell the peer what is present.
import {h,set} from '../shared/markup.mjs';
import {t} from './strings.mjs';
import {assets,clock,duration,normalize,check} from './reel-model.mjs';
import {monitor,play} from './reel-play.mjs';
import {inspect,live} from './reel-media.mjs';
import {kind,message,size} from './reel-views.mjs';

const pick=(op,text,k='')=>h`<button type="button" data-audition="${op}" data-value="${k}">${t(text)}</button>`;
const accept={photo:'image/jpeg,image/png,image/webp',video:'video/webm,video/mp4,video/quicktime',
  audio:'audio/wav,audio/x-wav,audio/mpeg,audio/mp4,audio/ogg,audio/webm'};

export function audition(el,doc,local,verify,leave){
  const cut=normalize(doc),row={doc:cut},total=duration(cut);
  const refs=[...assets(cut).values()],links=new Map(),ctrl=new AbortController();
  const {signal}=ctrl,hooks={signal},q=sel=>el.querySelector(sel);
  let still,work,at=0,projects=null,expected;
  function guard(){
    live(signal);verify();
  }
  function stop(){
    ctrl.abort();still?.abort();work?.abort();
    links.clear();projects=expected=null;
    el.replaceChildren();
  }
  const linked=asset=>links.get(asset.hash);
  const source={
    async confirm(current,active){
      guard();live(active);check(current===row,'CUT_SCOPE');
      const used=new Set();
      for(const ref of refs){
        const item=linked(ref);check(item,'CUT_MISSING');
        if(item.project)used.add(item.project);
      }
      for(const project of used)await local.confirm(project,active);
      guard();live(active);
    },
    async read(current,asset,active){
      guard();live(active);check(current===row,'CUT_SCOPE');
      const item=linked(asset);check(item,'CUT_MISSING');
      const file=item.project?await local.read(item.project,asset,active):item.file;
      guard();live(active);
      return file;
    }
  };
  function warn(error){
    if(signal.aborted)return;
    const line=q('[data-trouble]');
    if(!line)return;
    line.textContent=error?message(error):'';line.hidden=!error;
  }
  function scrub(n){
    at=Math.min(total-1,Math.max(0,n));
    q('input[type=range]').value=String(at);
    q('output').textContent=clock(at)+' / '+clock(total);
  }
  function poster(){
    if(!q('canvas')||signal.aborted)return;
    still??=monitor(q('canvas'),source,row,warn);
    scrub(at);still.show(at);
  }
  const fits=(ref,project)=>{
    const asset=assets(project.doc).get(ref.hash);
    return project.ready.includes(ref.hash)&&asset?.ticks===ref.ticks&&asset.bytes===ref.bytes&&asset.kind===ref.kind;
  };
  const missing=()=>refs.filter(x=>!linked(x));
  const available=project=>missing().filter(ref=>fits(ref,project));
  function paint(){
    guard();still?.abort();still=null;
    const need=missing();
    set(el,h`<div class="spread"><strong>${t('本機試播')}</strong>${pick('close','結束試播')}</div>
      <small>${t('原檔只用於這次試播，不會傳給對方或另存。切換畫面後請重新選取。')}</small>
      <p role="alert" class="accent" data-trouble hidden></p>
      <div class="spread" data-work hidden><span role="status"></span>${pick('stop','停止')}</div>
      <div data-controls class="reel-stack">
       ${need.length===0?h`<div class="monitor"><canvas width="640" height="360" aria-label="${t('影片預覽')}"></canvas></div>
         <div class="reel-transport">${pick('play','播放')}
          <input type="range" aria-label="${t('播放點')}" min="0" max="${total-1}" step="1" value="${at}">
          <output dir="ltr"></output>
         </div>`:h`<div class="spread"><strong>${t('待連結素材')} · ${need.length}</strong>
           ${pick('list','從個人專案比對')}</div>
           ${projects&&(!projects.length?h`<small>${t('找不到相同素材，請自行選檔。')}</small>`:
             projects.map((project,i)=>h`<div class="spread"><bdi>${project.doc.title} · v${project.rev}</bdi>
               ${pick('use',t('使用相同素材')+' × '+available(project).length,i)}</div>`))}
           ${need.map(ref=>h`<div class="spread">
             <details><summary>${t(kind[ref.kind])} · ${size(ref.bytes)} · <code>${ref.hash.slice(0,10)}…</code></summary>
               <code dir="ltr">${ref.hash}</code></details>
             ${pick('pick','重新連結',ref.hash)}</div>`)}
           <input type="file" hidden>`}
      </div>`);
    poster();
  }
  async function execute(fn,playing=false){
    if(work||signal.aborted)return;
    const current=work=new AbortController();
    const bar=q('[data-work]'),controls=q('[data-controls]');
    still?.abort();still=null;warn();
    bar.hidden=false;bar.querySelector('span').textContent=t('處理中…');
    controls.setAttribute('inert','');
    try{
      guard();
      await fn(current.signal);
      live(current.signal);guard();
      if(playing)at=0;
    }catch(e){
      if(!current.signal.aborted)warn(e);
    }finally{
      if(current===work){
        work=null;
        controls.removeAttribute('inert');bar.hidden=true;
        if(!signal.aborted&&playing)poster();
      }
    }
  }
  el.addEventListener('click',e=>{
    const button=e.target.closest('button[data-audition]');
    if(!button||!e.isTrusted)return;
    e.preventDefault();e.stopPropagation();
    const op=button.dataset.audition,k=button.dataset.value;
    if(op==='close')return leave();
    if(op==='stop'){work?.abort();return;}
    if(work)return;
    if(op==='list')void execute(async active=>{
      const all=await local.list(active);live(active);
      projects=all.filter(p=>available(p).length>0);paint();
    });
    if(op==='use')void execute(async active=>{
      const project=await local.confirm(projects[Number(k)],active);
      live(active);guard();
      for(const ref of available(project))links.set(ref.hash,{project});
      projects=null;paint();
    });
    if(op==='pick'){
      expected=missing().find(ref=>ref.hash===k);
      if(!expected)return;
      const input=q('input[type=file]');
      input.value='';input.accept=accept[expected.kind];input.click();
    }
    if(op==='play')void execute(active=>play(q('canvas'),source,row,at,false,active,(phase,n,count)=>{
      if(active.aborted)return;
      guard();
      if(phase==='run')scrub(n);
      q('[data-work] span').textContent=phase==='run'?t('播放中…')+' '+clock(at):
        t('處理音訊…')+' '+Math.round(n/count*100)+'%';
    }),true);
  },hooks);
  el.addEventListener('input',e=>{
    if(e.target.type!=='range'||work)return;
    scrub(Number(e.target.value));poster();
  },hooks);
  el.addEventListener('change',e=>{
    if(e.target.type!=='file'||!expected||work)return;
    const file=e.target.files?.[0],ref=expected;
    e.target.value='';expected=null;
    if(file)void execute(async active=>{
      const checked=await inspect(file,ref.kind,active,ref);
      live(active);guard();
      links.set(ref.hash,{file:checked.file});projects=null;paint();
    });
  },hooks);
  paint();
  return {stop};
}
