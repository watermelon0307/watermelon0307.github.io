// Only synthetic devices, identity scopes and inbox items. No network or device API.
'use strict';

module.exports=async function(t) {
  t.section('權限在等候期間變更');
  for(const action of ['before','pause','off','pass','reopen','other','ownership','storage','rapid']) {
    const env=t.env({ua:'iphone'}), events=[];
    let storage, issued=0, fallback=0, signal, owned=true;
    env.AbortController=AbortController;
    env.YWIdn={scope:'fixture',isCurrent:()=>owned};
    env.addEventListener=(key,fn)=>{if(key==='storage')storage=fn;};
    const D=t.boot(env), wait=Promise.withResolvers(), started=Promise.withResolvers();
    D.on('sample',data=>events.push(data));
    D.register({id:'next',methods:{'usage.today':()=>{fallback++;return {ok:true};}}});
    D.register({id:'primary',priority:100,methods:{
      'usage.today':async(_,ctx)=>{
        issued++;
        signal=ctx.signal;
        started.resolve();
        await wait.promise;
        ctx.emit('sample','late');
        if(action==='pass')return {ok:false,code:'pass'};
        return {ok:true,items:['example'],logPreview:'sample'};
      }
    }});
    D.privacy.set('usage',true);
    const pending=D.usage.today();
    if(action!=='before')await started.promise;
    if(action==='pause')D.privacy.pauseAll(true);
    else if(action==='other')D.privacy.set('inbox',false);
    else if(action==='ownership')owned=false;
    else if(action==='storage'||action==='rapid'){
      const key='yw.device.v1',newValue=JSON.stringify({enabled:{usage:false}});
      if(action==='storage')env.localStorage.setItem(key,newValue);
      storage({key,newValue,storageArea:env.localStorage});
    } else {
      D.privacy.set('usage',false);
      if(action==='reopen'||action==='pass')D.privacy.set('usage',true);
    }
    wait.resolve();
    const out=await pending;
    await new Promise(r=>setImmediate(r));
    const keep=action==='other';
    t.eq(issued,action==='before'?0:1,action+' 在進入裝置前核對一次');
    t.eq(fallback,0,action+' 舊工作不能交給下一個服務');
    t.eq([out.ok,out.code,out.items],[keep,keep?undefined:'off',keep?['example']:undefined],action+' 授權以外沒有資料');
    t.eq([D.privacy.entries().length,events.length],keep?[1,1]:[0,0],action+' 不產生預覽或事件');
    if(signal)t.eq(signal.aborted,!keep&&action!=='ownership',action+' 撤銷通知');
  }

  t.section('捷徑收件匣在授權變更後不交付');
  const uid='00000000-0000-4000-8000-000000000012';
  const item={id:uid,text:'測試項目',kind:'text'};
  function fixture(hold) {
    const env=t.env({ua:'iphone'}),ready=Promise.withResolvers(),wait=Promise.withResolvers(),seen=[];
    env.AbortController=AbortController;
    env.document={readyState:'loading',addEventListener() {}};
    env.YOWEN_AUTH_CONFIG={supabaseUrl:'https://local.invalid'};
    env.localStorage.setItem('yowen_supabase_auth_v1',JSON.stringify({access_token:'fake-only'}));
    env.fetch=async(path,init={})=>{
      const name=path.replace('https://local.invalid/functions/v1/inbox','');
      seen.push({name,body:init.body,signal:init.signal});
      if(name===hold){ready.resolve();await wait.promise;}
      const value={
        '':{ready:true},'/items':{items:[item],ok:true},'/items/ack':{ok:true},
        '/api/characters':[{id:'alice',name:'重名'},{id:'eve',name:'重名'},{id:'jun',name:'同學'}],
        '/api/conversations':[{id:'one',type:'direct',members:['alice'],lastMessageAt:20},{id:'two',type:'direct',members:['jun']}],
        '/api/conversations/one/messages':{id:'m_one'},'/api/conversations/two/messages':{id:'m_two'}
      }[name];
      if(!value)throw Error('unexpected request '+name);
      return {ok:true,status:200,text:async()=>JSON.stringify(value),json:async()=>value};
    };
    const D=t.boot(env,['yw-device-iphone.js']);
    D.privacy.set('inbox',true);
    const events=[];
    D.on('inbox',ev=>events.push(ev));
    return {env,D,ready,wait,seen,events};
  }
  for(const hold of ['','/items','/api/conversations']) {
    const {env,D,ready,wait,seen,events}=fixture(hold);
    const running=env.YWInbox.pull();
    await ready.promise;
    D.privacy.set('inbox',false);
    D.privacy.set('inbox',true);
    wait.resolve();
    await running;
    await new Promise(r=>setImmediate(r));
    t.ok(!seen.some(r=>/messages|ack/.test(r.name)),hold+' 沒有傳話或確認收下');
    if(hold!=='/api/conversations'){
      t.eq([events.length,env.localStorage.getItem('yw.inbox.h'),D.privacy.entries().length],[0,null,0],hold+' 沒有交付紀錄或預覽');
    }
    if(hold==='/items')t.ok(seen.find(r=>r.name===hold).signal.aborted,'中止收件匣讀取');
    if(hold==='')t.eq(seen.length,1,'停止已撤銷的輪詢');
  }
  {
    const {env,seen}=fixture();
    const inbox=env.YWInbox;
    t.eq(await inbox.target({to:'unknown'}),null,'指定角色不存在時不轉給最近聊天的人');
    t.eq(await inbox.target({to:'重名'}),null,'同名角色不任意代收');
    inbox.setTo('missing');
    t.eq(await inbox.target(item),null,'選定的對象已刪除');
    t.eq((await inbox.target({to:'同學'})).ch.id,'jun','明確指定的同學');
    inbox.setTo('jun');
    await inbox.pull();
    const sent=seen.filter(r=>r.name.endsWith('/messages'));
    t.eq(sent.length,1,'允許時只傳一則');
    t.eq([sent[0]?.name,JSON.parse(sent[0]?.body||'{}').operationId],['/api/conversations/two/messages','inbox_'+uid],'訊息沿用收件編號');
    t.eq(seen.filter(r=>r.name==='/items/ack').length,1,'成功後確認收件');
  }
};
