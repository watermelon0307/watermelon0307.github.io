import {validKitchenFrame,sameKitchenResult,followsKitchen} from './kitchen.mjs';
import {uuid} from '../shared/uuid.mjs';
import {WakeQueue,serverTime,serverAnchor} from '../shared/live.mjs';

export const fault=code=>Object.assign(new Error(code),{code});
const validId=id=>typeof id==='string'&&/^[\da-f]{8}-(?:[\da-f]{4}-){3}[\da-f]{12}$/i.test(id);
const key='warmth.play.receipt';
const canSee=new Set(['active','paused','won']);
const cover=g=>g && validId(g.game) && ['farm','bake','canal','kitchen'].includes(g.mode)
  && [0,1,2].includes(g.layout) && [1,2].includes(g.me)
  && (canSee.has(g.phase)||['offer','closed','expired'].includes(g.phase))
  && Number.isSafeInteger(g.rev) && g.rev>0 && g.rev<=481;
const receipt=r=>r && validId(r.game)&&Number.isSafeInteger(r.rev)&&r.rev>0;
export function takeLink(user,storage){
  try {
    const k='warmth.play.open',item=storage.getItem(k);
    if(!item)return;
    storage.removeItem(k);
    const v=JSON.parse(item),age=Date.now()-v.at;
    if(!user||v.user!==user||!(age>=0&&age<90000))return;
    if(validId(v.game))return {game:v.game};
    if(validId(v.friend))return {friend:v.friend};
  }catch{}
}

export class PlaySession {
  constructor(link,current,notify,storage) {
    this.L=link;
    this.current=current;
    this.notify=notify;
    this.storage=storage;
    this.user=link.session()?.id;
    this.alive=true;this.enabled=false;
    this.epoch=0;this.failures=0;
    this.pending=null;this.busy=false;this.me=null;
    this.parked=true;
    this.scope='open';this.cursors=[null];this.list=[];this.target=null;
    this.queue=new WakeQueue(()=>this.refresh().catch(()=>{}),()=>this.alive&&this.me&&this.enabled&&(!this.parked||this.pending));
  }
  time(){return serverTime(this.clock);}
  guard(epoch=this.epoch){
    if(!this.alive||!this.current()||this.L.session()?.id!==this.user){
      this.close();
      throw fault('AUTH');
    }
    if(epoch!==this.epoch||!this.enabled)throw fault('RETIRED');
  }
  reset(){
    this.epoch++;this.queue.clear();
    this.game=null;this.list=[];this.next=null;this.clock=null;
    this.reading=null;this.stale=false;this.loaded=false;
    this.notify('reset');
  }
  pause(){
    if(!this.enabled)return;
    this.enabled=false;this.epoch++;
    this.reading=null;this.queue.clear();this.off?.();this.off=null;
    this.stale=!!this.me&&!this.parked;
    this.notify('suspend');
  }
  close(){
    if(!this.alive)return;
    this.alive=false;this.pause();
    this.clearPending();this.me=null;this.target=null;this.cursors=[null];
    this.reset();this.notify('closed');
  }
  resume(){
    if(!this.alive||this.enabled)return;
    this.enabled=true;
    this.guard();
    this.subscribe();
    this.queue.plan(0);
  }
  subscribe(){
    if(!this.enabled||!this.me||this.off||this.parked&&!this.pending)return;
    this.off=this.L.listen(topic=>{
      if(topic==='sync')this.polling=false;
      if(topic==='fallback')this.polling=true;
      if(['room','list','play','sync','privacy','fallback','friends','block','blocked'].includes(topic)){
        this.queue.plan(topic==='play'||topic==='sync'?45:180);
      }
    });
  }
  async call(method,args={}){
    const epoch=this.epoch;
    this.guard(epoch);
    let data;
    try{data=await this.L.rpc('play_'+method,args);}
    catch(e){
      this.guard(epoch);
      if(e.code==='AUTH'||e.code==='LINK_AUTH')this.close();
      throw e;
    }
    this.guard(epoch);
    if(!data)throw fault('NET');
    return data;
  }
  async connect(){
    this.guard();
    if(this.me)return;
    const epoch=this.epoch;
    const ready=await this.L.ready(true);
    this.guard(epoch);
    if(ready?.state!=='ok'||!validId(ready.me?.id))throw fault(({notDeployed:'MISSING',signedOut:'LOGIN'})[ready?.state]||'NET');
    if(this.L.protectedMode?.()){
      await this.L.protect();
      this.guard(epoch);
    }
    this.me={id:ready.me.id,name:ready.me.nickname};
    try{
      const n=this.storage?.getItem(key);
      if(validId(n))this.pending={nonce:n};
    }catch{}
    this.subscribe();
  }
  async peers(mode){
    const data=await this.call('peers');
    if(data.v!==1||!Array.isArray(data.people))throw fault('MISSING');
    this.menu=data.kitchen===true;
    if(mode==='kitchen'&&!this.menu)throw fault('KITCHEN_MISSING');
    return data.people.filter(p=>validId(p.id)&&typeof p.name==='string');
  }
  async open(game=null,scope='open',cursors=[null]){
    this.guard();
    if(game&&!validId(game))throw fault('LINK_PLAY_INPUT');
    if(this.busy)throw fault('PENDING');
    this.parked=false;this.subscribe();
    this.target=game;this.scope=scope;this.cursors=cursors;
    this.reset();
    await this.refresh();
  }
  park(){
    this.guard();
    this.parked=true;this.target=null;
    this.off?.();this.off=null;
    this.reset();
  }
  page(next){
    if(next&&!this.next||!next&&this.cursors.length<2)return;
    return this.open(null,this.scope,next?[...this.cursors,this.next]:this.cursors.slice(0,-1));
  }
  async read(force){
    if(!this.target){
      // A pre-kitchen client rejects any unfamiliar mode, so the server
      // keeps the original scopes intact. Only retry a rejected filter on
      // an older service. A failed connection or access denial is final.
      const query=expanded=>this.call('list',{
        p_filter:expanded?'menu:'+this.scope:this.scope,p_before:this.cursors.at(-1)
      });
      let d;
      try{d=await query(this.menu!==false);}
      catch(e){
        if(e.code!=='LINK_PLAY_INPUT'||this.menu===false)throw e;
        this.menu=false;
        d=await query(false);
      }
      if(d.v!==1||!Array.isArray(d.games)||!d.games.every(cover))throw fault('MISSING');
      const changed=!this.loaded||JSON.stringify(d.games)!==JSON.stringify(this.list)||this.next!==d.before;
      this.list=d.games;this.next=d.before;
      return changed;
    }
    const old=this.game,start=performance.now();
    const d=await this.call('state',{p_game:this.target,p_known:force?null:old?.rev??null});
    if(d.v!==1||d.game!==this.target||!cover(d)||!Number.isFinite(d.ms)||d.rev<(old?.rev||0))throw fault('NET');
    this.clock=serverAnchor(d.ms,start);
    if(d.same){
      if(!old?.board||d.rev!==old.rev||d.phase!==old.phase||d.mode!==old.mode||d.me!==old.me||d.layout!==old.layout)throw fault('NET');
      if(old.peer===d.peer)return false;
      d.board=old.board;d.log=old.log;
    }
    if(canSee.has(d.phase)&&(!d.board||!Array.isArray(d.log)))throw fault('NET');
    if(d.mode==='kitchen'&&canSee.has(d.phase)&&!validKitchenFrame(d,d.layout,d.phase))throw fault('NET');
    this.game=d;
    return true;
  }
  revoke(){
    this.clearPending();
    this.target=null;this.scope='open';this.cursors=[null];
    this.reset();this.notify('revoked');
    this.queue.plan(80);
  }
  async refresh(force=false){
    if(!this.me||!this.enabled||this.parked&&!this.pending)return;
    const epoch=this.epoch;
    this.guard(epoch);
    if(this.reading){
      if(!force){this.queue.plan(400);return this.reading;}
      await this.reading.catch(()=>{});
      this.guard(epoch);
      return this.refresh(true);
    }
    this.queue.clear();
    // Serialize the whole read, including its optional receipt check.
    const request=this.project(epoch,force);
    this.reading=request;
    try{
      await request;
    }finally{
      if(request===this.reading){
        this.reading=null;
        const fast=this.game?.phase==='active'||this.game?.phase==='offer';
        const ms=this.failures?Math.min(45000,1300*2**this.failures):fast?(this.polling?2600:9200):this.polling?10500:26000;
        this.queue.plan(ms);
      }
    }
  }
  async project(epoch,force){
    try{
      let changed=await this.read(force);
      this.guard(epoch);
      const pending=this.pending;
      if(pending&&!this.busy){
        const r=await this.lookup(pending);
        this.guard(epoch);
        if(r){
          // The read could have raced a commit. Recheck instead of advancing
          // from an acknowledgement (which intentionally has no board).
          if(this.target===r.game&&this.game.rev<r.rev||!this.target)changed=await this.read(true);
          this.guard(epoch);this.notify('confirmed',r);
        }else if(!pending.args&&pending===this.pending){
          // A reload restores no executable request and no user identifier.
          this.clearPending();
          this.notify('unknown');
        }
      }
      const paint=changed||this.stale||!this.loaded;
      this.failures=0;this.stale=false;this.loaded=true;
      if(paint)this.notify('state');
    }catch(e){
      if(epoch!==this.epoch)throw e;
      if(this.target&&e.code==='LINK_PLAY_ACCESS')this.revoke();
      else{
        this.failures=Math.min(this.failures+1,5);
        this.stale=true;this.notify('stale',e);
      }
      throw e;
    }
  }
  async history(){
    const epoch=this.epoch,g=this.game;
    if(!g||g.phase!=='won'||this.stale)throw fault('LINK_PLAY_STALE');
    let before=null;
    const entries=[];
    // Only user-initiated replays load snapshots. A finished game is immutable.
    do{
      const d=await this.call('history',{p_game:g.game,p_before:before});
      this.guard(epoch);
      if(!Array.isArray(d.items)||!d.items.length||d.items.length>32)throw fault('NET');
      for(const item of d.items){
        if(item.rev!==g.rev-entries.length||!item.board||entries.length>=480)throw fault('NET');
        if(g.mode==='kitchen'){
          const phase=item.rev===g.rev?'won':item.op==='pause'?'paused':'active';
          if(!item.op||!validKitchenFrame(item,g.layout,phase))throw fault('NET');
          const newer=entries.at(-1);
          if(newer?!followsKitchen(item,newer):!sameKitchenResult(item.board,g.board))throw fault('NET');
        }
        entries.push(item);
      }
      before=d.before;
      if(before!=null&&before!==entries.at(-1).rev)throw fault('NET');
    }while(before!=null);
    if(entries.at(-1)?.rev!==2||entries.at(-1)?.op!=='accept')throw fault('NET');
    return entries.reverse();
  }
  async verify(game){
    const d=await this.call('state',{p_game:game.game,p_known:game.rev});
    if(!d.same||d.game!==game.game||d.rev!==game.rev||d.phase!=='won')throw fault('LINK_PLAY_STALE');
  }
  clearPending(){
    try{
      if(this.storage?.getItem(key)===this.pending?.nonce)this.storage.removeItem(key);
    }catch{}
    this.pending=null;
  }
  async lookup(pending){
    const r=await this.call('lookup',{p_nonce:pending.nonce});
    this.guard();
    if(pending!==this.pending||this.busy)return;
    if(!r.received)return;
    if(!receipt(r))throw fault('NET');
    this.clearPending();
    return r;
  }
  forget(){
    this.guard();
    if(this.busy)throw fault('PENDING');
    this.clearPending();this.queue.plan(0);this.notify('pending');
  }
  invite(friend,mode,layout){
    if(mode==='kitchen'&&this.menu!==true)throw fault('KITCHEN_MISSING');
    return this.send('offer',{p_me:this.me.id,p_friend:friend,p_mode:mode,p_layout:layout,p_confirm:true});
  }
  act(op,slot=null,choice=null,game=this.game){
    if(!game||game.game!==this.target)throw fault('LINK_PLAY_STALE');
    return this.send('act',{p_game:game.game,p_rev:game.rev,p_op:op,p_slot:slot,p_choice:choice});
  }
  send(name,args){
    this.guard();
    if(this.pending||this.busy)throw fault('PENDING');
    if(!this.me||this.stale)throw fault('NET');
    const nonce=uuid();
    this.pending={name,nonce,args:{...args,p_nonce:nonce}};
    try{this.storage?.setItem(key,nonce);}catch{}
    return this.retry();
  }
  async retry(){
    this.guard();
    if(!this.pending?.args||this.busy)throw fault('PENDING');
    const {name,args}=this.pending;
    this.busy=true;
    let applied;
    try{
      applied=await this.call(name,args);
      if(!receipt(applied)||name==='act'&&applied.game!==args.p_game)throw fault('NET');
      this.clearPending();
    }catch(e){
      if(e.code?.startsWith('LINK_')||['AUTH','MISSING'].includes(e.code))this.clearPending();
      if(e.code==='LINK_PLAY_ACCESS'&&this.target)this.revoke();
      else this.queue.plan(0);
      throw e;
    }finally{
      this.busy=false;
      if(this.alive)this.notify('pending');
    }
    if(name==='offer')await this.open(applied.game).catch(()=>{});
    else await this.refresh(true).catch(()=>{});
    return applied;
  }
}
