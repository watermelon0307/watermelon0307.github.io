// 靜止畫面由元件先畫一格。畫布離開視窗或切到其他分頁後，連喚醒瀏覽器的計時器也停掉。
// 每次回到畫面都重新起算，島民不會因為背景經過很久而跳到遠處。
export function playVisible(canvas, interval, step, env=window) {
  const doc=env.document;
  let seen=false,dead=false,frame=null,timer=null,last=0;
  const playing=()=>!dead&&seen&&!doc.hidden;
  function pause(){
    if(timer!==null)env.clearTimeout(timer);
    if(frame!==null)env.cancelAnimationFrame(frame);
    frame=timer=null;
  }
  function tick(time){
    frame=null;
    if(!playing())return;
    const elapsed=time-last;
    if(elapsed>=interval-.5){
      last=time;
      step(elapsed);
    }
    plan(interval-(time-last));
  }
  function request(){
    timer=null;
    if(playing()&&frame===null)frame=env.requestAnimationFrame(tick);
  }
  function plan(delay){
    if(!playing()||timer!==null||frame!==null)return;
    if(delay<=16)request();
    else timer=env.setTimeout(request,delay-12);
  }
  function visibility(){
    if(!playing()){pause();return;}
    if(timer===null&&frame===null){
      last=env.performance.now();
      plan(interval);
    }
  }
  const observer=new env.IntersectionObserver(entries=>{
    seen=entries[entries.length-1].isIntersecting;
    visibility();
  });
  observer.observe(canvas);
  doc.addEventListener('visibilitychange',visibility);
  return ()=>{
    dead=true;
    pause();observer.disconnect();
    doc.removeEventListener('visibilitychange',visibility);
  };
}
