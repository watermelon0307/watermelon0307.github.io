import {ScorePlayer,lengthMs,scores} from '../air/music.mjs';
import {WakeQueue,serverTime,serverAnchor} from '../shared/live.mjs';
import {fault,uuidLike,number} from './atlas.mjs';

// Read-only music path. No generic FM session, audience, voice channel or
// media stream is needed. The session owns the one Realtime subscription.
export class IslandMusic{
  constructor(session,update){
    this.s=session;
    this.seat=session.seat;
    this.update=update;
    this.player=new ScorePlayer(()=>this.render());
    this.alive=true;
    this.epoch=0;
    this.queue=new WakeQueue(()=>this.follow(),()=>!!this.chosen&&this.current());
  }
  current(){
    return this.alive&&this.s.enabled&&this.s.world&&this.s.seat===this.seat&&this.s.owner()&&
      this.s.L.session()?.id===this.s.user;
  }
  guard(epoch){
    if(!this.current()||this.epoch!==epoch)throw fault('RETIRED');
  }
  async read(id,epoch){
    this.guard(epoch);
    const at=performance.now();
    const data=await this.s.rpc('music',{p_map:this.seat.id,p_sid:this.seat.sid,p_show:id});
    this.guard(epoch);
    const anchor=serverAnchor(Date.parse(data.now),at);
    if(!anchor||data.map!==this.seat.id||!Array.isArray(data.shows)||data.shows.length>6||
      data.shows.some(p=>!uuidLike(p?.id)||typeof p.title!=='string'||p.title.length>200||
        (p.track!==undefined&&(!Object.hasOwn(scores,p.track)||!number(p.seq,1,Number.MAX_SAFE_INTEGER)||
        !Number.isFinite(Date.parse(p.cue))))))throw fault('NET');
    return {anchor,items:data.shows};
  }
  async choices(){return (await this.read(null,this.epoch)).items;}
  async listen(chosen){
    if(!this.current()||this.chosen||!chosen)return;
    const token=++this.epoch;
    this.chosen=chosen;
    this.starting=true;
    this.render();
    try{
      const enabled=await this.player.enable();
      this.guard(token);
      if(!enabled)throw fault('audio');
      this.starting=false;
      await this.follow();
    }catch(e){
      if(this.alive&&token===this.epoch)this.close(e.code?e:fault('audio'));
    }
  }
  wake(){
    if(!this.chosen||this.starting)return;
    if(this.reading){this.again=true;return;}
    this.queue.plan(70);
  }
  async follow(){
    if(!this.current()||!this.chosen||this.reading||this.starting)return;
    this.reading=true;
    const epoch=this.epoch;
    try{
      const {id,title}=this.chosen;
      const {items,anchor}=await this.read(id,epoch);
      this.guard(epoch);
      if(items.length!==1||items[0].id!==id||items[0].title!==title)throw fault('music_end');
      this.track=items[0].track?items[0]:null;this.anchor=anchor;
      this.player.sync(this.track,serverTime(anchor));
      this.render();
    }catch(e){
      if(this.alive&&epoch===this.epoch)this.close(e);
    }finally{
      this.reading=false;
      if(this.current()&&this.chosen)this.queue.plan(this.again?70:6800);
      this.again=false;
    }
  }
  render(){
    clearTimeout(this.tick);
    if(!this.current()||!this.chosen)return;
    const ms=serverTime(this.anchor)-Date.parse(this.track?.cue);
    const on=Number.isFinite(ms)&&ms<lengthMs;
    this.update({title:this.chosen.title,loading:this.starting||!this.anchor,
      track:on?this.track.track:null,seconds:on?Math.max(0,Math.floor(ms/1000)):0});
    if(on)this.tick=setTimeout(()=>this.render(),850);
  }
  close(e=null){
    if(!this.alive)return;
    this.epoch++;this.alive=false;
    this.chosen=this.track=null;
    this.queue.clear();clearTimeout(this.tick);
    this.player.release();
    this.update(null,e);
  }
}
