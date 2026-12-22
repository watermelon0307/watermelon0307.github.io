// WARMTH OS owns its own graph. No reference to the launching frame,
// private state or untrusted links is retained after the handoff.
import {dialPoint} from './dial-point.mjs';
import {dialBands} from './dial-plan.mjs';
import {mountDial} from './dial.mjs';
import {readAudio} from './offline-story.mjs';

let style;
function theme(){
  if(style)return style;
  style=new Promise((resolve,reject)=>{
    const link=document.createElement('link');
    link.rel='stylesheet';
    link.href=new URL('./dial.css',import.meta.url).href;
    const finish=ok=>{
      clearTimeout(timeout);
      link.onload=link.onerror=null;
      if(ok){resolve();return;}
      style=null;link.remove();
      reject(Error('請檢查網路或更新離線內容，再開啟隨行收聽。'));
    };
    const timeout=setTimeout(()=>finish(false),9000);
    link.onload=()=>finish(true);
    link.onerror=()=>finish(false);
    document.head.append(link);
  });
  return style;
}
export async function loadDial(){
  if(typeof HTMLDialogElement==='undefined'||typeof HTMLDialogElement.prototype.showModal!=='function')
    throw Error('此瀏覽器無法使用隨行收聽，可以在電台直接播放。');
  await theme();
  return {createRadio};
}
function createRadio(input,{valid,finish,change}){
  const point=dialPoint(input);
  const sheet=document.createElement('dialog');
  sheet.id='wos-fm';sheet.className='fd-window';
  sheet.setAttribute('aria-label','時刻電台 · 隨行收聽');
  sheet.innerHTML=`<header><b>隨行收聽</b>
      <button type="button" data-hide>收合</button><button type="button" data-stop>結束收聽</button>
    </header>
    <p>按下收聽後可收合並切換餘溫應用。切到其他分頁會暫停。已開始的分鐘倒數仍會繼續。</p>
    <div data-dial-window></div>`;
  const root=sheet.querySelector('[data-dial-window]');
  let dial,done=false;
  const current=()=>!done&&valid();
  function report({band,at,item,status,active}){
    if(!current()||status==='finished'){
      if(!done)finish(status==='finished'?'定時已到，已結束收聽':'');
      return;
    }
    const title=dialBands[band];
    change({
      song:{songId:'fm:dial:'+band+':'+(item.story?.id||item.track),
        name:item.title,artist:title,album:title,cover:''},
      at:(at-item.start)/1000,duration:(item.end-item.start)/1000,
      radio:'dial',playing:active&&status==='playing',open:sheet.open,ready:true
    });
  }
  function show(){
    if(!current())return;
    if(!sheet.open)sheet.showModal();
    sheet.querySelector('[data-dial-toggle]')?.focus({preventScroll:true});
    dial?.refresh();
  }
  function hide(){
    if(!current())return;
    sheet.close();
    dial?.refresh();
  }
  function stop(){
    if(done)return;
    done=true;
    dial?.destroy();
    if(sheet.open)sheet.close();
    sheet.remove();
  }
  sheet.addEventListener('cancel',e=>{e.preventDefault();hide();});
  sheet.querySelector('[data-hide]').addEventListener('click',hide);
  sheet.querySelector('[data-stop]').addEventListener('click',()=>finish());
  return {
    start(){
      document.body.append(sheet);
      show();
      dial=mountDial(root,{point,report,current,read:readAudio});
      if(done)dial.destroy();else show();
    },
    stop,open:show,hide,toggle(){if(current())dial?.toggle();}
  };
}
