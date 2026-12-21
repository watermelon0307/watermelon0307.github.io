import {deckAt,trackNames} from './music.mjs';
import {uuid} from '../shared/uuid.mjs';
import {WakeQueue,serverAnchor,serverTime} from '../shared/live.mjs';

export const fault=code=>Object.assign(new Error(code),{code});
const denied=e=>['LINK_AIR_ACCESS','LINK_AUTH','LINK_NO_PROFILE','AUTH'].includes(e?.code);
const controls=new Set(['open','cancel','end','note','cast','play','stop','pin','unpin','grant','remove','mute','allow']);

// An existing exclusive seat is never part of a panel. With a panel the
// projection is caller-specific. There are no indices or shared tickets.
export function seats(show){
  const d=show?.duet;
  if(d?.v===1)return d.seat?[d.seat]:[];
  return d?.v===2&&Array.isArray(d.seats)?d.seats:[];
}
export const seatFor=(show,id)=>seats(show).find(p=>p.id===id);
export function canInvite(show,panel=false){
  const d=show?.duet;
  if(!show?.host||show.muted||show.phase!=='live'||d?.full||![1,2].includes(d?.v))return false;
  if(!panel)return d.v===1&&!d.seat;
  return d.panelMax===3&&(d.v===1?!d.seat:Array.isArray(d.seats)&&d.seats.length<d.panelMax);
}

// A text presenter can submit only a host note or their own approved
// character segment. No general host bit is ever derived from this seat.
export function guestWriter(show,now){
  const seat=seatFor(show,show?.me);
  return !!(show?.phase==='live'&&!show.host&&!show.muted&&
    seat?.active&&seat.mine&&seat.id===show.me&&seat.ticket&&Date.parse(seat.until)>(now??Date.parse(show.now)));
}
export function mayWrite(show,original=show,now){
  if(!show||show.id!==original?.id||show.phase!=='live'||show.muted||
     show.owner!==original.owner||show.me!==original.me||show.scope!==original.scope)return false;
  if(show.host)return !!original.host;
  return guestWriter(show,now)&&guestWriter(original,now)&&show.duet.v===original.duet.v&&
    seatFor(show,show.me).ticket===seatFor(original,original.me).ticket;
}

// A crew entry is a private shortcut for a future invitation. Only the
// currently accepted, unexpired duet ticket above ever authorizes writing.
export const crewPairs=show=>show?.phase==='live'&&show.crew?.v===1&&Array.isArray(show.crew.pairs)?
  show.crew.pairs.filter(p=>p&&p.owner===show.owner&&(p.owner===show.me||p.id===show.me)&&
    p.key&&p.source&&p.name):[];
export function regulars(s){
  const me=s.me?.id;
  if(!me||s.show||s.target||!Array.isArray(s.lobby?.rooms))return [];
  return s.lobby.rooms.flatMap(room=>{
    if((s.room&&s.room!==room.id)||!Array.isArray(room.crew))return [];
    return room.crew.filter(p=>p?.agreed&&p.key&&p.name&&p.source&&
      (room.host?me===p.owner:me===p.id)).map(p=>({...p,room:room.id,group:room.name,host:room.host}));
  });
}
export function crewIntent(s,op,key){
  const show=s.show,me=s.me?.id;
  if(!key||!me||!['ask','keep','drop'].includes(op))return;
  if(show&&(show.phase!=='live'||show.me!==me||show.id!==s.target||show.crew?.v!==1))return;
  const fields=(source,partner,name,room,group,host,agreed)=>({
    request:{p_me:me,p_show:source,p_op:op,p_peer:partner,p_key:key},
    host,agreed,name,room,group,owner:host?me:show?.owner,
    programme:show?.title,current:show?.id
  });
  if(op==='ask'){
    const own=seatFor(show,me);
    if(show?.crew?.eligible&&own?.ticket===key&&guestWriter(show,s.time())){
      return fields(show.id,me,show.presenter,show.room,show.name,false,false);
    }
    return;
  }
  const p=(show?crewPairs(show):regulars(s)).find(v=>v.key===key);
  if(!p)return;
  if(!p.agreed){
    const seat=seatFor(show,p.id);
    if(!show||!seat?.active||!seat.ticket||show.id!==p.source||Date.parse(seat.until)<=s.time())return;
  }
  if(op==='keep'&&(!show?.host||p.agreed))return;
  return {...fields(p.source,p.id,p.name,show?.room??p.room,show?.name??p.group,show?.host??p.host,p.agreed),owner:p.owner};
}
export function crewCurrent(s,previous){
  const args=previous?.request;
  return !!args&&JSON.stringify(crewIntent(s,args.p_op,args.p_key))===JSON.stringify(previous);
}

// A shift is availability for one future broadcast. Only duet tickets
// authorize writing, including when this list is used to sort live offers.
export function shiftPairs(show,now=Date.parse(show?.now)){
  if(!show?.me||!show.owner||show.muted||show.host!==(show.owner===show.me)||
      !['planned','live'].includes(show.phase)||show.shifts?.v!==1||!Array.isArray(show.shifts.pairs))return [];
  const future=Date.parse(show.due)>now;
  return show.shifts.pairs.filter(p=>{
    if(!p?.id||!p.name||p.id===show.owner||(!show.host&&p.id!==show.me))return false;
    if(show.phase==='live')return p.stage==='ready'&&!p.key;
    if(p.stage==='closed')return show.host&&future&&!p.key;
    return !!p.key&&(p.stage==='ready'||(future&&(p.stage==='asked'||show.host&&p.stage==='free')));
  });
}
export const booked=pairs=>pairs.filter(p=>p.stage==='asked'||p.stage==='ready').length;
export function shiftIntent(s,op,key){
  const a=s.show;
  if(!key||!a||a.phase!=='planned'||a.id!==s.target||a.me!==s.me?.id||!Number.isFinite(Date.parse(a.due)))return;
  const pairs=shiftPairs(a,s.time()),p=pairs.find(p=>p.key===key);
  if(!p)return;
  if(a.host){
    if(op==='ask'?(p.stage!=='free'||booked(pairs)>=3):op!=='cancel'||!['asked','ready'].includes(p.stage))return;
  }else if(p.stage==='ready'?op!=='withdraw':p.stage!=='asked'||!['yes','no'].includes(op))return;
  return {request:{p_show:a.id,p_me:a.me,p_peer:p.id,p_op:op,p_key:key,p_due:a.due},
    owner:a.owner,host:a.host,room:a.room,group:a.name,title:a.title,stage:p.stage,name:p.name,scope:a.scope};
}
export function shiftCurrent(s,previous){
  const args=previous?.request;
  return !!args&&JSON.stringify(shiftIntent(s,args.p_op,args.p_key))===JSON.stringify(previous);
}

export const agendaFilters=['all','host','asked','ready'];
// Only hold opaque page positions across navigation. Re-open and recheck
// the full show with air_state before any reply or calendar operation.
export function readAgenda(result,me,filter){
  if(result.v!==1||result.me!==me||result.filter!==filter||!agendaFilters.includes(filter)||
    !Array.isArray(result.items)||result.items.length>12||typeof result.more!=='boolean'||
    result.more&&result.items.length!==12)throw fault('NET');
  const seen=new Set();
  const items=result.items.map(row=>{
    const {id,title,name,due,number,role,presenter,overlap}=row||{};
    if(![id,title,name,due,number,presenter].every(v=>typeof v==='string'&&v)||
       !Number.isFinite(Date.parse(due))||!/^[1-9][0-9]{0,18}$/.test(number)||
       !['asked','ready','host'].includes(role)||filter!=='all'&&role!==filter||
       typeof overlap!=='boolean'||seen.has(id))throw fault('NET');
    seen.add(id);
    return {id,title,name,due,number,role,presenter,overlap};
  });
  return {items,more:result.more};
}

// A pulse is a reason to re-read, never program data. The server's cursor
// describes a particular viewer's projection, including blocks and rejoins.
export class AirSession {
  constructor(L,current,notify) {
    this.busy=false;
    this.L=L;
    this.queue=new WakeQueue(()=>this.refresh().catch(()=>{}),()=>this.enabled&&this.alive);
    this.user=L.session()?.id;
    this.current=current;
    this.notify=notify;
    this.alive=true;
    this.enabled=false;
    this.epoch=0;
    this.pending=null;
    this.target=null;
    this.me=null;
    this.retry=0;
    this.reset();
  }
  reset() {
    ++this.epoch;
    this.show=null;
    this.lobby=null;
    this.appointments=null;
    this.reading=null;
    this.again=false;
    this.error=null;
    this.earlier=null;
    this.more=false;
    this.queue.clear();
  }
  check(epoch=this.epoch) {
    if (!this.alive || !this.current() || this.user!==this.L.session()?.id) {
      this.close();
      throw fault('AUTH');
    }
    if (!this.enabled || epoch!==this.epoch) throw fault('RETIRED');
  }
  close() {
    if (!this.alive) return;
    this.pause();
    this.alive=false;
    this.me=this.pending=this.target=this.agenda=null;
    this.notify('closed');
  }
  pause(){
    if (!this.enabled) return;
    this.enabled=false;
    this.off?.();
    this.off=null;
    this.reset();
    this.notify('paused');
  }
  resume(){
    if (!this.alive || this.enabled) return;
    this.enabled=true;
    this.notify('loading');
    if (this.me) this.watch();
    this.plan(0);
  }
  watch(){
    if (this.off) return;
    this.off=this.L.listen(topic=>{
      if (!this.enabled) return;
      if (topic==='fallback') this.poll=true;
      if (topic==='sync') this.poll=false;
      if (topic==='air_voice') return this.notify('voice');
      if (['air','sync','fallback','list','block','blocked','privacy','friends','room'].includes(topic)) this.plan(120);
    });
  }
  get timer(){return this.queue.handle;}
  plan(delay) {
    if (!this.enabled) return;
    if (this.reading) {this.again=true;return;}
    this.queue.plan(delay);
  }
  async call(name,args={}) {
    const epoch=this.epoch;
    this.check();
    try {
      const data=await this.L.rpc('air_'+name,args);
      this.check(epoch);
      if (!data || typeof data!=='object') throw fault('NET');
      return data;
    } catch (error) {
      this.check(epoch);
      if (error.code==='AUTH'||error.code==='LINK_AUTH') this.close();
      throw error;
    }
  }
  schedule(filter,move='start'){
    if(!agendaFilters.includes(filter)||this.target)throw fault('LINK_AIR_STALE');
    let stack=[];
    if(move==='start'){
      if(this.lobby?.agenda!==1&&!this.agenda)throw fault('LINK_AIR_STALE');
    }else{
      if(!this.appointments||this.agenda?.filter!==filter)throw fault('LINK_AIR_STALE');
      stack=this.agenda.stack.slice();
      if(move==='next'&&this.appointments.more){
        const {due,number}=this.appointments.items.at(-1);
        stack.push({due,number});
      }else if(move==='prev'&&stack.length)stack.pop();
      else throw fault('LINK_AIR_STALE');
    }
    return this.open(null,this.room,this.before,{filter,stack});
  }
  async open(id=null,room=null,before=null,agenda=null) {
    this.check();
    if (this.pending || this.busy) throw fault('PENDING');
    this.reset();
    this.target=id;
    this.room=room;
    this.before=before;
    this.agenda=agenda;
    this.notify('loading');
    return this.refresh();
  }
  // Approximate the server clock using half the round trip. Hold a monotonic
  // anchor so changing the device clock cannot replay earlier parts of a score.
  time() {
    return serverTime(this.anchor);
  }
  async refresh() {
    this.check();
    if (this.reading) { this.again=true;return this.reading; }
    this.queue.clear();
    const epoch=this.epoch;
    this.reading=Promise.resolve().then(async()=>{
      this.check(epoch);
      if (!this.me) {
        const gate=await this.L.ready(true);
        this.check(epoch);
        if (gate?.state!=='ok'||!gate.me?.id) throw fault(({signedOut:'LOGIN',notDeployed:'MISSING'})[gate?.state]||'NET');
        this.me={id:gate.me.id,name:gate.me.nickname};
        this.watch();
      }
      const at=performance.now();
      const after=this.agenda?.stack.at(-1);
      const result=this.target?await this.call('state',{p_show:this.target,p_known:this.show?.cursor||null}):
        this.agenda?await this.call('agenda',{p_me:this.me.id,p_filter:this.agenda.filter,
          p_due:after?.due??null,p_number:after?.number??null}):
        await this.call('list',{p_room:this.room||null,p_before:this.before||null});
      this.check(epoch);
      this.anchor=serverAnchor(Date.parse(result.now),at);
      if (!this.anchor) throw fault('NET');
      this.retry=0;
      const prior=this.error;
      this.error=null;
      if (this.agenda&&!this.target) {
        this.appointments=readAgenda(result,this.me.id,this.agenda.filter);
      } else if (!this.target) {
        if (!Array.isArray(result.shows)||!Array.isArray(result.rooms)) throw fault('NET');
        this.lobby=result;
      } else {
        if (result.id!==this.target) throw fault('NET');
        if (result.same) {
          if (!this.show || result.cursor!==this.show.cursor) throw fault('NET');
          this.notify(prior?'fresh':'heartbeat');
          return;
        }
        if (!Array.isArray(result.feed)||result.me!==this.me.id||!result.cursor) throw fault('NET');
        // Never merge two differently filtered pages. On an edit, erasure,
        // departure or revocation, drop previous history before rendering.
        this.earlier=null;
        this.more=result.more;
        this.show=result;
      }
      this.notify('fresh');
    }).catch(e=>{
      if (this.enabled&&epoch===this.epoch) {
        this.error=e;
        ++this.retry;
        if (denied(e)||this.target) this.show=this.earlier=null;
        this.lobby=this.appointments=null;
        if (denied(e)) this.pending=null;
        this.notify('fault',e);
      }
      throw e;
    }).finally(()=>{
      if (epoch!==this.epoch) return;
      this.reading=null;
      const again=this.again;
      this.again=false;
      if (denied(this.error) || ['MISSING','LOGIN'].includes(this.error?.code)) return;
      const now=this.time(),expiries=seats(this.show).map(p=>Date.parse(p.until));
      if(this.show?.phase==='planned'&&this.show.shifts&&Date.parse(this.show.due)>now)expiries.push(Date.parse(this.show.due));
      const due=Math.min(...expiries)-now;
      const normal=again?120:this.poll?3200:19000;
      const next=Number.isFinite(due)?Math.min(normal,Math.max(500,due+100)):normal;
      this.plan(this.retry?Math.min(30000,2000*2**Math.min(4,this.retry-1)):next);
    });
    return this.reading;
  }
  async older(){
    const old=this.show;
    if (!old || !this.more) return;
    const first=(this.earlier||old.feed)[0];
    if (!first) return;
    const r=await this.call('state',{p_show:old.id,p_before:first.seq});
    if (r.cursor!==old.cursor||this.show!==old) {this.plan(0);throw fault('LINK_AIR_STALE');}
    this.earlier=r.feed.concat(this.earlier||[]);
    this.more=r.more;
    this.notify('earlier');
  }
  async desk(op,peer,source=this.show,body={}){
    this.check();
    const live=this.show,seat=seatFor(source,peer),current=seatFor(live,peer);
    if(!source||!live||source.id!==live.id||source.me!==this.me?.id||live.phase!=='live'||
        ![1,2].includes(live.duet?.v)||live.muted||source.me!==live.me||source.owner!==live.owner)throw fault('LINK_AIR_DESK');
    const offer=op==='offer'||op==='panel';
    if(op!=='close'&&(source.scope!==live.scope||source.edition!==live.edition&&
        (offer||live.duet.v!==2||live.edition<source.edition||live.edition-source.edition>8)))throw fault('LINK_AIR_STALE');
    if(offer){
      if(!canInvite(live,op==='panel')||seat||current||live.duet.tried?.includes(peer)||
         !live.roster?.some(p=>p.id===peer&&!p.host&&!p.muted))throw fault('LINK_AIR_DESK');
    }else if(!seat?.ticket||current?.ticket!==seat.ticket||source.duet.v!==live.duet.v||
        !(live.host||current.mine&&peer===live.me)||!(Date.parse(current.until)>this.time())||
        (op==='accept'&&(!current.mine||current.active)))throw fault('LINK_AIR_DESK');
    if((op==='note'||op==='cast')&&!mayWrite(live,source,this.time()))throw fault('LINK_AIR_DESK');
    return this.send('duet',{p_show:source.id,p_me:source.me,p_peer:peer,p_op:op,
      p_body:body,p_ticket:seat?.ticket??null,p_edition:source.edition});
  }
  async mix(op,body,source,index){
    this.check();
    const current=this.show;
    if(!source||source.mix?.v!==1||current?.mix?.v!==1||source.id!==current.id||current.me!==this.me?.id||
       source.me!==current.me||source.scope!==current.scope||current.phase!=='live')throw fault('LINK_AIR_ACCESS');
    if(current.muted)throw fault('LINK_AIR_MUTED');
    if(op!=='ask'){
      if(!current.host||!source.host)throw fault('LINK_AIR_HOST');
      if(current.edition!==source.edition||index!==deckAt(current,this.time()).index){
        this.plan(0);throw fault('LINK_AIR_STALE');
      }
    }
    return this.send('mix',{p_show:source.id,p_me:current.me,p_op:op,p_body:body,
      p_edition:op==='ask'?null:source.edition,p_index:op==='ask'?null:index});
  }
  async submitPoll(op,body,source){
    this.check();
    const live=this.show,p=live?.poll,seen=source?.poll;
    if(!live||live.phase!=='live'||!source||source.id!==live.id||source.scope!==live.scope||
       live.me!==this.me?.id||source.me!==live.me||source.owner!==live.owner||
       source.host!==live.host||p?.v!==1||seen?.v!==1)throw fault('LINK_AIR_ACCESS');
    const vote=op==='vote';
    if(vote?live.host:!live.host)throw fault('LINK_AIR_HOST');
    if(live.muted&&!(vote&&body.choice===''))throw fault('LINK_AIR_MUTED');
    if(p.round!==seen.round||p.stage!==seen.stage||
        (vote?(p.change!==seen.change||p.stage!=='open'):source.edition!==live.edition)||
        (op==='append'&&(p.stage!=='closed'||p.queued||deckAt(live,this.time()).index!==body.index))){
      this.plan(0);
      throw fault('LINK_AIR_STALE');
    }
    return this.send('poll',{p_show:live.id,p_me:live.me,p_op:op,p_round:seen.round,
      p_edition:vote?null:source.edition,p_body:vote?{choice:body.choice,change:seen.change}:body});
  }
  async addPlaylist(tracks,source,index){
    this.check();
    const live=this.show;
    if(!source||!mayWrite(live,source)||!live.host||live.me!==live.owner||live.me!==this.me?.id||
       live.mix?.playlist!==1||source.mix?.playlist!==1)throw fault('LINK_AIR_HOST');
    const deck=deckAt(live,this.time());
    if(live.edition!==source.edition||deck.index!==index){
      this.plan(0);throw fault('LINK_AIR_STALE');
    }
    if(!Array.isArray(tracks)||!tracks.length||deck.queue.length+tracks.length>8||
       !tracks.every(k=>typeof k==='string'&&Object.hasOwn(trackNames,k)))throw fault('PLAYLIST_SIZE');
    return this.send('playlist',{p_show:live.id,p_me:live.me,p_scope:live.scope,
      p_edition:source.edition,p_index:index,p_body:{tracks}});
  }
  async broadcast(text,track,source,index){
    this.check();
    const live=this.show;
    if(!source||!mayWrite(live,source)||!live.host||live.me!==live.owner||live.me!==this.me?.id||
       live.mix?.script!==1||source.mix?.script!==1)throw fault('LINK_AIR_HOST');
    if(live.edition!==source.edition||track&&index!==deckAt(live,this.time()).index){
      this.plan(0);throw fault('LINK_AIR_STALE');
    }
    return this.send('script',{p_show:live.id,p_me:live.me,p_scope:live.scope,p_edition:source.edition,
      p_index:index,p_text:text,p_track:track});
  }
  async shift(plan){
    this.check();
    if(!shiftCurrent(this,plan))throw fault('LINK_AIR_SHIFT');
    return this.send('shift',plan.request);
  }
  async crew(plan){
    this.check();
    if(!crewCurrent(this,plan))throw fault('LINK_AIR_CREW');
    return this.send('crew',plan.request);
  }
  async change(act,body={},source=this.show){
    if (!source||source.id!==this.show?.id||source.scope!==this.show.scope) throw fault('LINK_AIR_STALE');
    if((act==='note'||act==='cast')&&!source.host)return this.desk(act,source.me,source,body);
    return this.send('action',{p_show:source.id,p_act:act,p_body:body,p_edition:controls.has(act)?source.edition:null});
  }
  send(name,args){
    this.check();
    if (this.pending || this.busy) throw fault('PENDING');
    this.pending={name,args:structuredClone({...args,p_nonce:uuid()})};
    return this.retrySend();
  }
  forget(){
    this.check();
    if (this.busy) throw fault('PENDING');
    this.pending=null;
    this.notify('receipt');
    this.plan(0);
  }
  async retrySend(){
    this.check();
    if (!this.pending || this.busy) throw fault('PENDING');
    const pending=this.pending;
    const {name,args}=pending;
    this.busy=true;
    let receipt;
    try {
      const ack=await this.call(name,args);
      if (!ack.id || !Number.isSafeInteger(ack.rev) || (args.p_show&&args.p_show!==ack.id)) throw fault('NET');
      receipt=ack;
      this.pending=null;
    } catch (e) {
      // A suspended frame may not know whether an acknowledgement was lost.
      // Never replay automatically or allocate a new ID on a manual retry.
      if (!this.alive) throw e;
      if (e.code?.startsWith('LINK_') || ['AUTH','MISSING'].includes(e.code)) this.pending=null;
      if (denied(e)) {this.show=this.earlier=null;this.error=e;this.notify('fault',e);}
      this.plan(0);
      throw e;
    } finally {
      this.busy=false;
      if (this.enabled) this.notify('receipt',receipt&&pending);
    }
    this.check();
    if (name==='create') await this.open(receipt.id).catch(()=>{});
    else {
      // Do not treat a failed projection read as a failed write.
      const prior=this.reading;
      if (prior) await prior.catch(()=>{});
      if (this.enabled&&(name==='crew'||this.target===args.p_show)) await this.refresh().catch(()=>{});
    }
    return receipt;
  }
}
