// Local event and Android bridge contract. No network, personal data or native libraries.
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {runInNewContext} from 'node:vm';

const source=readFileSync(new URL('../../os/chat-hud.js',import.meta.url),'utf8');
let at=10000, saved='', screen, notify, permitted=false;
const pending=new Set(), handlers={}, calls=[];
function tick(delta) {
  const to=at+delta;
  while (pending.size) {
    const task=[...pending].sort((a,b)=>a.at-b.at)[0];
    if (task.at>to) break;
    at=task.at;
    pending.delete(task);
    task.run();
  }
  at=to;
}
function on(name,fn) { handlers[name]=fn; }
const device={
  platform:'android-native',on,
  privacy:{enabled:name=>permitted && name==='overlay',paused:false},
  call:async(method,args)=>{ calls.push({method,args}); return {ok:true}; }
};
const window={
  WarmthOS:{subscribe(fn){ notify=fn; return ()=>{ notify=null; }; }},
  WarmthChatHUDView:{paint(s,rows){screen={...s,rows};},close(){}},
  addEventListener:on, YWDevice:device
};
window.top=window;
runInNewContext(source,{
  window,document:{addEventListener:on},Date:{now:()=>at},
  localStorage:{getItem(){return saved;},setItem(k,v){assert.equal(k,'warmth.local.chatHUD.v1');saved=v;}},
  setTimeout(run,delay){ const t={run,at:at+delay};pending.add(t);return t; },
  clearTimeout:t=>pending.delete(t)
});
const hud=window.WarmthChatHUD;
const user=(conversationId,content)=>({id:'m_'+conversationId,sender:'user',kind:'text',conversationId,content});
const turn=(id,generation,type='direct')=>hud.begin({id,type,generation,title:'AI '+id,model:'offline-demo',user:user(id,'文字'+id)});
const display=()=>screen.rows.map(r=>r.text).join(' / ');
assert.equal(turn('A','0'),undefined);
assert.equal(notify,undefined);
assert.equal(saved,'');
hud.configure({enabled:true,maxLines:100,fontSize:0,widthDp:900,summaryChars:0});
const p=hud.status().prefs;
assert.deepEqual([p.maxLines,p.fontSize,p.widthDp,p.summaryChars],[20,10,420,200]);
assert.equal(turn('F','human','friend'),undefined);
const first=turn('A','first');
assert.equal(turn('B','blocked'),undefined);
tick(90);
assert.equal(screen.prefs.boundChatId,'A');
assert.equal(screen.rows.length,0);
hud.configure({compact:false});
assert.equal(display(),'文字A');
first.start('list_todos',0,2);
first.result('list_todos',false);
tick(90);
assert.equal(screen.state,'tool_progress');
assert.match(display(),/查看待辦 · 完成 · 1\/2/);
first.start('add_todo',1,2);
first.result('add_todo',true);
first.receive();
const m={id:'reply',kind:'text',conversationId:'A',sender:'ch_1',content:'<think>機密</think>這是第一句。這是第二句。'+'好'.repeat(300)};
notify({type:'message',message:m});
notify({type:'message',message:m});
notify({type:'message_update',message:{...m,meta:{thinking:'不要顯示'}}});
notify({type:'message',message:user('B','跨對話內容')});
tick(100);
assert.equal(screen.tools,2);
assert.equal(screen.rows.filter(r=>r.role==='AI').length,1);
assert.match(display(),/摘要 · 這是第一句。這是第二句。…/);
assert.doesNotMatch(display(),/機密|跨對話|不要顯示/);
assert.doesNotMatch(saved,/文字A|AI A|第一句|offline-demo/);
assert(hud.digest());
notify({type:'messages_removed',conversationId:'A',ids:['reply']});
tick(100);
assert.doesNotMatch(display(),/第一句/);
const extra={id:'test',conversationId:'A',sender:'ch_1',kind:'text',createdAt:100,content:'一次性文字'};
notify({type:'message',message:extra});
tick(90);
assert.match(display(),/一次性/);
notify({type:'message_update',message:{...extra,content:'<think>收起</think>'}});
tick(90);
assert.doesNotMatch(display(),/一次性|收起/);
notify({type:'messages_removed',conversationId:'A',ids:['other'],sealAt:100});
notify({type:'message',message:extra});
tick(90);
assert.equal(display(),'');
notify({type:'message',message:{...extra,createdAt:101}});
tick(90);
assert.match(display(),/一次性/);
notify({type:'refresh',scope:'conversation:A'});
tick(90);
assert.equal(display(),'');
first.update('completed');
tick(4999);
assert.equal(screen.visible,true);
tick(1);
assert.equal(screen.visible,false);
assert.equal(screen.rows.length,0);
assert.equal(calls.length,0);
hud.configure({filter:'all',boundChatId:'',android:true});
const a=turn('A','a'), b=turn('B','b','group');
tick(100);
assert.equal(screen.active,2);
assert.equal(display(),'文字B');
assert.equal(calls.length,0);
permitted=true; handlers.privacy();
assert.equal(calls.at(-1).method,'overlay.hud');
assert.match(calls.at(-1).args.text,/文字B/);
hud.configure({compact:true});
assert.equal(calls.at(-1).args.text,'');
b.update('completed');
tick(100);
assert.equal(screen.id,'A');
assert.equal(screen.active,1);
assert.equal(calls.at(-1).args.title,'AI A');
b.update('error');
assert.equal(hud.status().state,'processing');
permitted=false; handlers.privacy();
assert.equal(calls.at(-1).method,'overlay.hudHide');
a.update('error');
tick(100);
assert.equal(screen.state,'error');
handlers.overlay({action:'hud-close'});
turn('C','third');
tick(5500);
assert(!screen.visible && screen.dismissed);
hud.show();
assert(screen.visible);
hud.bind('D','新對話');
assert.equal(screen.active,0);
assert.equal(screen.count,0);
hud.configure({autoOpen:false});
turn('D','fourth');
tick(90);
assert.equal(screen.visible,false);
device.privacy.paused=true;
handlers.privacy();
assert.equal(notify,null);
assert.equal(hud.show(),false);
device.privacy.paused=false;
handlers.privacy();
hud.show();
turn('D','fifth');
tick(90);
assert.equal(screen.active,1);
handlers['yowen:logout']();
assert.equal(screen.visible,false);
assert.equal(screen.count,0);
assert.equal(hud.show(),false);
assert.equal(pending.size,0);
console.log('✓ HUD opt-in, binding, concurrent turns, tools, redaction, deduplication, digest, expiry, native consent, reset and logout');
