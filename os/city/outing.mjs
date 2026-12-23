// Link invalidations trigger a read. No invitation, presence, token or
// player data is stored locally. LinkRoom supplies auth and account epochs.
import {LinkRoom,fault,id} from '../shared/link-room.mjs';
import {serverTime,serverAnchor} from '../shared/live.mjs';
import {uuid} from '../shared/uuid.mjs';
import {appearance} from './engine.mjs';
import {free,valid,near} from './grid.mjs';
import {jobs} from './jobs.mjs';
import {galleryValid,wallValid} from './glass-grid.mjs';
import {bayValid,atSea} from './harbor-model.mjs';
import {meetingAction,validMeet} from './meet-model.mjs';
import {cityPlan} from './plan.mjs';
import {validGarden,validPlants} from './garden-model.mjs';

const date=s=>typeof s==='string'&&Number.isFinite(Date.parse(s));
const changed=(a,b)=>JSON.stringify(a)!==JSON.stringify(b);
const check=(ok,code='BAD_VIEW')=>{if(!ok)throw fault(code);};
const capacity=n=>n===undefined?8:n===8||n===16?n:0;
const room=r=>r&&id(r.room)&&validPlants(r.myPlants)&&typeof r.name==='string'&&r.name.length<=100&&typeof r.host==='boolean'&&
  (r.outing===undefined||r.outing&&capacity(r.outing.capacity)>0&&id(r.outing.id)&&date(r.outing.until)&&typeof r.outing.asName==='string'&&
    r.outing.asName.length<=128&&typeof r.outing.badge==='string'&&/^[a-f0-9]{64}$/.test(r.outing.badge)&&typeof r.outing.inside==='boolean'&&valid(r.outing.generation,1000000));
const relay=(q,at)=>q&&id(q.id)&&valid(q.job,17)&&jobs[q.job].source===near(at)&&date(q.until)&&
  Array.isArray(q.pattern)&&q.pattern.length===4&&q.pattern.every(x=>valid(x,3))&&new Set(q.pattern).size===4;
const player=(p,r)=>p&&id(p.id)&&typeof p.name==='string'&&p.name.length<=128&&typeof p.host==='boolean'&&
  appearance(p.face)&&(p.gesture===undefined||valid(p.gesture,5)&&date(p.gestured))&&
  (r.harbor?.inside?atSea(p,r.harbor,Date.parse(r.now)):
    p.aid===undefined&&free(p.cell)&&(p.relay===undefined||relay(p.relay,p.cell)));
const isLost=e=>!e.code||['NET','HTTP'].includes(e.code);
const ownArgs=q=>({p_id:q.id,p_sid:q.sid,p_generation:q.generation});
const actionErrors=['LINK_COAST_INPUT','LINK_COAST_PATH','LINK_COAST_SLOW','LINK_COAST_TURN',
  'LINK_COAST_DONE','LINK_COAST_PLAN','LINK_COAST_PUZZLE','LINK_COAST_ORDER','LINK_RATE','LINK_GARDEN_GROWN'];
const adapter={topic:'coast',code:'LINK_COAST',private:true};

export class Outing extends LinkRoom{
  constructor(link,current,notify){
    super(link,current,notify,null,adapter);
    this.rooms=[];this.maxCapacity=8;this.poll=true;this.target={};
  }
  reset(){
    clearTimeout(this.cutoff);
    this.wall=null;this.workshop=null;
    super.reset();
  }
  time(){return serverTime(this.anchor);}
  async start(){
    if(!this.user)throw fault('LOGIN');
    this.enabled=true;
    await this.connect();
    await this.refresh();
  }
  wake(delay){
    // Coalesce bursts of movement from a full group, preserving the first
    // scheduled refresh. Never throttle a foreground command.
    const cooldown=this.seat&&this.lastRead?this.lastRead+(this.seat.capacity===16?350:200)-performance.now():0;
    super.wake(Math.max(delay||0,cooldown));
  }
  schedule(){
    if(!this.active()||this.error)return;
    let ms=this.seat?(this.poll?2400:6900):(this.poll?9800:23500);
    if(this.seat&&this.data){
      ms=Math.min(ms,Math.max(100,Date.parse(this.data.lease)-this.time()-24000));
      // In the last 24 seconds the server cannot renew past the end.
      if(this.data.lease===this.data.until)ms=this.poll?2400:5500;
      for(const p of this.data.players){
        for(const end of [Date.parse(p.gestured)+6000,Date.parse(p.relay?.until),Date.parse(p.aid?.until),Date.parse(p.meet?.until)]){
          const remaining=end-this.time();
          if(remaining>-1400)ms=Math.min(ms,Math.max(300,remaining+120));
        }
      }
    }
    if(this.wall)ms=Math.min(this.poll?4500:9600,Math.max(150,Date.parse(this.wall.until)-this.time()+75));
    this.wake(this.again?85:ms);this.again=false;
  }
  async readRooms(){
    const start=performance.now(),r=await this.rpc('list');
    check(r.plan===cityPlan,'PLAN');
    check(r.me===this.me&&date(r.now)&&Array.isArray(r.rooms)&&r.rooms.every(room));
    const max=capacity(r.maxCapacity);
    check(max>0&&r.rooms.every(row=>!row.outing||capacity(row.outing.capacity)<=max));
    const update=changed(r.rooms,this.rooms)||this.maxCapacity!==max||this.error||!this.anchor;
    this.maxCapacity=max;
    this.rooms=r.rooms;this.anchor=serverAnchor(Date.parse(r.now),start);this.error=null;
    if(update)this.notify('list');
  }
  accept(r,start,act){
    const q=this.seat,prev=this.data;
    check(r.plan===cityPlan,'PLAN');
    check(q&&r.id===q.id&&r.generation===q.generation&&r.me===this.me&&
      date(r.now)&&date(r.lease)&&date(r.start)&&date(r.until)&&Date.parse(r.lease)<=Date.parse(r.until)&&
      valid(r.seq,1000000)&&r.seq>=(prev?.seq||0)&&(r.seq===0?r.nonce===null:id(r.nonce))&&
      typeof r.cursor==='string'&&/^[0-9a-f]{64}$/.test(r.cursor));
    // The ceiling belongs to this consent and this immutable outing.
    // A roster or an unchanged-state reply cannot enlarge it.
    check(capacity(q.capacity)>0&&(r.capacity===undefined||r.capacity===capacity(q.capacity)));
    r={...r,capacity:capacity(q.capacity)};
    if(r.same){
      check(prev&&r.cursor===prev.cursor&&!act);
      r={...r,players:prev.players,done:prev.done,gallery:prev.gallery,harbor:prev.harbor,meet:prev.meet,garden:prev.garden};
    }else{
      check(bayValid(r.harbor),'PLAN');
      check(Array.isArray(r.players)&&r.players.length>=1&&r.players.length<=r.capacity&&
        r.players.every(p=>player(p,r))&&new Set(r.players.map(p=>p.id)).size===r.players.length&&
        r.players.some(p=>p.id===this.me)&&valid(r.done,262143)&&galleryValid(r.gallery)&&validMeet(r)&&validGarden(r));
    }
    const ttl=Math.min(40000,Date.parse(r.lease)-Date.parse(r.now))-(performance.now()-start);
    check(ttl>0,'LINK_COAST_GONE');
    if(act)check(r.seq===act.seq&&r.nonce===act.nonce);
    this.anchor=serverAnchor(Date.parse(r.now),start);
    clearTimeout(this.expire);
    this.expire=setTimeout(()=>this.retire(fault('LINK_COAST_GONE')),ttl);
    this.data=r;this.error=null;this.ack=act;
    this.notify(!prev?'enter':prev.cursor!==r.cursor||act?'state':'clock');
    this.ack=null;
  }
  async readState(){
    const start=this.lastRead=performance.now(),d=this.data;
    const renew=Date.parse(d.lease)-this.time()<=24500&&d.lease!==d.until;
    const r=await this.rpc(renew?'renew':'state',{...ownArgs(this.seat),p_known:d.cursor,...(renew?{p_actor:this.me}:{})});
    this.accept(r,start);
  }
  async refresh(){
    this.guard();
    if(!this.me)return;
    if(this.writing||this.reading){this.again=true;return this.reading;}
    this.queue.clear();
    const n=this.epoch;
    this.reading=(this.seat?this.readState():this.workshop?this.readWall():this.readRooms()).catch(e=>{
      if(n===this.epoch)this.retire(e);
      throw e;
    }).finally(()=>{
      if(n!==this.epoch)return;
      this.reading=null;this.schedule();
    });
    return this.reading;
  }
  release(){
    const q=this.seat;
    this.seat=null;clearTimeout(this.expire);
    if(!q||!this.user||this.user!==this.L.session()?.id)return;
    try{this.L.rpc('coast_leave',ownArgs(q)).catch(()=>{});}catch{}
  }
  retire(e){
    if(!this.alive)return;
    this.release();this.reset();
    this.rooms=[];this.anchor=null;this.writing=false;
    this.off?.();this.off=null;
    this.error=e;
    this.notify('left');
  }
  close(){
    this.release();this.rooms=[];
    super.close();
  }
  async write(fn){
    this.guard();check(!this.writing,'PENDING');
    const n=this.epoch;
    this.writing=true;this.queue.clear();
    try{
      if(this.reading)await this.reading;
      this.guard(n);
      await fn();
    }catch(e){
      if(n===this.epoch){
        if(!this.data||!actionErrors.includes(e.code))this.retire(e);
        else this.again=true;
      }
      throw e;
    }finally{
      if(n===this.epoch){this.writing=false;this.schedule();}
    }
  }
  async retry(){
    this.guard();
    if(this.seat||this.writing)throw fault('PENDING');
    this.watch();return this.refresh();
  }
  acceptWall(r,start,committed=false){
    const prev=this.wall;
    check(wallValid(r,this.workshop,this.me,prev));
    this.anchor=serverAnchor(Date.parse(r.now),start);
    // No presence heartbeat. Expire a stale shared view even if a read
    // never returns. The server checks membership on every single read.
    clearTimeout(this.cutoff);
    const wait=18000-(performance.now()-start);
    check(wait>0,'NET');
    this.cutoff=setTimeout(()=>this.retire(fault('NET')),wait);
    if(!r.same){
      this.wall=r;
      this.notify(committed?'fitted':'wall');
    }
  }
  async readWall(){
    const start=performance.now();
    const r=await this.rpc('glass',{p_actor:this.me,p_room:this.workshop,p_known:this.wall?.cursor||null});
    this.acceptWall(r,start);
  }
  browse(room){
    return this.write(async()=>{
      check(!this.seat&&(!room||this.rooms.some(x=>x.room===room)),'LINK_COAST_STALE');
      clearTimeout(this.cutoff);
      this.wall=null;this.workshop=room;
      if(room)await this.readWall();
      else await this.readRooms();
    });
  }
  submitWall(permit,action,payload){
    return this.write(async()=>{
      check(!this.seat&&this.wall?.permit===permit,'LINK_GLASS_STALE');
      const req={p_actor:this.me,p_room:this.workshop,p_nonce:uuid()};
      let r,start=performance.now();
      try{
        r=await this.rpc('fit',{...req,p_action:action,p_permit:permit,p_data:payload,p_confirm:true});
      }catch(e){
        if(!isLost(e))throw e;
        start=performance.now();
        r=await this.rpc('glass',req);
      }
      check(!r.same&&r.ack===req.p_nonce,'UNCERTAIN');
      if(action==='fit'){
        const rows=r.panels?.[payload.panel]?.rows;
        check(r.active&&permit===r.permit&&(payload.panel!==6||payload.day===r.day)&&
          payload.rows.every((v,i)=>v===-1||v===rows?.[i]),'LINK_GLASS_STALE');
      }else check(r.active===(action==='start'),'LINK_GLASS_STALE');
      this.acceptWall(r,start,true);
    });
  }
  uproot(room,plant){
    return this.write(async()=>{
      const [area,,mark]=plant;
      const row=()=>this.rooms.find(r=>r.room===room);
      check(!this.seat&&!this.workshop&&row()?.myPlants?.some(p=>!changed(p,plant)),'LINK_COAST_STALE');
      try{
        const r=await this.rpc('uproot',{p_actor:this.me,p_room:room,p_area:area,p_mark:mark,p_confirm:true});
        check(r.removed===true);
      }catch(e){
        if(!isLost(e))throw e;
        // A lost reply can only be resolved by reading the same
        // membership again. Never retry against a newly planted flower.
      }
      await this.readRooms();
      check(row()&&!row().myPlants?.some(p=>p[2]===mark),'UNCERTAIN');
    });
  }
  manage(r,closing=false,limit=8){
    return this.write(async()=>{
      check(!this.seat&&r.host&&this.rooms.some(x=>!changed(x,r)),'LINK_COAST_STALE');
      if(closing){
        const out=await this.rpc('close',{p_actor:this.me,p_id:r.outing.id,p_confirm:true});
        check(out.closed===true);
      }else{
        check(!r.outing&&(limit===8||limit===16&&this.maxCapacity===16),'LINK_COAST_STALE');
        const out=await this.rpc('create',{p_actor:this.me,p_room:r.room,p_nonce:uuid(),p_plan:cityPlan,p_confirm:true,
          ...(limit===16?{p_capacity:limit}:{})});
        check(id(out.id)&&out.room===r.room&&capacity(out.capacity)===limit);
      }
      await this.readRooms();
    });
  }
  enter(r,face){
    return this.write(async()=>{
      check(!this.seat&&appearance(face)&&r.outing&&!r.outing.inside&&
        this.rooms.some(x=>!changed(x,r)),'LINK_COAST_STALE');
      const limit=capacity(r.outing.capacity);
      check(limit>0&&limit<=this.maxCapacity,'LINK_COAST_PLAN');
      const start=performance.now();
      const q=this.seat={capacity:limit,id:r.outing.id,sid:uuid(),generation:r.outing.generation+1,room:r.room,name:r.name};
      const state=await this.rpc('enter',{...ownArgs(q),p_actor:this.me,p_generation:q.generation-1,
        p_face:face.slice(),p_confirm:true,p_plan:cityPlan,p_badge:r.outing.badge,...(limit===16?{p_capacity:limit}:{})});
      this.accept(state,start);
    });
  }
  move(op,payload){
    return this.write(async()=>{
      check(this.seat&&this.data,'LINK_COAST_GONE');
      const act={seq:this.data.seq+1,nonce:uuid(),op,payload};
      const req={...ownArgs(this.seat),p_actor:this.me,p_seq:act.seq,p_nonce:act.nonce,p_op:op,p_data:payload};
      let start=performance.now(),r;
      const rpc=op==='plant'?'plant':meetingAction(op)?'meet':'act';
      try{r=await this.rpc(rpc,req);}
      catch(e){
        if(!isLost(e))throw e;
        // Never repeat a movement, planting, relay or station invitation. On an ambiguous response,
        // require a fresh, authorized receipt for this exact operation.
        start=performance.now();
        r=await this.rpc('state',ownArgs(this.seat));
        if(r.seq!==act.seq||r.nonce!==act.nonce)throw fault('UNCERTAIN');
      }
      this.accept(r,start,act);
    });
  }
}
