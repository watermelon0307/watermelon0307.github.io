// Requires a disposable local Supabase (Auth, REST, Realtime and Postgres).
// No production messages, accounts, simulated turns or synthetic game RPCs.
import assert from 'node:assert/strict';
import {join} from 'node:path';
import {openPeer,sleep,account} from '../link-test/isolated.mjs';

const ready=u=>u.el('#play[aria-busy="false"]').waitFor({timeout:13500});
const rev=(u,n)=>u.el('.match[data-rev="'+n+'"]').waitFor({timeout:15000});
const api=(u,game)=>u.rpc('play_state',{p_game:game});
const wait=async(fn,msg,limit=12500)=>{
  const end=Date.now()+limit;
  do{if(await fn())return;await sleep(100);}while(Date.now()<end);
  throw new Error(msg);
};
async function initLink(u,width,room){
  const p=await openPeer(u,width,{exactViewport:width===320||width===820});
  u.requests=[];
  p.on('request',r=>{
    const op=r.url().match(/\/rpc\/warmth_link_(play_\w+)$/)?.[1];
    if(op)u.requests.push(op);
  });
  await p.evaluate(()=>WarmthOS.nav('Link.html',{}));
  u.chat=p.frameLocator('iframe[src*="Link.html"]').first();
  // On touch WebKit the official announcement may open between touchstart and
  // touchend. Retry the navigation only if that dialog was actually dismissed.
  const row=u.chat.locator('#lk-home .lk-row.room[data-id="'+room+'"]');
  await row.tap();
  try{await u.chat.locator('#lk-in').waitFor({timeout:5000})}
  catch(err){
    if(err.name!=='TimeoutError'||!await row.isVisible()||!await p.evaluate(()=>localStorage.getItem('warmth.notice.seen')))throw err;
    console.log('Reopening inbox row after the first-launch notice',width);
    await row.tap();
    await u.chat.locator('#lk-in').waitFor();
  }
  const f=p.frameLocator('iframe[src*="Play.html"]').first();
  u.el=sel=>f.locator(sel);
  u.button=(a,k)=>u.el('[data-act="'+a+'"]'+(k==null?'':'[data-id="'+k+'"]')).first();
  u.tap=async(a,k)=>{
    await ready(u);
    await u.button(a,k).tap({timeout:8000});
    await ready(u);
  };
  u.step=async(op,id,choice=null)=>{
    await ready(u);
    const target=u.el('[data-act=step][data-op="'+op+'"][data-id="'+id+'"]'+(choice==null?'':'[data-choice="'+choice+'"]'));
    await target.tap({timeout:15000});
    await ready(u);
  };
}
async function shot(u,name){
  const layout=await u.el('#play').evaluate(el=>[el,...el.querySelectorAll('#main,#scroll,.match,dialog[open],.row,.gamebody,.garden,.pipes,.galley,.pantry,.pan,.dish,.lunch-row')].filter(n=>n.clientWidth&&n.scrollWidth>n.clientWidth+1).map(n=>[n.id||n.className,n.scrollWidth,n.clientWidth]));
  assert.deepEqual(layout,[],name);
  if(name==='welcome'||name==='pack'){
    const buttons=u.el('.galley button:enabled');
    const boxes=await Promise.all((await buttons.all()).map(el=>el.boundingBox()));
    assert(boxes.length&&boxes.every(box=>box&&box.width>=43.9&&box.height>=43.9),
      name+' touch targets '+JSON.stringify(boxes));
  }
  if(process.env.PLAY_SHOTS)await u.p.screenshot({path:join(process.env.PLAY_SHOTS,(process.env.TABLE_WEBKIT?'wk-':'')+'live-'+name+'.png'),scale:'css',animations:'disabled'});
}
async function offer(u,v,mode,layout,link=false){
  const roomsForPeer=()=>v.rpc('play_list',mode==='kitchen'?{p_filter:'menu:open'}:{});
  if(!link)await u.tap('home');
  await u.tap('choose',mode);
  if(mode==='kitchen')await shot(u,'menu');
  await u.tap('layout',String(layout));
  if(await u.button('friend',v.me.id).isVisible())await u.tap('friend',v.me.id);
  await u.button('send').waitFor({timeout:5000});
  assert((await u.el('dialog').textContent()).includes(v.me.nickname));
  assert.equal((await roomsForPeer()).games.length,0);
  if(link)await shot(u,'confirm');
  await u.tap('send');await rev(u,1);
  const rooms=await roomsForPeer();
  assert.equal(rooms.games.length,1);
  const g=rooms.games[0];
  assert.equal(g.phase,'offer');assert.equal(g.mode,mode);assert.equal(g.layout,layout);
  if(link){
    await v.chat.locator('[data-a=play-room][data-id="'+g.game+'"]').tap();
    await v.tap('connect');
  }else{
    await v.tap('rooms');
    await v.tap('open',g.game);
  }
  await rev(v,1);
  assert.equal((await api(u,g.game)).phase,'offer');
  await v.tap('accept');await Promise.all([rev(u,2),rev(v,2)]);
  return g.game;
}

async function friends(current,width=390){
  const [a,b]=await Promise.all([account('橙花'),account('百里香')]);
  current.push(a,b);
  await a.rpc('request',{p_code:b.me.code});
  await b.rpc('respond',{p_id:(await b.rpc('requests')).incoming[0].id,p_accept:true});
  const {room}=await a.rpc('direct',{p_friend:b.me.id});
  await Promise.all([initLink(a,width,room),initLink(b,1024,room)]);
  await a.chat.locator('#lk-in').fill('PRIVATE_UNSENT');
  await a.chat.locator('[data-p=plus]').tap();
  await a.chat.locator('[data-a=play-hub]').tap();
  await a.tap('connect');await a.el('.hero').waitFor();
  assert((await a.el('.hero p').textContent()).includes('百里香'));
  assert(!a.requests.includes('play_offer'));
  return current;
}
export {ready,rev,api,wait,shot,offer,friends};
