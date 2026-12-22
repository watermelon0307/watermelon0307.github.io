// One foreground session, one wake queue and one server-confirmed cursor.
// A pulse carries no script. It can only request a fresh authorised read.
import {validAir,validRequests} from './rill.mjs';
import {uuid} from '../shared/uuid.mjs';
import {WakeQueue,serverTime,serverAnchor} from '../shared/live.mjs';

export const fault=code=>Object.assign(new Error(code),{code});
const key=x=>typeof x==='string'&&/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/.test(x);
const card=x=>typeof x?.title==='string'&&typeof x.summary==='string'&&/^\d+$/.test(x.id)&&/^[a-f0-9]{64}$/.test(x.sha);
const listed=x=>key(x?.id)&&card(x.work)&&Number.isInteger(x.rev)&&['planned','live','ended','cancelled'].includes(x.phase);
const validCounts=x=>(x?.requests==null||validRequests(x.requests))&&Array.isArray(x?.marks)&&x.marks.length===4&&Array.isArray(x?.votes)&&x.votes.length===6&&
  [...x.marks,...x.votes].every(n=>Number.isSafeInteger(n)&&n>=0);
const acknowledged=(method,args,x)=>{
  if(method==='review')return args.p_op==='withdraw'?x.withdrawn===true:x.ok===true;
  if(typeof x.duplicate!=='boolean')return false;
  if(method==='publish')return /^\d+$/.test(x.id);
  return key(x.id)&&Number.isSafeInteger(x.revision)&&x.revision>0&&(method==='schedule'||args.p_show===x.id);
};
const ambiguous=e=>!e.code||['HTTP','NET'].includes(e.code);
const denied=e=>['LINK_FESTIVAL_ACCESS','LINK_AUTH','AUTH','LINK_NO_PROFILE'].includes(e.code);

export function combine(old,next,id,after){
  if(!listed(next)||next.id!==id||next.after!==after||!Array.isArray(next.frames)||
    next.rev<(old?.rev||0)||!Number.isInteger(next.pos)||next.pos<0||next.pos>240||
    (after&&(!old||old.id!==id||old.work.sha!==next.work.sha||after>old.frames.length))||
    next.phase==='cancelled'||(next.phase==='planned')!==(next.pos===0)||
    (next.phase==='live'&&!validCounts(next.totals))||
    next.frames.length!==next.pos-after||!Number.isFinite(Date.parse(next.now)))throw fault('NET');
  for(const [i,x] of next.frames.entries()){
    if(x?.pos!==after+i+1||!validAir(x)||(x.counts!=null&&!validCounts(x.counts))||typeof x.text!=='string'||typeof x.speaker!=='string'||
      !['twilight','library','coast','sky','station','plain'].includes(x.set)||
      !Number.isInteger(x.slot)||x.slot<0||x.slot>8||!Array.isArray(x.choices)||x.choices.length>6||
      !['line','choose','end','next'].includes(x.exit)||!x.choices.every(c=>typeof c==='string'))throw fault('NET');
  }
  return {...next,frames:after?[...old.frames.slice(0,after),...next.frames]:next.frames};
}

export class Festival {
  constructor(link,current,changed){
    this.L=link;this.user=link?.session()?.id||'';
    this.current=current;this.changed=changed;
    this.alive=true;this.enabled=false;this.epoch=0;
    this.tab=uuid();this.me=this.pending=this.target=null;
    this.queue=new WakeQueue(()=>this.refresh().catch(()=>{}),()=>this.active()&&this.me&&this.target);
    this.clear();
  }
  active(){
    return this.alive&&this.enabled&&this.current()&&this.user===(this.L.session()?.id||'');
  }
  guard(n=this.epoch){
    if(!this.current()||this.user!==(this.L.session()?.id||'')){
      this.close();throw fault('AUTH');
    }
    if(!this.alive||!this.enabled||n!==this.epoch)throw fault('RETIRED');
  }
  clear(){
    this.epoch++;this.info=this.error=this.reading=null;
    this.again=false;this.delay=0;this.queue.clear();
  }
  leave(){
    const id=this.target?.id;
    if(id&&this.me&&this.active()){
      this.L.rpc('festival_state',{p_show:id,p_tab:this.tab,p_after:0,p_leave:true}).catch(()=>{});
    }
    this.tab=uuid();
  }
  pause(){
    if(!this.enabled)return;
    this.leave();this.enabled=false;
    this.off?.();this.off=null;this.clear();
  }
  close(){
    if(!this.alive)return;
    this.pause();this.alive=false;
    this.target=this.me=this.pending=null;this.changed('closed');
  }
  resume(){
    if(!this.alive||this.enabled)return;
    this.enabled=true;this.guard();
    this.watch();
    if(this.target&&this.me)this.wake(0);
  }
  time(){return serverTime(this.clock);}
  watch(){
    if(!this.me||this.off||!this.active())return;
    this.off=this.L.listen(topic=>{
      if(!this.enabled)return;
      if(topic==='fallback')this.poll=true;
      if(topic==='sync')this.poll=false;
      if(['festival','list','block','blocked','privacy','sync','fallback'].includes(topic))this.wake(100);
    });
  }
  wake(ms){
    if(this.reading||this.writing){this.again=true;return;}
    this.queue.plan(ms);
  }
  async connect(){
    this.guard();
    if(this.me)return;
    if(!this.user)throw fault('LOGIN');
    const n=this.epoch,ready=await this.L.ready(true);
    this.guard(n);
    if(ready?.state!=='ok'||!key(ready.me?.id))throw fault(({signedOut:'LOGIN',notDeployed:'MISSING'})[ready?.state]||'NET');
    if(this.L.protectedMode?.()){await this.L.protect();this.guard(n);}
    this.me=ready.me.id;this.watch();
  }
  async call(name,args){
    const n=this.epoch;
    this.guard(n);
    if(!this.me)throw fault('LOGIN');
    try{
      const r=await this.L.rpc('festival_'+name,args);
      this.guard(n);
      if(!r||typeof r!=='object')throw fault('NET');
      return r;
    }catch(e){
      this.guard(n);
      if(e.code==='AUTH'||e.code==='LINK_AUTH')this.close();
      throw e;
    }
  }
  async open(target){
    this.guard();
    if(this.writing||this.pending)throw fault('PENDING');
    this.leave();this.clear();
    this.target=target;
    this.changed('loading');
    if(target)await this.refresh();
  }
  async pull(){
    const then=performance.now(),t=this.target;
    if(t.id){
      const old=this.info,after=Math.max(0,(old?.pos||0)-1);
      const result=await this.call('state',{p_show:t.id,p_tab:this.tab,p_after:after,p_leave:false});
      this.info=combine(old,result,t.id,after);
      this.clock=serverAnchor(Date.parse(result.now),then);
    }else{
      const cursor=t.stack?.at(-1)||null;
      const result=t.catalog?await this.call('catalog',{p_mine:t.filter==='mine',p_before:cursor,p_q:t.query||''}):
        await this.call('program',{p_section:t.filter,p_before:cursor,p_work:t.work?.id||null});
      if(!Array.isArray(result.items)||result.items.length>20||!result.items.every(t.catalog?card:listed))throw fault('NET');
      if(!t.catalog)this.clock=serverAnchor(Date.parse(result.now),then);
      this.info=result;
    }
  }
  async refresh(){
    if(!this.target||!this.me||!this.active())return;
    if(this.writing){this.again=true;return;}
    if(this.reading){this.again=true;return this.reading;}
    this.queue.clear();
    const n=this.epoch;
    this.reading=this.pull().then(()=>{
      this.guard(n);
      this.error=null;this.delay=0;
      this.changed('data');
    }).catch(e=>{
      if(!this.active()||n!==this.epoch)return;
      this.error=e;this.info=null;
      this.delay=Math.min(30000,Math.max(2200,this.delay*2));
      if(denied(e))this.pending=null;
      this.changed('error');
      throw e;
    }).finally(()=>{
      if(n!==this.epoch||!this.active())return;
      this.reading=null;
      if(this.error&&(denied(this.error)||this.error.code==='MISSING'))return;
      const live=this.info?.phase==='live';
      const gap=this.delay||(this.again?160:live?(this.poll||!this.info.enrolled?3000:7000):this.target.id?15500:27000);
      this.again=false;this.wake(gap);
    });
    return this.reading;
  }
  // The server verifies a random request key and its complete parameters.
  // Never auto-resend a schedule, a submission, a report or a cue.
  async write(method,args,check){
    this.guard();
    if(this.writing||this.pending)throw fault('PENDING');
    if(method!=='review')args={...args,p_nonce:uuid()};
    // The retry must be byte-for-byte equivalent even if a draft object
    // is edited or an input handler mutates an array after confirmation.
    this.pending={method,args:JSON.parse(JSON.stringify(args)),check};
    return this.retry();
  }
  async retry(){
    const x=this.pending,n=this.epoch;
    this.guard(n);
    if(this.writing||!x)throw fault('PENDING');
    this.writing=true;
    try{
      if(this.reading)await this.reading;
      this.guard(n);
      if(x.check)await x.check();
      this.guard(n);
      const result=await this.call(x.method,x.args);
      if(!acknowledged(x.method,x.args,result))throw fault('NET');
      this.pending=null;
      return result;
    }catch(e){
      if(!ambiguous(e)&&e.code!=='RETIRED')this.pending=null;
      throw e;
    }finally{
      this.writing=false;
      if(this.active())this.wake(260);
    }
  }
  abandon(){if(!this.writing)this.pending=null;}
}
