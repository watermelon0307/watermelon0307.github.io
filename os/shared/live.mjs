// Realtime messages are wake-ups, never game or program state. Keep one
// refresh deadline for a visible projection, including when a socket silently
// misses an update. Cancelling must clear the handle as well as its deadline.
export class WakeQueue {
  constructor(wake,active=()=>true) {
    this.wake=wake;
    this.active=active;
    this.handle=0;
    this.due=0;
  }
  clear(){
    clearTimeout(this.handle);
    this.handle=0;
    this.due=0;
  }
  plan(delay,earliest=true){
    if(!this.active())return;
    const due=performance.now()+delay;
    if(earliest && this.handle && this.due<=due)return;
    this.clear();
    this.due=due;
    this.handle=setTimeout(()=>{
      this.handle=0;
      this.due=0;
      if(this.active())this.wake();
    },delay);
  }
}

// Use a monotonic anchor for display only. The server owns deadlines.
export function serverAnchor(ms,start,end=performance.now()){
  if(!Number.isFinite(ms)||!Number.isFinite(start)||!Number.isFinite(end))return null;
  return {at:ms+Math.max(0,end-start)/2,started:end};
}
export const serverTime=anchor=>anchor?anchor.at+performance.now()-anchor.started:Date.now();
