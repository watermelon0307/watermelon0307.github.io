import {html,useState,useRef,useEffect} from '../../core/lib.mjs';
import {settings} from '../../core/settings.mjs';
import {Btn,IconBtn,toast} from '../../core/ui.mjs';
import {IsleScene} from './scene.mjs';
import {timeNow,sky,season} from './world.mjs';

export const model3D=()=>settings.get('isle.depth',false);
export function Depth(){
  const on=model3D();
  return html`<button type="button" class="hi-depth" aria-pressed=${on} aria-label="立體小島" onClick=${()=>settings.set('isle.depth',!on)}>${on?'像素':'3D'}</button>`;
}
export function Landscape(props){
  if(!model3D())return html`<${IsleScene} ...${props}/>`;
  return html`<${Miniature} ...${props}/>`;
}

function Miniature({model,api,height,say,label,onPlant,onFolk}){
  const mount=useRef(null),view=useRef(null),press=useRef(null);
  const [loaded,done]=useState(false);
  const {isle,size,theme,plants,items,folk}=model;
  press.current=({who,i})=>{
    if(i)return onPlant?.(i);
    if(who&&onFolk){
      const f=folk.find(f=>f.who===who);
      if(f)onFolk(f,{x:0,y:0});
    }
  };
  // 不需把習慣名稱或使用者命名的島民寫進模型，依 ID 連回原本的習慣。
  const key=JSON.stringify({isle,size,theme,time:timeNow(),weather:sky(),season:season(),
    items:items.map(({id,u,v,f,stage,plant,color})=>({id,u,v,f,stage,plant,color})),
    plants:plants.map(({i,stage,color,kind,u,v,done})=>({i,stage,color,kind,u,v,done})),
    folk:folk.map(({who,hat})=>({who,hat}))});
  useEffect(()=>{
    let live=true,scene;
    const canvas=mount.current;
    const release=()=>{
      if(api&&api.current===view.current)api.current=null;
      view.current=null;scene?.dispose();scene=null;
    };
    const unavailable=()=>{
      if(!live)return;
      release();settings.set('isle.depth',false);
      toast('目前無法顯示 3D，已回到像素小島。');
    };
    done(false);
    canvas.addEventListener('webglcontextlost',unavailable);
    import('./island3d.mjs').then(({island})=>{
      if(!live)return;
      scene=island(canvas,JSON.parse(key),hit=>press.current(hit));
      view.current=scene;
      if(api)api.current=scene;
      done(true);
    }).catch(unavailable);
    return ()=>{live=false;canvas.removeEventListener('webglcontextlost',unavailable);release();};
  },[key]);
  const keydown=e=>{
    const v=view.current;if(!v)return;
    const command={ArrowLeft:()=>v.rotate(-.35),ArrowRight:()=>v.rotate(.35),'+':()=>v.zoom(.16),'-':()=>v.zoom(-.16),Home:()=>v.reset()};
    if(Object.hasOwn(command,e.key)){e.preventDefault();command[e.key]();}
  };
  return html`<div class="hi-mini" data-mode=${loaded?'ready':'loading'} style=${{height:height+'px'}}>
    <canvas ref=${mount} aria-label=${label+'。左右鍵旋轉，加減鍵縮放，Home 回正。'} tabIndex="0" onKeyDown=${keydown}/>
    ${!loaded&&html`<span role="status">正在打開小島</span>`}
    ${say&&html`<b role="status">${say.text}</b>`}
    <div class="hi-dial">
      <${IconBtn} n="caret-left" size="s" label="向左轉" onClick=${()=>view.current?.rotate(-.35)}/>
      <${IconBtn} n="caret-right" size="s" label="向右轉" onClick=${()=>view.current?.rotate(.35)}/>
      <${Btn} kind="plain" size="s" onClick=${()=>view.current?.reset()}>回正</${Btn}>
      <${IconBtn} n="minus" size="s" label="縮小" onClick=${()=>view.current?.zoom(-.16)}/>
      <${IconBtn} n="plus" size="s" label="放大" onClick=${()=>view.current?.zoom(.16)}/>
    </div>
  </div>`;
}
