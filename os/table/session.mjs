import {uuid} from '../shared/uuid.mjs';
export {uuid};
// The server is the only source of revisions, turn order, projections and rolls.
// There is at most one uncertain command per frame. Never manufacture a new
// nonce on retry, merge a GM view into public state, or optimistically roll.
export function fault(code) { return Object.assign(new Error(code),{code}); }
export class TableSession {
  constructor(link, notify, current=()=>true) {
    this.L=link;
    this.notify=notify;
    this.current=current;
    this.user=link.session()?.id;
    this.alive=true;
    this.enabled=false;
    this.generation=0;
    this.game=null;
    this.list=[];
    this.before=null;
    this.events=[];
    this.pending=null;
    this.busy=false;
    this.retry=0;
  }
  check(epoch=this.generation) {
    if (!this.alive || !this.current() || this.user!==this.L.session()?.id) {
      this.close();
      throw fault('AUTH');
    }
    if (epoch!==this.generation) throw fault('RETIRED');
  }
  clearPlan() {
    // A cancelled handle must not win the earliest-due check in a new room.
    clearTimeout(this.timer);
    this.timer=null;
    this.due=0;
  }
  reset() {
    this.generation++;
    this.game=null;
    this.list=[];
    this.before=null;
    this.events=[];
    this.more=false;
    this.first=null;
    this.stale=false;
    this.refreshing=null;
    this.queued=false;
    this.clearPlan();
    this.notify('reset');
  }
  close() {
    if (!this.alive) return;
    this.alive=false;
    this.pause();
    this.me=null;
    this.pending=null;
    this.reset();
    this.notify('closed');
  }
  pause() {
    this.enabled=false;
    this.unsubscribe?.();
    this.unsubscribe=null;
    this.clearPlan();
    this.notify('suspend');
  }
  resume() {
    if (!this.alive || this.enabled) return;
    this.enabled=true;
    this.watch();
    if (this.me) this.plan(0);
  }
  watch() {
    if (!this.enabled || !this.me || this.unsubscribe) return;
    this.unsubscribe=this.L.listen(topic=>{
      if (!this.enabled || !this.me) return;
      if (topic==='table_voice') { this.notify('voice'); return; }
      if (topic==='fallback') this.polling=true;
      if (topic==='sync') this.polling=false;
      if (['table','sync','fallback','list','blocked','block','privacy','friends'].includes(topic)) {
        this.plan(topic==='sync'?0:170,true);
      }
    });
  }
  plan(delay,earliest=false) {
    if (!this.enabled || !this.me || !this.alive) return;
    const due=Date.now()+delay;
    if (earliest && this.timer && this.due<=due) return;
    this.clearPlan();
    this.due=due;
    this.timer=setTimeout(()=>{
      this.timer=null;
      this.refresh().catch(()=>{}); // refresh publishes errors to the host
    },delay);
  }
  async call(name, args={}) {
    const epoch=this.generation;
    this.check(epoch);
    if (!this.enabled) throw fault('RETIRED');
    let data;
    try {
      data=await this.L.rpc('table_'+name,args);
    } catch (err) {
      this.check(epoch);
      if (err.code==='AUTH') this.close();
      throw err;
    }
    this.check(epoch);
    if (!data) throw fault('NET');
    return data;
  }
  async connect() {
    this.check();
    if (!this.enabled) return;
    const epoch=this.generation, res=await this.L.ready(true);
    this.check(epoch);
    if (res?.state!=='ok' || !res.me?.id) throw fault(({signedOut:'LOGIN',notDeployed:'MISSING'})[res?.state]||'NET');
    this.me={id:res.me.id,name:res.me.nickname};
    try { await this.refresh(true); }
    catch (err) {
      this.me=null;
      this.clearPlan();
      throw err;
    }
    this.watch();
  }
  async open(gameId=null) {
    this.check();
    this.reset();
    this.target=gameId;
    this.notify('opening');
    await this.refresh(true);
  }
  async older() {
    if (this.game) {
      const items=await this.call('history',{p_game:this.game.game,p_before:this.events[0]?.rev||null});
      this.merge(items.history);
      this.more=items.history.length===32;
    } else if (!this.target && this.before) {
      const cursor=this.before;
      const page=await this.call('lobby',{p_before:cursor});
      if (cursor!==this.before) return;
      this.list.push(...page.games.filter(item=>!this.list.some(prev=>prev.game===item.game)));
      this.before=page.before;
    }
    this.notify('older');
  }
  merge(events) {
    const index=new Map([...this.events,...events].map(e=>[e.rev,e]));
    this.events=Array.from(index.values()).sort((a,b)=>a.rev-b.rev);
  }
  async refresh(force=false) {
    if (!this.me || !this.enabled) return;
    this.check();
    if (this.refreshing) {
      this.queued=true;
      if (!force) return this.refreshing;
      const epoch=this.generation;
      await this.refreshing.catch(()=>{});
      this.check(epoch);
      return this.refresh(true);
    }
    const epoch=this.generation;
    const request=this.read(force);
    this.refreshing=request;
    try {
      await request;
      this.check(epoch);
      this.retry=0;
      if (this.stale) { this.stale=false; this.notify('online'); }
    } catch (err) {
      if (epoch!==this.generation || !this.alive) throw err;
      if (this.target && err.code==='LINK_TABLE_ACCESS') {
        this.reset();
        this.pending=null;
        this.target=null;
        this.queued=true;
        this.notify('revoked',err);
      } else {
        this.stale=true;
        this.retry=Math.min(this.retry+1,5);
        this.notify('stale',err);
      }
      throw err;
    } finally {
      if (this.refreshing===request) this.refreshing=null;
      if (epoch===this.generation || this.queued) {
        const normal=this.game?(this.polling?3800:13500):(this.polling?12000:32000);
        this.plan(this.queued?250:this.retry?Math.min(60000,1600*2**this.retry):normal,true);
        this.queued=false;
      }
    }
  }
  async read(force) {
    if (!this.target) {
      const data=await this.call('lobby');
      if (!Array.isArray(data.games) || data.v!==1) throw fault('MISSING');
      // Do not leave inaccessible rows from older pages on screen.
      if (force || JSON.stringify(this.first)!==JSON.stringify(data.games)) {
        this.first=data.games;
        this.list=[...data.games];
        this.before=data.before;
        this.notify('lobby');
      }
      return;
    }
    const before=this.game;
    const next=await this.call('state',{p_game:this.target,p_known:force?null:before?.rev??null});
    if (next.game!==this.target || !Number.isSafeInteger(next.rev)) throw fault('NET');
    if (before && next.rev<before.rev) return;
    if (next.same && before) {
      if (next.readyAI!==before.readyAI) {
        before.readyAI=next.readyAI;
        this.notify('state');
      }
      return;
    }
    if (!before || next.history[0]?.rev>before.rev+1) {
      this.events=[];
      this.more=next.history.length===32;
    }
    this.merge(next.history);
    this.game=next;
    this.notify('state',before);
  }
  async create(title,rules,story) {
    return this.send('create',{p_title:title,p_rules:rules,p_story:story});
  }
  async change(action,body={},game=this.game) {
    if (!game) throw fault('RETIRED');
    return this.send('change',{p_game:game.game,p_rev:game.rev,p_action:action,p_body:body});
  }
  send(name,args) {
    if (this.pending || this.busy) throw fault('PENDING');
    this.pending={name,args:{...args,p_nonce:uuid()}};
    return this.retryCommand();
  }
  stopRetry() {
    this.check();
    if (!this.pending || this.busy) throw fault('PENDING');
    // This forgets a local retry only. It never implies server rollback.
    this.pending=null;
    this.notify('receipt',null);
    this.plan(0);
  }
  async retryCommand() {
    this.check();
    if (!this.pending || this.busy) throw fault('PENDING');
    const command=this.pending;
    const {name,args}=command;
    this.busy=true;
    let result;
    try {
      result=await this.call(name,args);
      this.pending=null;
    } catch (err) {
      if (err.code?.startsWith('LINK_') || ['AUTH','MISSING','RETIRED'].includes(err.code)) {
        this.pending=null;
        if (this.alive) this.plan(0);
      }
      throw err;
    } finally {
      this.busy=false;
      if (this.alive) this.notify('receipt',result?command:null);
    }
    this.check();
    // A failure to fetch the new projection is not a failed command.
    if (name==='create'||args.p_action==='join') await this.open(result.game).catch(()=>{});
    else if (args.p_action==='leave' && this.target) await this.open().catch(()=>{});
    else await this.refresh(true).catch(()=>{});
    return result;
  }
}
