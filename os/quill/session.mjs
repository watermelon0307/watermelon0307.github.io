// The local browser owns a draft, never a shared revision.
import {LinkRoom,id,fault} from '../shared/link-room.mjs';
import {checkShelf} from './tape.mjs';
export {id,fault};
const seq=x=>typeof x==='string'&&/^[1-9]\d{0,18}$/.test(x);
const int=n=>Number.isSafeInteger(n)&&n>0;
const receipt=x=>id(x?.id)&&int(x.tick)&&int(x.revision);
const cover=x=>receipt(x)&&seq(x.seq)&&typeof x.host==='boolean'&&typeof x.peer==='string'
  &&typeof x.title==='string'&&['text','stage'].includes(x.kind)
  &&['offer','open','expired','declined','closed'].includes(x.phase)&&Number.isFinite(Date.parse(x.at));
const change=x=>seq(x?.id)&&typeof x.mine==='boolean'&&typeof x.conflict==='boolean'&&int(x.base)&&
  typeof x.before==='string'&&typeof x.after==='string'&&typeof x.path==='string'&&
  ['pending','withdrawn','accepted','rejected'].includes(x.state)&&Number.isFinite(Date.parse(x.at));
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

export class Quill extends LinkRoom{
  constructor(link,current,notify,storage){
    super(link,current,notify,storage,{
      topic:'studio',key:'warmth.quill.receipt',code:'LINK_STUDIO',actor:'p_me',done:'received',
      receipt:(out,args,write)=>receipt(out)&&(!args?.p_id||out.id===args.p_id)&&
        (write?typeof out.duplicate==='boolean':out.received===true)
    });
  }
  async commit(){
    const pending=this.pending;
    try{return await super.commit();}
    finally{
      // Look up an uncertain receipt without retaining a media upload or
      // reissuing a cut-list mutation after the shared panel has closed.
      if(['sample','cut'].includes(pending?.method)&&pending===this.pending)this.pending={nonce:pending.nonce};
    }
  }
  pause(){
    // The receipt number can survive suspension. The media must not.
    if(['sample','cut'].includes(this.pending?.method))this.pending={nonce:this.pending.nonce};
    super.pause();
  }
  async peers(){
    const p=await this.rpc('peers');
    if(p.v!==1||!Array.isArray(p.people))throw fault('NET');
    return p.people.filter(x=>id(x?.id)&&x.id!==this.me&&typeof x.name==='string');
  }
  async pull(){
    const t=this.target,n=this.epoch,old=this.data;
    if(!t.id){
      const result=await this.rpc('list',{p_filter:t.filter,p_before:t.before??null});
      this.guard(n);
      this.data=pageOf(result,cover);
    }else{
      const requested=performance.now();
      const r=await this.rpc('state',{p_id:t.id,p_known:old?.body?old.tick:null});
      this.guard(n);
      const d=merge(old,r,t.id);
      if(d.phase==='open'&&r.samples?.v===1) {
        const info=checkShelf(r.samples);
        d.samples=info;
        d.due=info.until?requested+Math.max(0,Date.parse(info.until)-Date.parse(info.now)):null;
      }else {delete d.samples;delete d.due;}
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
      // A privacy setting can invalidate a cut without changing the
      // manuscript tick. Only a mounted co-editing panel checks its grant.
      await this.onProjection?.(d);
    }
    return this.error||!old||(t.id?old.tick!==this.data.tick||old.phase!==this.data.phase||
      old.peer!==this.data.peer||old.remark!==this.data.remark||old.samples?.until!==this.data.samples?.until||
      old.samples?.mode!==this.data.samples?.mode:JSON.stringify(old)!==JSON.stringify(this.data));
  }
  async verify(doc){
    if(this.target?.id!==doc.id||this.error||this.data?.digest!==doc.digest)throw fault('LINK_STUDIO_CHANGED');
    try{
      const r=await this.rpc('state',{p_id:doc.id,p_known:doc.tick});
      if(!r.same||merge(doc,r,doc.id).phase!=='open')throw fault('LINK_STUDIO_CHANGED');
    }catch(e){
      if(this.denied(e)&&this.active())this.revoke();
      else this.wake(0);
      throw e;
    }
  }
}
