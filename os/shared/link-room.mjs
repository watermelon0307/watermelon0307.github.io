// Shared RPC/lease lifecycle for private Link sessions. Presence and push
// only invalidate a view. A lost write is checked by its nonce, never
// repeated on open. Each feature verifies its own server projection.
import {WakeQueue} from '../shared/live.mjs';
import {uuid} from '../shared/uuid.mjs';
export const fault=code=>Object.assign(new Error(code),{code});
export const id=x=>typeof x==='string'&&/^[a-f\d]{8}-(?:[a-f\d]{4}-){3}[a-f\d]{12}$/i.test(x);
const lost=e=>!e.code||['HTTP','NET','RETIRED'].includes(e.code);

export class LinkRoom{
  constructor(link,current,notify,storage,adapter){
    this.adapter=adapter;
    this.L=link;this.current=current;this.notify=notify;this.storage=storage;
    this.user=link.session()?.id;this.alive=true;this.enabled=false;
    this.epoch=0;this.me=this.target=this.pending=null;this.writing=false;
    this.queue=new WakeQueue(()=>this.refresh().catch(()=>{}),()=>this.active()&&this.me&&this.target);
    this.reset();
  }
  active(){
    return this.alive&&this.enabled&&this.current()&&this.user===this.L.session()?.id;
  }
  guard(n=this.epoch){
    if(!this.alive||!this.current()||this.user!==this.L.session()?.id){this.close();throw fault('AUTH');}
    if(n!==this.epoch||!this.enabled)throw fault('RETIRED');
  }
  reset(){
    this.epoch++;this.queue.clear();
    this.data=this.log=this.error=this.reading=null;
    this.again=false;this.failures=0;
  }
  pause(){
    if(!this.enabled)return;
    if(this.adapter.private&&this.pending)this.pending={nonce:this.pending.nonce};
    this.enabled=false;this.off?.();this.off=null;this.reset();
  }
  resume(){
    if(!this.alive||this.enabled)return;
    this.enabled=true;this.guard();
    this.watch();this.wake(0);
  }
  close(){
    if(!this.alive)return;
    this.alive=false;this.pause();this.forget();
    this.me=this.target=null;this.notify('closed');
  }
  watch(){
    if(this.off||!this.me||!this.target||!this.active())return;
    this.off=this.L.listen(topic=>{
      if(topic==='fallback')this.poll=true;
      if(topic==='sync')this.poll=false;
      if([this.adapter.topic,'list','room','sync','fallback','friends','privacy','blocked','block'].includes(topic))
        this.wake(topic===this.adapter.topic?50:180);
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
    if(ready?.state!=='ok'||!id(ready.me?.id))throw fault(({signedOut:'LOGIN',notDeployed:'MISSING'})[ready?.state]||'NET');
    if(this.L.protectedMode?.()){await this.L.protect();this.guard(n);}
    this.me=ready.me.id;
    try{
      const r=JSON.parse(this.storage?.getItem(this.adapter.key)||'null'),age=Date.now()-r?.at;
      if(r?.me===this.me&&id(r.nonce)&&age>=0&&age<86400000)this.pending={nonce:r.nonce};
    }catch{}
    this.watch();
  }
  async rpc(method,args={}){
    const n=this.epoch;
    this.guard(n);
    if(!this.me)throw fault('LOGIN');
    try{
      const r=await this.L.rpc(this.adapter.topic+'_'+method,args);
      this.guard(n);
      if(!r||typeof r!=='object')throw fault('NET');
      return r;
    }catch(e){
      this.guard(n);
      if(['AUTH','LINK_AUTH'].includes(e.code))this.close();
      throw e;
    }
  }
  denied(e){
    return [this.adapter.code+'_ACCESS','LINK_AUTH','AUTH','LINK_NO_PROFILE','LINK_FORBIDDEN'].includes(e?.code);
  }
  async open(t){
    this.guard();
    if(this.writing)throw fault('PENDING');
    if(t?.id&&!id(t.id))throw fault(this.adapter.code+'_INPUT');
    this.off?.();this.off=null;this.reset();this.target=t;
    this.watch();this.notify('loading');
    if(t)await this.refresh();
  }
  async refresh(){
    this.guard();
    if(!this.target||!this.me)return;
    if(this.writing){this.again=true;return;}
    if(this.reading){this.again=true;return this.reading;}
    this.queue.clear();
    const n=this.epoch;
    this.reading=this.pull().then(changed=>{
      this.guard(n);this.failures=0;this.error=null;
      if(changed)this.notify('state');
    }).catch(e=>{
      if(n!==this.epoch)throw e;
      this.failures=Math.min(this.failures+1,5);
      this.data=this.log=null;this.error=e;
      if(this.denied(e))this.revoke();
      else this.notify('error');
      throw e;
    }).finally(()=>{
      if(n!==this.epoch)return;
      this.reading=null;
      if(!this.error||!this.denied(this.error))this.wake(this.again?80:this.failures?1000*2**this.failures:this.poll?5000:17000);
      this.again=false;
    });
    return this.reading;
  }
  revoke(){
    this.reset();this.error=fault(this.adapter.code+'_ACCESS');
    this.forget();this.notify('revoked');
  }
  forget(){
    try{
      const last=JSON.parse(this.storage?.getItem(this.adapter.key)||'null');
      if(last&&last.nonce===this.pending?.nonce)this.storage.removeItem(this.adapter.key);
    }catch{}
    this.pending=null;
  }
  async lookup(){
    this.guard();
    const p=this.pending;
    if(!p||this.writing)throw fault('PENDING');
    const out=await this.rpc('lookup',{p_nonce:p.nonce});
    if(this.pending!==p||this.writing)throw fault('RETIRED');
    if(out[this.adapter.done]===false)return null;
    if(!this.adapter.receipt(out,p.args,false))throw fault('NET');
    this.forget();return out;
  }
  async send(method,args,check){
    this.guard();
    if(this.pending||this.writing)throw fault('PENDING');
    if(!this.me||this.error)throw fault('NET');
    const nonce=uuid();
    this.pending={method,nonce,check,args:{...JSON.parse(JSON.stringify(args)),[this.adapter.actor]:this.me,p_nonce:nonce,p_confirm:true}};
    return this.commit();
  }
  async retry(){
    const ack=await this.lookup();
    if(ack)return ack;
    if(!this.pending?.args)throw fault('NO_RECEIPT');
    return this.commit();
  }
  async commit(){
    this.guard();
    const n=this.epoch,p=this.pending;
    if(!p||!p.args||this.writing)throw fault('PENDING');
    this.writing=true;
    let sent=false;
    try{
      if(this.reading)await this.reading;
      this.guard(n);
      if(p.check)await p.check();
      this.guard(n);
      if(this.pending!==p)throw fault('RETIRED');
      try{this.storage?.setItem(this.adapter.key,JSON.stringify({nonce:p.nonce,me:this.me,at:Date.now()}));}catch{}
      sent=true;
      const result=await this.rpc(p.method,p.args);
      this.guard(n);
      if(!this.adapter.receipt(result,p.args,true))throw fault('NET');
      this.forget();return result;
    }catch(e){
      if(this.pending===p&&(!sent||!lost(e)))this.forget();
      if(this.denied(e)&&this.active()&&this.target?.id)this.revoke();
      throw e;
    }finally{
      this.writing=false;this.wake(80);
    }
  }
}
