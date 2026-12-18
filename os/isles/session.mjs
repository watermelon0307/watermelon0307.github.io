import {fault,recipe,number,tile,uuidLike} from './atlas.mjs';
import {uuid} from '../shared/uuid.mjs';
import {WakeQueue,serverAnchor,serverTime} from '../shared/live.mjs';

const denied=e=>['LINK_ISLES_ACCESS','LINK_FORBIDDEN','LINK_ISLES_GONE','AUTH','LINK_AUTH'].includes(e?.code);
const actor=r=>r&&uuidLike(r.id)&&typeof r.name==='string'&&r.name.length<=96&&
  tile(r.x,r.z)>=0&&number(r.avatar,0,23)&&(r.wave===undefined||
    number(r.wave,0,5)&&Number.isFinite(Date.parse(r.at)));
const invitation=r=>r&&uuidLike(r.id)&&typeof r.name==='string'&&r.name.length<=100&&typeof r.host==='boolean'&&
  (!r.space||uuidLike(r.space.id)&&number(r.space.lit,0,31)&&number(r.space.generation,0,1000000)&&
    number(r.space.style,0,3)&&number(r.space.sky,0,3)&&Number.isFinite(Date.parse(r.space.until)));
export function takeGroup(user,storage){
  try{
    const key='warmth.isles.open',raw=storage.getItem(key);
    if(!raw)return;
    storage.removeItem(key);
    const msg=JSON.parse(raw),age=Date.now()-msg.at;
    if(user&&user===msg.user&&age>=0&&age<90000&&uuidLike(msg.room))return msg.room;
  }catch{/* No consent or session credentials can travel through this hint. */}
}

// Joining a different page, losing a writer, and leaving the room all
// invalidate requests in flight. A socket wake-up carries no private map data.
export class IslesSession {
  constructor(L,owner,notify){
    this.L=L;
    this.owner=owner;
    this.notify=notify;
    this.user=L.session()?.id;
    this.rooms=[];
    this.run=0;
    this.read=0;
    this.enabled=false;
    this.busy=this.reading=this.again=false;
    this.queue=new WakeQueue(()=>this.refresh().catch(()=>{}),()=>this.enabled&&!this.pending);
  }
  guard(run=this.run){
    if(!this.enabled||run!==this.run)throw fault('RETIRED');
    if(!this.owner()||!this.user||this.user!==this.L.session()?.id){
      this.stop();
      throw fault('AUTH');
    }
  }
  time(){return serverTime(this.anchor);}
  async rpc(name,args,run=this.run){
    this.guard(run);
    try{
      const data=await this.L.rpc('isles_'+name,args);
      this.guard(run);
      if(!data||typeof data!=='object')throw fault('NET');
      return data;
    }catch(e){
      this.guard(run);
      throw e;
    }
  }
  start(){
    if(!this.user)throw fault('LOGIN');
    if(!this.enabled){
      this.enabled=true;
      this.run++;
      this.poll=true;
    }
    return this.refresh();
  }
  watch(){
    if(this.off)return;
    this.off=this.L.listen(topic=>{
      if(!this.enabled)return;
      if(topic==='fallback')this.poll=true;
      if(topic==='sync')this.poll=false;
      if(['air','air_voice'].includes(topic)){this.notify(topic);return;}
      if(['isles','sync','fallback','room','list','friends','block','blocked','privacy'].includes(topic)){
        this.wake(topic==='isles'?55:140);
      }
    });
  }
  wake(delay=0) {
    if(this.busy||this.reading){this.again=true;return;}
    this.queue.plan(delay);
  }
  plan(){
    if(!this.enabled||this.pending||['MISSING','LOGIN','AUTH','LINK_AUTH'].includes(this.error?.code))return;
    const delay=this.error?2300:this.seat?(this.poll?2400:7200):(this.poll?9000:24000);
    this.queue.plan(this.again?70:delay);
    this.again=false;
  }
  yieldSeat(seat){
    if(!seat||!this.owner()||this.L.session()?.id!==this.user)return;
    try{
      this.L.rpc('isles_leave',{p_map:seat.id,p_sid:seat.sid}).catch(()=>{});
    }catch{/* an offline lease expires after 40s */}
  }
  stop(){
    const seat=this.seat||this.pending?.seat;
    this.run++; this.read++;
    this.enabled=false;
    clearTimeout(this.expiry);
    this.queue.clear();
    this.off?.();this.off=null;
    this.busy=this.reading=this.again=false;
    this.world=this.seat=this.me=this.pending=this.error=this.anchor=null;
    this.rooms=[];
    this.yieldSeat(seat);
    this.notify('stop');
  }
  disconnect(){
    if(!this.enabled)return;
    // A response to a pre-disconnect request cannot paint a stale roster.
    this.run++; this.read++;
    this.busy=false;
    this.reading=false;
    this.rooms=[];
    this.world=null;
    this.error=fault('NET');
    this.notify('offline',this.error);
    this.queue.plan(1600);
  }
  clearSeat(){
    const old=this.seat||this.pending?.seat;
    clearTimeout(this.expiry);
    this.read++;
    this.run++;
    this.seat=this.world=this.pending=this.error=this.anchor=null;
    this.busy=this.reading=false;
    this.rooms=[];
    this.yieldSeat(old);
    this.notify('left');
  }
  leave(){
    this.clearSeat();
    this.wake();
  }
  accept(result,at){
    const {seat}=this,now=Date.parse(result.now),until=Date.parse(result.lease);
    const anchor=serverAnchor(now,at);
    if(!seat||result.room!==seat.room||result.id!==seat.id||
      seat.generation!==result.generation||!number(result.seq,seat.seq,2147483647)||
      typeof result.cursor!=='string'||!anchor||!Number.isFinite(until)||
      until-now>41000||until-now-(performance.now()-at)<=0)throw fault('LINK_ISLES_GONE');
    if(result.same){
      if(!this.world||this.world.cursor!==result.cursor)throw fault('NET');
    }else{
      if(result.me!==this.me.id||!Array.isArray(result.people)||!number(result.people.length,1,8)||
        result.people.some(r=>!actor(r))||!result.people.some(r=>r.id===this.me.id)||
        new Set(result.people.map(r=>r.id)).size!==result.people.length||
        !number(result.lit,0,31)||!uuidLike(result.owner))throw fault('NET');
      this.world={...result,layout:recipe(result.layout)};
    }
    seat.seq=result.seq;
    seat.until=until;
    this.anchor=anchor;
    clearTimeout(this.expiry);
    this.expiry=setTimeout(()=>{
      if(seat!==this.seat)return;
      this.clearSeat();
      this.notify('expired',fault('LINK_ISLES_GONE'));
      this.wake();
    },Math.max(1,until-now-(performance.now()-at)));
    this.error=null;
    if(!result.same)this.notify('map');
  }
  fault(e){
    this.error=e;
    this.rooms=[];
    this.world=null;
    if(denied(e)&&this.seat){this.clearSeat();this.error=e;}
    this.notify('fault',e);
  }
  async refresh(){
    this.guard();
    if(this.reading||this.busy||this.pending){this.again=true;return;}
    if(this.seat&&this.world&&this.seat.until-this.time()<24500)
      return this.act('keep');
    const run=this.run,read=++this.read;
    this.queue.clear();
    this.reading=true;
    try{
      if(!this.me){
        const g=await this.L.ready(true);
        this.guard(run);
        if(g?.state!=='ok'||!uuidLike(g.me?.id))
          throw fault(({signedOut:'LOGIN',notDeployed:'MISSING'})[g?.state]||'NET');
        if(this.L.protectedMode?.())await this.L.protect();
        this.guard(run);
        if(read!==this.read)return;
        this.me=g.me;
        this.watch();
      }
      const seat=this.seat,at=performance.now();
      const data=seat?await this.rpc('state',{p_map:seat.id,p_sid:seat.sid,p_known:this.world?.cursor||null}):
        await this.rpc('list',{});
      if(read!==this.read)return;
      if(seat)this.accept(data,at);
      else{
        if(!Array.isArray(data.rooms)||!data.rooms.every(invitation))throw fault('NET');
        this.rooms=data.rooms;
        this.error=null;
        this.notify('lobby');
      }
    }catch(e){
      if(run!==this.run||read!==this.read)return;
      this.fault(e);
      throw e;
    }finally{
      if(run===this.run&&read===this.read)this.reading=false;
      if(run===this.run||this.error)this.plan();
    }
  }
  begin(){
    this.guard();
    if(this.busy)throw fault('BUSY');
    this.queue.clear();
    this.read++;
    this.reading=false;
    this.busy=true;
    this.notify('sending');
    return this.run;
  }
  end(run){
    if(run!==this.run)return;
    this.busy=false;
    this.notify('settled');
    this.plan();
  }
  async act(op,{x,z,code}={}){
    const seat=this.seat;
    if(!seat||this.pending||!this.world||this.error)throw fault('NET');
    const run=this.begin(),at=performance.now();
    try{
      const result=await this.rpc('act',{p_map:seat.id,p_sid:seat.sid,p_seq:seat.seq+1,p_op:op,
        p_x:x??null,p_z:z??null,p_code:code??null},run);
      this.guard(run);
      this.accept(result,at);
      return result;
    }catch(e){
      this.guard(run);
      if(!['LINK_ISLES_SOON','LINK_ISLES_INPUT','LINK_ISLES_DISTANCE'].includes(e.code)){
        // Never replay movement, a gesture or a lamp. Refresh the server
        // sequence and position even when only the response was lost.
        this.fault(e);
        this.again=true;
      }
      if(op!=='keep'||e.code!=='LINK_ISLES_SOON')throw e;
    }finally{
      this.end(run);
      if(run!==this.run&&this.enabled&&!this.seat)this.plan();
    }
  }
  request(op,room,options={}){
    this.guard();
    if(this.pending||this.seat||!this.me||this.error||!this.rooms.includes(room))throw fault('LINK_ISLES_STALE');
    const space=room.space;
    if(op==='create'&&room.host&&!space){
      this.pending={op,room:room.id,args:{p_room:room.id,p_ticket:uuid(),p_layout:recipe(options.layout)}};
    }else if(op==='enter'&&space&&!space.inside&&number(options.avatar,0,23)){
      const sid=uuid();
      this.pending={op,room:room.id,args:{p_map:space.id,p_sid:sid,p_generation:space.generation,p_avatar:options.avatar},
        seat:{id:space.id,room:room.id,sid,generation:space.generation+1,seq:0}};
    }else if(op==='close'&&room.host&&space){
      this.pending={op,room:room.id,args:{p_map:space.id}};
    }else throw fault('LINK_ISLES_STALE');
    return this.retry();
  }
  async retry(){
    const cmd=this.pending;
    if(!cmd)throw fault('LINK_ISLES_STALE');
    const run=this.begin(),at=performance.now();
    this.error=null;
    try{
      const result=await this.rpc(cmd.op,cmd.args,run);
      this.guard(run);
      if(cmd.op==='enter'){
        this.seat=cmd.seat;
        this.accept(result,at);
      }else{
        if(cmd.op==='create'?result.room!==cmd.room||!uuidLike(result.id):result.closed!==true)throw fault('NET');
        this.rooms=[];
        this.again=true;
      }
      this.pending=null;
      this.notify(cmd.op,result);
      return result;
    }catch(e){
      if(run!==this.run){
        if(this.pending!==cmd&&this.seat!==cmd.seat)this.yieldSeat(cmd.seat);
        throw fault('RETIRED');
      }
      this.seat=this.world=null;
      if(!['NET','HTTP'].includes(e.code)){
        this.pending=null;
        this.yieldSeat(cmd.seat);
        this.again=true;
      }
      this.fault(e);
      throw e;
    }finally{this.end(run);}
  }
  discard(){
    if(this.busy||!this.pending)return;
    this.leave();
  }
}
