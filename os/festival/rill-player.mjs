import {lines,skies,scores,moves,seconds} from './rill.mjs';
import {instrument} from './rill-score.mjs';
import {paint} from './shoal.mjs';
import {t} from './strings.mjs';

// One visible interlude. A live shot uses server time, a replay uses
// performance.now(). Never integrate elapsed time from frame counts.
export function player({active,warning}){
  const audio=instrument(),reduced=matchMedia('(prefers-reduced-motion: reduce)');
  let motion=!reduced.matches,panel,clip,kind='',start,started,order=0,frame=0,timer=0,observer;
  let context,display=false,painted=false,drawn=-Infinity,last=-Infinity,mode='';
  const q=s=>panel?.querySelector(s);
  const shown=()=>panel?.isConnected&&display&&active();
  const elapsed=()=>start?start():seconds;
  function labels(position){
    const next=position<0?'即將播出':position>=seconds?'播畢':kind;
    if(!panel||mode===next)return;
    mode=next;
    panel.dataset.mode=next===kind?'playing':position<0?'ready':'done';
    q('[data-state]').textContent=t(next);
    q('[data-act="rill-audio"]').setAttribute('aria-pressed',String(audio.on));
    q('[data-act="rill-motion"]').setAttribute('aria-pressed',String(motion));
  }
  function suspend(){
    clearTimeout(timer);cancelAnimationFrame(frame);timer=frame=0;
    audio.stop();
  }
  function loop(now=performance.now()){
    if(!shown()){suspend();return;}
    const p=elapsed();
    labels(p);
    if(!painted||motion&&(p>=seconds||now-drawn>=31)){
      drawn=now;painted=true;
      paint(context,clip,motion?p:1.61);
      q('progress').value=motion?Math.max(0,Math.min(seconds,p)):p>=seconds?seconds:0;
    }
    if(now-last>=650){last=now;audio.sync(clip.score,elapsed);}
    if(p>=seconds){suspend();return;}
    if(motion&&p>=0)frame=requestAnimationFrame(loop);
    else timer=setTimeout(()=>loop(),Math.max(10,Math.ceil(1000*(p<0?-p:seconds-p))));
  }
  function wake(){
    suspend();last=-Infinity;mode='';painted=false;
    if(!panel)return;
    const pos=elapsed();
    labels(pos);
    q('progress').hidden=!motion;
    if(!shown()){
      // A viewer may be below the stage choosing a request. Keep the
      // status current with a single deadline, no hidden audio or frames.
      if(panel.isConnected&&active()&&pos<seconds)
        timer=setTimeout(wake,Math.max(20,Math.ceil(1000*(pos<0?-pos:seconds-pos))));
      return;
    }
    loop();
  }
  function preference(){motion=!reduced.matches;wake();}
  function unmount(){
    suspend();observer?.disconnect();observer=null;
    reduced.removeEventListener?.('change',preference);
    panel=clip=context=start=null;order++;
  }
  function close(){
    unmount();audio.close();motion=!reduced.matches;
  }
  function play(el,plan,type,clock=null){
    unmount();
    if(!el)return;
    panel=el;clip=plan;kind=type;
    context=q('canvas').getContext('2d',{alpha:false});
    q('[data-slogan]').textContent=t(lines[plan.line]);
    q('[data-credit]').textContent=[plan.ai?t('主持人標記 AI 協作'):'',t(skies[plan.sky]),t(moves[plan.move]),t(scores[plan.score])].filter(Boolean).join(' · ');
    q('progress').hidden=!motion;
    if(!context){close();warning(t('無法顯示動作，請改讀字幕。'));return;}
    reduced.addEventListener?.('change',preference);
    started=performance.now();
    start=clock||(()=> (performance.now()-started)/1000);
    display=!globalThis.IntersectionObserver;
    if(globalThis.IntersectionObserver){
      observer=new IntersectionObserver(entries=>{
        const last=entries.at(-1);
        if(panel!==el||display===last.isIntersecting)return;
        display=last.isIntersecting;
        wake();
      });
      observer.observe(el);
    }
    wake();
  }
  async function control(action){
    if(!panel)return;
    if(action==='rill-motion'){
      motion=!motion;q('progress').hidden=!motion;
    }else if(action==='rill-audio'){
      if(audio.on)audio.close();
      else{
        const n=order;
        try{
          if(!await audio.enable()||order!==n)return;
        }catch{
          audio.close();
          if(order===n)warning(t('這台裝置無法播放音樂。'));
        }
      }
    }else return;
    wake();
  }
  return {play,control,close,suspend,wake,unmount,get element(){return panel;},get current(){return clip;}};
}
