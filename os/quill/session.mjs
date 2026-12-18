// The local browser owns a draft, never a shared revision. Realtime
// signals are invalidations. Every projection needs a fresh grant on return.
import {WakeQueue} from '../shared/live.mjs';
import {uuid} from '../shared/uuid.mjs';
export const fault=code=>Object.assign(new Error(code),{code});
export const id=x=>typeof x==='string'&&/^[a-f\d]{8}-(?:[a-f\d]{4}-){3}[a-f\d]{12}$/i.test(x);
const seq=x=>typeof x==='string'&&/^[1-9]\d{0,18}$/.test(x);
const int=n=>Number.isSafeInteger(n)&&n>0;
const receipt=x=>id(x?.id)&&int(x.tick)&&int(x.revision);
const cover=x=>receipt(x)&&seq(x.seq)&&typeof x.host==='boolean'&&typeof x.peer==='string'
  &&typeof x.title==='string'&&['text','stage'].includes(x.kind)
  &&['offer','open','expired','declined','closed'].includes(x.phase)&&Number.isFinite(Date.parse(x.at));
const change=x=>seq(x?.id)&&typeof x.mine==='boolean'&&typeof x.conflict==='boolean'&&int(x.base)&&
  typeof x.before==='string'&&typeof x.after==='string'&&typeof x.path==='string'&&
  ['pending','withdrawn','accepted','rejected'].includes(x.state)&&Number.isFinite(Date.parse(x.at));
const lost=e=>!e.code||['HTTP','NET','RETIRED'].includes(e.code);
const denial=e=>['LINK_STUDIO_ACCESS','LINK_AUTH','AUTH','LINK_NO_PROFILE','LINK_FORBIDDEN'].includes(e.code);
const pendingKey='warmth.quill.receipt';
export function takeLink(storage,user,owner){
  try{
    const k='warmth.quill.open',raw=storage.getItem(k);
    storage.removeItem(k);
    if(!raw)return;
    const item=JSON.parse(raw),age=Date.now()-item.at;
    if(!(age>=0&&age<=90000))return;
    if(owner&&item.owner===owner&&typeof item.file==='string'&&/^[\w-]{12,64}$/.test(item.file))return {file:item.file};
    if(!user||item.user!==user)return;
    if(id(item.desk))return {desk:item.desk};
    if(id(item.friend))return {friend:item.friend};
  }catch{}
}
function pageOf(d,check){
  if(!Array.isArray(d.items)||d.items.length>20||!d.items.every(check)||d.next!=null&&!seq(d.next))throw fault('NET');
  return d;
}
export function merge(old,d,key){
  if(!cover(d)||d.id!==key||old&&(old.id!==d.id||d.tick<old.tick||d.revision<old.revision))throw fault('NET');
  if(d.phase!=='open'){
    if(d.body||d.changes||d.digest||d.same||d.title&&(!d.host||d.phase!=='offer'))throw fault('NET');
    return d;
  }
  if(d.same){
    if(!old?.body||old.phase!=='open'||old.tick!==d.tick||old.revision!==d.revision||d.body||d.digest||d.changes)
      throw fault('NET');
    return {...old,...d,same:undefined};
  }
  if(!d.body||!/^[a-f0-9]{64}$/.test(d.digest)||!Array.isArray(d.changes)||d.changes.length>24||
    !d.changes.every(c=>change(c)&&c.state==='pending'))throw fault('NET');
  return d;
}

export class Quill{
  constructor(link,current,notify,storage){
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
      if(['studio','list','room','sync','fallback','friends','privacy','blocked','block'].includes(topic))
        this.wake(topic==='studio'?50:180);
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
      const r=JSON.parse(this.storage?.getItem(pendingKey)||'null'),age=Date.now()-r?.at;
      if(r?.me===this.me&&id(r.nonce)&&age>=0&&age<86400000)this.pending={nonce:r.nonce};
    }catch{}
    this.watch();
  }
  async rpc(method,args={}){
    const n=this.epoch;
    this.guard(n);
    if(!this.me)throw fault('LOGIN');
    try{
      const r=await this.L.rpc('studio_'+method,args);
      this.guard(n);
      if(!r||typeof r!=='object')throw fault('NET');
      return r;
    }catch(e){
      this.guard(n);
      if(['AUTH','LINK_AUTH'].includes(e.code))this.close();
      throw e;
    }
  }
  async peers(){
    const p=await this.rpc('peers');
    if(p.v!==1||!Array.isArray(p.people))throw fault('NET');
    return p.people.filter(x=>id(x?.id)&&x.id!==this.me&&typeof x.name==='string');
  }
  async open(t){
    this.guard();
    if(this.writing)throw fault('PENDING');
    if(t?.id&&!id(t.id))throw fault('LINK_STUDIO_INPUT');
    this.off?.();this.off=null;this.reset();this.target=t;
    this.watch();this.notify('loading');
    if(t)await this.refresh();
  }
  async pull(){
    const t=this.target,n=this.epoch,old=this.data;
    if(!t.id){
      const result=await this.rpc('list',{p_filter:t.filter,p_before:t.before??null});
      this.guard(n);
      this.data=pageOf(result,cover);
    }else{
      const r=await this.rpc('state',{p_id:t.id,p_known:old?.body?old.tick:null});
      this.guard(n);
      const d=merge(old,r,t.id);
      let log=null;
      if(d.phase==='open'&&t.history){
        if(this.log?.tick===d.tick)log=this.log;
        else{
          const list=await this.rpc('history',{p_id:t.id,p_before:t.before??null});
          this.guard(n);
          if(list.id!==d.id||list.tick!==d.tick)throw fault('LINK_STUDIO_CHANGED');
          log=pageOf(list,change);
        }
      }
      this.data=d;this.log=log;
    }
    return this.error||!old||(t.id?old.tick!==this.data.tick||old.phase!==this.data.phase||
      old.peer!==this.data.peer||old.remark!==this.data.remark:JSON.stringify(old)!==JSON.stringify(this.data));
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
      if(denial(e))this.revoke();
      else this.notify('error');
      throw e;
    }).finally(()=>{
      if(n!==this.epoch)return;
      this.reading=null;
      if(!this.error||!denial(this.error))this.wake(this.again?80:this.failures?1000*2**this.failures:this.poll?5000:17000);
      this.again=false;
    });
    return this.reading;
  }
  revoke(){
    this.reset();this.error=fault('LINK_STUDIO_ACCESS');
    this.forget();this.notify('revoked');
  }
  async verify(doc){
    if(this.target?.id!==doc.id||this.error||this.data?.digest!==doc.digest)throw fault('LINK_STUDIO_CHANGED');
    try{
      const r=await this.rpc('state',{p_id:doc.id,p_known:doc.tick});
      if(!r.same||merge(doc,r,doc.id).phase!=='open')throw fault('LINK_STUDIO_CHANGED');
    }catch(e){
      if(denial(e)&&this.active())this.revoke();
      else this.wake(0);
      throw e;
    }
  }
  forget(){
    try{
      const last=JSON.parse(this.storage?.getItem(pendingKey)||'null');
      if(last&&last.nonce===this.pending?.nonce)this.storage.removeItem(pendingKey);
    }catch{}
    this.pending=null;
  }
  async lookup(){
    this.guard();
    const p=this.pending;
    if(!p||this.writing)throw fault('PENDING');
    const out=await this.rpc('lookup',{p_nonce:p.nonce});
    if(this.pending!==p||this.writing)throw fault('RETIRED');
    if(out.received===false)return null;
    if(!out.received||!receipt(out)||p.args?.p_id&&out.id!==p.args.p_id)throw fault('NET');
    this.forget();return out;
  }
  async send(method,args,check){
    this.guard();
    if(this.pending||this.writing)throw fault('PENDING');
    if(!this.me||this.error)throw fault('NET');
    const nonce=uuid();
    this.pending={method,nonce,check,args:{...JSON.parse(JSON.stringify(args)),p_me:this.me,p_nonce:nonce,p_confirm:true}};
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
      try{this.storage?.setItem(pendingKey,JSON.stringify({nonce:p.nonce,me:this.me,at:Date.now()}));}catch{}
      sent=true;
      const result=await this.rpc(p.method,p.args);
      this.guard(n);
      if(!receipt(result)||typeof result.duplicate!=='boolean'||p.args.p_id&&result.id!==p.args.p_id)throw fault('NET');
      this.forget();return result;
    }catch(e){
      if(this.pending===p&&(!sent||!lost(e)))this.forget();
      if(denial(e)&&this.active()&&this.target?.id)this.revoke();
      throw e;
    }finally{
      this.writing=false;this.wake(80);
    }
  }
}
