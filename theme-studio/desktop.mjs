import {targetFormat,pick} from './boards.mjs';
import {scene,topcoat} from './scene.mjs';
import {SETTING,fingerprint,read,snapshot} from './home-scenes.mjs';

// Installed once, only after an explicit Home publication. No editor or
// private project database is required to use a published composition.
export function desktop({layer,motion,onChange}) {
  const el=document.createElement('div'),cover=document.createElement('div');
  el.className='wos-artwork';
  el.setAttribute('aria-hidden','true');
  const picture=scene(el);
  el.append(cover);
  const html=document.documentElement;
  const reduce=matchMedia('(prefers-reduced-motion: reduce)');
  let item=null,disposed=false,request=0,raw=null,wall=null,current=null;
  function refresh() {
    if(disposed)return;
    const chosen=current&&pick(current.boards,targetFormat(innerWidth,innerHeight));
    const was=!!item;
    if(chosen!==item){
      item=chosen;
      if(chosen){
        picture.show(chosen);
        cover.style.background=topcoat(chosen.ink);
        el.dataset.format=chosen.format;
        html.dataset.wosScene=chosen.ink;
        const first=layer.querySelector('.wos-win');
        layer.insertBefore(el,first||null);
      } else {
        picture.freeze(0);
        el.remove();
        delete html.dataset.wosScene;
      }
    }
    if(was!==!!item)onChange(!!item);
    if(!item)return;
    if(reduce.matches||!motion()){
      if(picture.playing)picture.freeze();
    }else picture.play();
  }
  function clear(){
    current=null;
    refresh();
  }
  async function sync() {
    if(disposed)return;
    const token=++request;
    try {
      const data=snapshot();
      raw=data.scene;wall=data.wall;
      if(!raw){clear();return;}
      const next=read(raw);
      if(!next||next.base!==await fingerprint(wall)){
        if(token===request)clear();
        return;
      }
      if(token!==request||disposed)return;
      const end=snapshot();
      if(end.scene!==raw||end.wall!==wall)return sync();
      current=next;
      refresh();
    } catch {
      if(token===request)clear();
    }
  }
  function check(){
    if (disposed)return;
    try{
      const next=snapshot();
      if (raw!==next.scene||wall!==next.wall)return sync();
    } catch{ return clear(); }
    refresh();
  }
  const life=new AbortController(),opts={signal:life.signal};
  window.addEventListener('storage',event=>{
    if([null,SETTING,'warmth.wallpaper'].includes(event.key))check();
    else if(event.key==='warmth.lowpower')refresh();
  },opts);
  window.addEventListener('resize',refresh,opts);
  window.addEventListener('pageshow',check,opts);
  window.addEventListener('wos:shell-visible',check,opts);
  document.addEventListener('visibilitychange',refresh,opts);
  window.addEventListener('pagehide',()=>picture.freeze(),opts);
  reduce.addEventListener('change',refresh,opts);
  function dispose(){
    if(disposed)return;
    disposed=true;request++;
    life.abort();
    current=null;raw=wall=null;item=null;
    picture.dispose();el.remove();delete html.dataset.wosScene;
  }
  document.addEventListener('yw:owner-leaving',dispose,{once:true});
  return {sync:check,refresh,dispose};
}
