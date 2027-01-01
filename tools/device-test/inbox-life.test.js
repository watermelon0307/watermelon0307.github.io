// Disposable clock, window and inbox. All device and account data stay here.
'use strict';
module.exports=async function(t) {
  const id='10000000-0000-4000-8000-000000000412';
  const item={id,kind:'text',text:'試讀'};
  const flush=()=>new Promise(resolve=>setImmediate(resolve));
  function fixture(options={}) {
    const win=t.env({ua:'iphone'}),events=[],timers=new Map(),requested=[];
    let time=Date.now(),seq=0,pending=0,writes=0;
    const listeners=()=> {
      const calls=new Map();
      return {
        addEventListener(name,fn){if(!calls.has(name))calls.set(name,[]);calls.get(name).push(fn);},
        emit(name,detail={}){for(const fn of calls.get(name)||[])fn(detail);}
      };
    };
    const doc=win.document=Object.assign(listeners(),{readyState:'loading',visibilityState:'visible',hidden:false});
    Object.assign(win,listeners());
    win.navigator.onLine=true;
    win.AbortController=AbortController;
    const arm=(fn,ms,interval=0)=>{
      const key=++seq;
      timers.set(key,{fn,at:time+ms,interval});
      return key;
    };
    win.setTimeout=(fn,ms)=>arm(fn,ms);
    win.setInterval=(fn,ms)=>arm(fn,ms,ms);
    win.clearInterval=win.clearTimeout=key=>timers.delete(key);
    win.localStorage.setItem('yowen_supabase_auth_v1',JSON.stringify({access_token:'only-here'}));
    const save=win.localStorage.setItem;
    win.localStorage.setItem=(k,v)=>{if(k==='yw.inbox.h')writes++;return save(k,v);};
    win.YOWEN_AUTH_CONFIG={supabaseUrl:'https://local.invalid'};
    win.YWIdn={scope:'a',isCurrent:()=>true};
    const gate=Promise.withResolvers(),held=Promise.withResolvers();
    win.fetch=async(url,opt={})=>{
      const path=url.replace('https://local.invalid/functions/v1/inbox','');
      requested.push({path,body:opt.body,signal:opt.signal});
      const first=requested.filter(x=>x.path===path).length===1;
      if(path===options.stop && first){held.resolve();await gate.promise;}
      const data={
        '':{ready:true},'/items':{items:options.items||[],more:!!options.more&&first},
        '/items/ack':{ok:true},'/api/characters':[{id:'c',name:'同學'}],
        '/api/conversations':[{id:'r',type:'direct',members:['c'],lastMessageAt:1}],
        '/api/conversations/r/messages':{id:'one'}
      }[path];
      if(!data)throw Error('unhandled fixture route');
      return {ok:true,status:200,json:async()=>data,text:async()=>JSON.stringify(data)};
    };
    const D=t.boot(win,['yw-device-iphone.js']);
    win.Date=class extends Date { static now(){return time;} };
    D.register({id:'local',priority:100,methods:{
      'share.pending':async()=>{pending++;return {ok:true,items:[]};}
    }});
    D.on('inbox',r=>events.push(r.items.length));
    D.privacy.set('inbox',true);
    const box=win.YWInbox;
    win.WarmthOS={};
    D.screenSense.review=async()=>{
      requested.push({path:'preview'});
      return {ok:true,closed:Promise.resolve({sent:false})};
    };
    doc.readyState='interactive';
    doc.emit('DOMContentLoaded');
    return {
      box,D,win,doc,events,requested,timers,held,gate,
      get writes(){return writes;},get pending(){return pending;},
      count:path=>requested.filter(x=>x.path===path).length,
      hide(on) {
        doc.hidden=on;
        doc.visibilityState=on?'hidden':'visible';
        doc.emit('visibilitychange');
      },
      async advance(ms){
        const end=time+ms;
        await flush();
        for(let n=0;n<200;n++) {
          const [key,timer]=[...timers].sort((a,b)=>a[1].at-b[1].at)[0]||[];
          if(!timer||timer.at>end){time=end;return;}
          time=timer.at;
          timers.delete(key);
          if(timer.interval)timers.set(key,{...timer,at:time+timer.interval});
          timer.fn();await flush();
        }
        throw Error('unbounded polling');
      }
    };
  }
  t.section('隱藏、休眠與復原共用同一條收件排程');
  {
    const f=fixture();
    await f.advance(100);
    f.hide(true);
    await f.advance(90000);
    t.eq([f.requested.length,f.pending,f.timers.size],[0,0,0],'隱藏時不跑開場排程');
    for(let i=0;i<12;i++){f.hide(false);f.hide(true);}
    f.hide(false);
    await f.advance(1600);
    t.eq([f.count('/items'),f.pending,f.writes],[1,1,0],'連續切換只讀一次，空結果不重寫紀錄');
    f.box.watching(true);
    await f.advance(50);
    f.win.emit('pagehide',{persisted:true});
    const n=f.requested.length;
    await f.advance(45000);
    t.eq([f.requested.length,f.timers.size],[n,0],'BFCache 連背景的空計時器都收回');
    f.win.emit('pageshow',{persisted:true});
    await f.advance(1700);
    t.eq(f.requested.length,n+1,'喚醒後補讀一次');
    f.D.privacy.pauseAll(true);
    await f.advance(61000);
    t.eq(f.timers.size,0,'權限已暫停時沒有輪詢');
    f.D.privacy.pauseAll(false);
    await f.advance(16000);
    t.ok(f.count('/items')>=3,'恢復授權後觀察者可再讀取');
    f.box.watching(false);
    t.eq(f.timers.size,0,'離開最後一個觀察者時停止計時');
  }
  t.section('排隊的圖像只能在有效授權與原收件人仍相同時顯示');
  for (const action of ['none','revoke','recipient','away','leave']) {
    const f=fixture({items:[{id,kind:'image',image:'test-only'}]});
    await f.box.pull();
    t.eq(f.win.YWShareIn.queued,1,'先排隊');
    if(action==='revoke'){f.D.privacy.set('inbox',false);f.D.privacy.set('inbox',true);}
    if(action==='recipient'){f.box.setTo('someone');f.box.setTo('');}
    if(action==='away')f.hide(true);
    if(action==='leave')f.doc.emit('yw:owner-leaving');
    await f.advance(3500);
    const ok=action==='none'?1:0;
    t.eq([f.count('preview'),f.count('/items/ack')],[ok,ok],action+' 只在可以預覽時確認領取');
    if(action==='away'){f.hide(false);await f.advance(1500);}
    t.eq(f.win.YWShareIn.queued,0,'失效的圖像不留在佇列');
    if(action==='away')t.eq([f.count('preview'),f.count('/items/ack')],[1,1],'回前景後再預覽');
  }
  t.section('取消僅限該次讀取，不改動授權或其他呼叫');
  {
    const f=fixture({items:[item],stop:'/items'});
    const one=new AbortController(),two=new AbortController(),args={silent:true};
    const read=signal=>f.D.call('inbox.pull',args,{internal:true,signal});
    const p1=read(one.signal);
    await f.held.promise;
    const p2=read(two.signal);
    one.abort();f.gate.resolve();
    const [a,b]=await Promise.all([p1,p2]);
    t.ok(!a.ok && b.ok && b.items.length===1,'第一個取消不會打斷另一個');
    t.ok(f.D.privacy.enabled('inbox'),'授權仍有效');
    t.eq(f.events,[1],'一個事件');
    t.ok(!(await read(one.signal)).ok,'已取消不重新啟動');
    f.D.privacy.set('inbox',false);
    t.ok(!(await read(two.signal)).ok,'外部參數不能取得內部通道');
    t.eq(f.count('/items'),2,'只有兩次有效讀取');
  }
  t.section('觀察者可離開，共用的手動讀取照常完成');
  for (const keep of [false,true]) {
    const f=fixture({items:[item],stop:'/items'});
    f.box.watching(true);
    f.box.watching(true);
    await f.held.promise;
    const job=f.requested.find(r=>r.path==='/items');
    f.box.watching(false);
    t.ok(!job.signal.aborted,'第一人離開不影響仍開著的視窗');
    const pending=keep && f.box.pull();
    f.box.watching(false);
    await flush();
    t.eq(job.signal.aborted,!keep,'最後一人離開時只中斷背景讀取');
    f.gate.resolve();await pending;await flush();
    // Native share delivery has its own one-off boot read at four seconds.
    // Allow that read and a full polling interval to elapse.
    await f.advance(20000);
    t.eq(f.pending,1,'裝置分享仍完成一次開場檢查');
    t.eq([f.count('/items'),f.count('/items/ack'),f.count('/api/conversations/r/messages'),f.timers.size],
      [1,+keep,+keep,0],'共用一次讀取，只有手動收件能繼續');
  }
  t.section('伺服器狀態逾時後可復原');
  {
    const f=fixture({stop:''});
    f.box.pull();
    await f.held.promise;
    await f.advance(8500);
    t.ok(!f.box.busy && f.requested[0].signal?.aborted,'逾時後解除等待');
    f.win.emit('online');await f.box.pull();
    t.eq(f.count('/items'),1,'恢復連線後可重新讀取');
    f.gate.resolve();await flush();
    t.eq(f.count('/items'),1,'過期的狀態回應不會觸發第二次讀取');
  }
  t.section('離線期間不領取，重連不重複');
  {
    const f=fixture({items:[item,item],more:true});
    f.win.navigator.onLine=false;
    f.win.emit('offline');
    await f.advance(12000);
    t.eq(f.requested.length,0,'離線期間不發出讀取或轉傳');
    f.win.navigator.onLine=true;
    f.win.emit('online'); f.win.emit('online');
    await f.advance(1100);
    t.eq([f.count('/items'),f.count('/api/conversations/r/messages'),f.events],[1,1,[1]],'同一件只交付一次');
    f.hide(true);
    await f.advance(8000);
    t.eq(f.count('/items'),1,'隱藏時延後未讀的下一頁');
    f.hide(false);
    await f.advance(2100);
    t.eq([f.count('/items'),f.count('/api/conversations/r/messages')],[2,1],'恢復後補讀下一頁，保留已送出的收據');
  }
  t.section('中止尚未領取的請求，保護已送出的收據');
  for (const action of ['hide','leave','offline','to','timeout']) {
    const f=fixture({items:[item],stop:'/items'});
    const pending=f.box.pull();
    await f.held.promise;
    const old=f.requested.find(x=>x.path==='/items');
    if(action==='hide')f.hide(true);
    if(action==='leave')f.doc.emit('yw:owner-leaving');
    if(action==='offline'){f.win.navigator.onLine=false;f.win.emit('offline');}
    if(action==='to')f.box.setTo('different');
    if(action==='timeout')await f.advance(35000);
    await flush();
    t.ok(old.signal?.aborted,action+' 取消讀取');
    t.ok(!f.box.busy,action+' 不等失去回應的請求');
    if(action==='hide'){
      f.hide(false);
      await f.advance(1500);
      t.eq(f.count('/items'),2,'回到前景可以立即讀新資料');
    }
    f.gate.resolve();await pending;await flush();
    const delivered=action==='hide'?1:0;
    t.eq([f.events.length,f.count('/items/ack'),f.count('/api/conversations/r/messages')],[delivered,delivered,delivered],action+' 遲到的資料不再生效');
    if(!delivered)t.eq(f.writes,0,action+' 沒有先記成已領取');
  }
  {
    const f=fixture({items:[item],stop:'/api/conversations/r/messages'});
    const delivered=f.box.pull();
    await f.held.promise;
    f.hide(true);
    f.gate.resolve();
    await delivered;
    t.eq([f.count('/items/ack'),f.count('/api/conversations/r/messages')],[1,1],'已提交的交付能正常結清');
    const receipt=JSON.parse(f.requested.find(r=>/messages$/.test(r.path)).body);
    t.eq(receipt.operationId,'inbox_'+id,'保留原收據');
  }
};
