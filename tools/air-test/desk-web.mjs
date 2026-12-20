// Shared fixtures for explicitly accepted text desks on loopback.
import {openPeer} from '../link-test/isolated.mjs';
import {join} from 'node:path';
import assert from 'node:assert/strict';
const peers=[];
async function open(a,width){
  peers.push(a);
  const p=await openPeer(a,width);
  await p.evaluate(()=>WarmthOS.nav('Air.html',{}));
  const frame=p.frameLocator('iframe[src*="Air.html"]').last();
  const q=a.q=k=>frame.locator(k);
  const ready=a.ready=()=>q('#air[aria-busy=false]').waitFor();
  const button=a.b=(name,id)=>q('[data-act="'+name+'"]'+(id==null?'':'[data-id="'+id+'"]')).first();
  a.tap=async(name,id)=>{await ready();await button(name,id).tap();await ready();};
  a.submit=async()=>{await q('dialog[open] [type=submit]').tap();await ready();};
  await q('#room').waitFor();
}
async function friend(host,a) {
  await a.rpc('request',{p_code:host.me.code});
  const from=(await host.rpc('requests')).incoming[0];
  await host.rpc('respond',{p_id:from.id,p_accept:true});
}

async function inspect(a,stage){
  const result=await a.q('#air').evaluate(el=>{
    const items=el.querySelectorAll('#paper,.duet,dialog[open],.member,#comment,.tools,.row,.entry,button');
    return Array.from(items).filter(n=>n.clientWidth&&n.scrollWidth>n.clientWidth+2)
      .map(n=>[n.className,n.clientWidth,n.scrollWidth]);
  });
  if(process.env.QUILL_SHOTS)await a.p.screenshot({path:join(process.env.QUILL_SHOTS,stage+'.png'),scale:'css'});
  assert.deepEqual(result,[]);
}
async function note(a,text){
  const form=a.q('#comment');
  await form.locator('select').selectOption('note');
  await form.locator('textarea').fill(text);
  await form.locator('button').tap();await a.ready();
}
export {peers,open,friend,inspect,note};
