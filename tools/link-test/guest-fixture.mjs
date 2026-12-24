// Disposable event loop for lifecycle tests. No real accounts or services.
import vm from 'node:vm';
import {readFileSync} from 'node:fs';
export const script=name=>readFileSync(new URL('../../os/'+name+'.js',import.meta.url),'utf8');
export const checkpoint=()=>new Promise(resolve=>setImmediate(resolve));
export function deferred(){
  let resolve;
  const promise=new Promise(ok=>resolve=ok);
  return {promise,resolve};
}
export const response=(body,status=200)=>({ok:status>=200&&status<300,status,text:async()=>JSON.stringify(body)});
export function sandbox(){
  let now=1_000_000,last=0;
  const tasks=new Map(),state=new Map(),events=[];
  class LocalDate extends Date{static now(){return now;}}
  class Detail extends Event{constructor(type,{detail}={}){super(type);this.detail=detail;}}
  const doc=new EventTarget(),eventsForWindow=new EventTarget();
  const win={
    console,CustomEvent:Detail,Event,AbortController,AbortSignal,Date:LocalDate,DOMException,
    navigator:{},location:{origin:'https://app.invalid'},document:doc,
    localStorage:{
      get length(){return state.size;},key:i=>[...state.keys()][i],
      getItem:k=>state.get(k)??null,removeItem:k=>state.delete(k),setItem:(k,v)=>state.set(k,String(v))
    },
    setTimeout:(fn,delay=0)=>{const id=++last;tasks.set(id,{fn,at:now+Math.max(0,Number(delay)||0)});return id;},
    clearTimeout:id=>tasks.delete(id),
    addEventListener:eventsForWindow.addEventListener.bind(eventsForWindow),
    removeEventListener:eventsForWindow.removeEventListener.bind(eventsForWindow),
    dispatchEvent(e){events.push(e);return eventsForWindow.dispatchEvent(e);},
    YOWEN_AUTH_CONFIG:{supabaseUrl:'https://local-fixture.invalid'},
    fetch(){throw Error('unhandled fixture request');}
  };
  win.window=win.top=win;
  doc.readyState='complete';
  doc.hidden=false;
  const context=vm.createContext(win);
  async function advance(ms){
    const end=now+ms;
    await checkpoint();
    for(let n=0;n<500;n++){
      const next=[...tasks].sort((a,b)=>a[1].at-b[1].at)[0];
      if(!next||next[1].at>end){now=end;return;}
      tasks.delete(next[0]);
      now=next[1].at;
      next[1].fn();
      await checkpoint();
    }
    throw Error('unexpected timer loop');
  }
  return {win,doc,events,tasks,advance,load:(name,extra='')=>vm.runInContext(script(name)+extra,context)};
}
export async function guest({local=false,role='mine',others=null}={}){
  const v=sandbox(),{win,doc,load,advance}=v;
  const me=()=>({id:'member-'+ctx.user,nickname:'閱讀者'});
  const peer={key:'cloud',name:'阿青',owner:'friend'};
  const own={key:role,name:'小樺',mine:true,owner:'member-A'};
  const ctx=Object.assign(v,{
    user:'A',requests:[],sent:[],rpc:[],alive:[],notes:[],watch:null,epoch:1,enabled:true,consent:true,
    history:[],lookups:0,cards:local?[]:[{key:'cloud',owner:'friend',every:true}],
    async issue(){return 'fixture-'+ctx.user;},
    async ask(){return response({msg:{id:20,kind:'bot',sender:'friend',body:'收到'}});},
    async local(){return response({text:'好',seen:11,epoch:1});},
    async refresh(){return {messages:ctx.history};},
    async card(){return response({persona:'讀者設定',ready:true});},
    config(data={}){
      const {groupRole,...settings}=data,books={key:role,charId:'reader',away:true,every:false,...settings};
      win.localStorage.setItem('warmth.link.guest.member-A',JSON.stringify({books}));
      if(groupRole)win.WarmthGuests.localProfile('member-A','books',books,groupRole);
    },
    async switchTo(user){
      ctx.user=user;
      doc.dispatchEvent(new Event(user?'yowen:authenticated':'yowen:logout'));
      await advance(0);
    },
    nudge(id=11){win.WarmthGuests.nudge('books',{sender:me().id,body:'阿青，早安',kind:'text',id});},
    message(id=11){ctx.watch.onMessages([{sender:'friend',body:'小樺，早安',kind:'text',id}]);},
    recall(id=11){ctx.watch.onMessages([{id:id+1,sender:'friend',kind:'system',meta:{recall:id}}]);},
    emitted(type){return v.events.filter(e=>e.type==='warmth:guest-'+type);},
    async send(room,kind,body,opts,id){return {kind,body,sender:me().id,id:12};}
  });
  if(local)ctx.config();
  win.YowenID={mode:'supabase',session:()=>ctx.user?{id:ctx.user}:null,ready:async()=>{},accessToken:()=>ctx.issue()};
  win.WarmthLink={
    session:win.YowenID.session,bindInbox(){},clientId:()=>'client',
    ready:async()=>({state:'ok',me:me()}),
    room:async()=>({rev:ctx.epoch,kind:others?'group':'direct',guests:local?[own,...(others||[peer])]:[peer]}),
    async rpc(name,args){
      ctx.rpc.push(name);
      if(name==='direct_checks')throw Object.assign(Error('prior schema'),{code:'DIRECT_CHECK_MISSING'});
      if(name==='guest_cards')return ctx.cards;
      if(name==='ai')return {enabled:ctx.enabled,consent:ctx.consent,epoch:ctx.epoch};
      if(name==='guest_card')return ctx.storeCard?.(args);
      if(name==='guest_alive')return null;
      throw Error('unknown rpc '+name);
    },
    watchRoom(room,callbacks){ctx.watch=callbacks;return {stop(){ctx.stopped=true;},now(){ctx.wake?.();}};},
    async messages(room,args){
      if(args.limit===40)return {messages:[],last_id:0};
      ctx.lookups++;return ctx.refresh();
    },
    send(...args){ctx.sent.push(args[4]);return ctx.send(...args);}
  };
  win.fetch=async(url,opts)=>{
    const request={user:ctx.user,signal:opts.signal,body:JSON.parse(opts.body)};
    if(url==='/api/link/card')return ctx.card(request);
    if(url==='/api/link/reply'){ctx.notes.push(request);return ctx.local(request);}
    if(url.endsWith('/link/away')){ctx.requests.push(request);return ctx.ask(request);}
    if(url.endsWith('guest_alive')){ctx.alive.push(request);return response({});}
    throw Error('unexpected path');
  };
  load('link-guests');
  await advance(0);
  return ctx;
}
