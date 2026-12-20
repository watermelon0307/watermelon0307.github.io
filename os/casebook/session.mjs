import {LinkRoom,id,fault} from '../shared/link-room.mjs';
export {fault,id};
const int=(v,min,max=Number.MAX_SAFE_INTEGER)=>Number.isSafeInteger(v)&&min<=v&&v<=max;
const text=v=>typeof v==='string';
const bool=v=>typeof v==='boolean';
const date=v=>text(v)&&Number.isFinite(Date.parse(v));
const seq=v=>text(v)&&/^[1-9]\d{0,18}$/.test(v);
const seat=v=>int(v,1,6);
const phases=['lobby','search','radio','solved'];
const actions=['create','join','leave','start','inspect','publish','code','ask','vote','unvote','close','decline','agree','withdraw'];
const verdicts=['','split','place','reason','both','solved'];
const cover=g=>id(g?.id)&&seq(g.seq)&&id(g.room)&&text(g.name)&&date(g.until)&&
  int(g.story,0,2)&&phases.includes(g.phase)&&int(g.rev,1)&&seat(g.players)&&
  [g.host,g.joined,g.group].every(bool)&&(!g.host||g.joined)&&(g.phase==='lobby'||g.joined&&g.players>=2);
const receipt=(r,args)=>r?.done===true&&(r.retired===true||
  id(r.id)&&int(r.rev,1)&&actions.includes(r.op)&&(!args?.p_game||r.id===args.p_game&&args.p_op===r.op));
const need=b=>{if(!b)throw fault('NET');};
export function takeLink(storage,user){
  try{
    const k='warmth.casebook.open',raw=storage.getItem(k);
    storage.removeItem(k);
    if(!raw||!user)return;
    const item=JSON.parse(raw),age=Date.now()-item.at;
    if(!(age>=0&&age<=90000)||item.user!==user)return;
    if(id(item.game))return {game:item.game};
    if(id(item.room))return {room:item.room};
    if(id(item.friend))return {friend:item.friend};
  }catch{}
}
function checkView(g,v){
  need(seat(v?.me)&&Array.isArray(v.roster)&&v.roster.length===g.players&&
    v.roster.every((p,i)=>seat(p?.seat)&&text(p.name)&&bool(p.approved)&&bool(p.voted)&&
      (!i||p.seat>v.roster[i-1].seat)&&(g.phase==='lobby'||p.seat===i+1)));
  const myself=v.roster.find(p=>p.seat===v.me);
  need(myself&&g.host===(v.me===1)&&bool(v.ai)&&v.ai===v.roster.every(p=>p.approved));
  const b=v.board;
  need(b?.story===g.story&&b.phase===g.phase&&Array.isArray(v.private)&&Array.isArray(b.evidence)&&
    Array.isArray(b.interviews)&&int(v.found,0,63)&&int(v.rounds,0)&&int(v.tries,0)&&verdicts.includes(v.result));
  const owned=i=>1+i%g.players===v.me,shown=new Set(),marks=new Set(),stamps=new Set();
  for(const list of [v.private,b.evidence]){
    need(list.length<=6);
    for(const e of list){
      need(int(e?.id,0,5)&&int(e.mark,0,9)&&int(e.stamp,0,5)&&v.found&(1<<e.id)&&
        (list!==v.private||owned(e.id))&&!shown.has(e.id)&&!marks.has(e.mark)&&!stamps.has(e.stamp));
      shown.add(e.id);marks.add(e.mark);stamps.add(e.stamp);
    }
  }
  for(let i=0;i<6;i++)if(owned(i)&&v.found&(1<<i))need(shown.has(i));
  const radio=['radio','solved'].includes(g.phase);
  need((g.phase!=='lobby'||v.found===0)&&(!radio||v.found===63)&&
    b.interviews.length<=(radio?12:0)&&b.interviews.every((q,i)=>
      int(q?.id,0,11)&&int(q.reply,0,2)&&(!i||q.id>b.interviews[i-1].id)));
  need(myself.voted?g.phase==='radio'&&int(v.ownVote,0,23):v.ownVote===undefined);
  need(g.phase==='solved'?v.result==='solved'&&int(v.solution?.site,0,7)&&int(v.solution.reason,0,2):
    v.solution===undefined&&v.result!=='solved');
}
export function merge(old,d,key){
  const g=d?.game;
  need(d?.v===1&&date(d.now)&&cover(g)&&g.id===key);
  if(old)need(old.game.id===key&&old.game.story===g.story&&g.rev>=old.game.rev&&phases.indexOf(g.phase)>=phases.indexOf(old.game.phase));
  if(!g.joined){
    need(!d.view&&!d.cursor&&!d.same&&(!old||!old.game.joined));
    return d;
  }
  need(text(d.cursor)&&/^[0-9a-f]{32}$/.test(d.cursor));
  if(d.same){
    need(!d.view&&old?.view&&old.cursor===d.cursor&&old.game.rev===g.rev&&old.game.phase===g.phase);
    checkView(g,old.view);
    return {...d,same:undefined,view:old.view};
  }
  checkView(g,d.view);
  return d;
}
const log=x=>int(x?.rev,1)&&date(x.at)&&seat(x.seat)&&actions.includes(x.op)&&
  !['decline','agree','withdraw'].includes(x.op)&&(x.item==null||int(x.item,0,11));
function page(d,check,size){
  need(d?.v===1&&bool(d.more)&&Array.isArray(d.items)&&d.items.length<=size&&d.items.every(check)&&(!d.more||d.items.length===size));
  return {more:d.more,items:d.items};
}
export class Cases extends LinkRoom {
  constructor(link,current,notify,storage){
    super(link,current,notify,storage,{topic:'casebook',key:'warmth.casebook.receipt',
      code:'LINK_CASE',actor:'p_actor',done:'done',private:true,receipt});
  }
  async peers(){
    const p=await this.rpc('peers');
    need(p.v===1&&Array.isArray(p.people)&&Array.isArray(p.rooms));
    const valid=x=>id(x?.id)&&x.id!==this.me&&text(x.name);
    return [...p.people.filter(valid).map(x=>({id:x.id,kind:'direct',name:x.remark||x.name,original:x.name})),
      ...p.rooms.filter(valid).map(x=>({id:x.id,kind:'group',name:x.name}))];
  }
  async pull(){
    const t=this.target,n=this.epoch,old=this.data;
    if(!t.id){
      const d=await this.rpc('list',{p_solved:!!t.solved,p_before:t.before??null});
      this.guard(n);
      this.data=page(d,cover,20);
      return this.error||!old||JSON.stringify(old)!==JSON.stringify(this.data);
    }
    const r=await this.rpc('state',{p_game:t.id,p_cursor:old?.cursor??null});
    this.guard(n);
    const d=merge(old,r,t.id);
    if(t.history){
      if(d.game.phase!=='solved')throw fault('LINK_CASE_ACCESS');
      if(!this.log){
        const l=await this.rpc('history',{p_game:t.id,p_before:t.before??null});
        this.guard(n);this.log=page(l,log,32);
      }
    }
    this.data=d;
    return this.error||!old||old.cursor!==d.cursor||JSON.stringify(old.game)!==JSON.stringify(d.game);
  }
  valid(doc){
    this.guard();
    if(!doc?.game?.id||this.error||this.target?.id!==doc.game.id||this.data?.game?.rev!==doc.game.rev||
      doc.cursor!==this.data?.cursor)throw fault('LINK_CASE_CHANGED');
  }
  async verify(doc){
    this.valid(doc);
    try{
      const r=await this.rpc('state',{p_game:doc.game.id,p_cursor:doc.cursor});
      this.valid(doc);
      if(!r.same||!merge(doc,r,doc.game.id).view)throw fault('LINK_CASE_CHANGED');
    }catch(e){
      if(this.denied(e)&&this.active())this.revoke();
      else this.wake(0);
      throw e;
    }
  }
  async act(doc,op,value=null){
    const withdraw=op==='withdraw';
    const check=()=>{
      if(withdraw&&doc.game.id===this.data?.game?.id&&this.data.view?.roster.some(
        p=>p.seat===this.data.view.me&&p.approved))return;
      this.valid(doc);
    };
    check();
    return this.send('act',{p_game:doc.game.id,p_rev:doc.game.rev,p_op:op,p_value:value==null?null:String(value)},check);
  }
}
