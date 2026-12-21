// Use three separate local accounts, two same-name crew members, real
// room and calendar APIs. All broadcasts and actions stay on loopback.
import assert from 'node:assert/strict';
import {running} from '../link-test/isolated.mjs';
import {crew} from './shift-fixture.mjs';
import {peers,open,inspect} from './desk-web.mjs';

async function run(){
  const width=Number(process.env.AIR_WIDTH||320);
  const {h,a,b,create,state}=await crew();
  const base=Math.ceil(Date.now()/60000)*60000+3600000;
  const due=new Date(base+25000).toISOString(),title='雨聲旅行';
  const show=await create(title,due);
  const read=u=>state(u,show);
  const shift=async op=>{
    const p=(await read(h)).shifts.pairs.find(p=>p.id===a.me.id);
    return h.rpc('air_shift',{p_show:show.id,p_nonce:crypto.randomUUID(),p_op:op,
      p_me:h.me.id,p_peer:a.me.id,p_due:due,p_key:p.key});
  };
  for(let g=0;g<2;g++){
    const {room}=await a.rpc('group_create',{p_name:'廣播班 '+(g+1),p_ids:[h.me.id]});
    for(let j=0;j<6;j++){
      const n=g*6+j,t=new Date(base-(11-n)*60000).toISOString();
      await a.rpc('air_create',{p_room:room,p_nonce:crypto.randomUUID(),p_mode:'radio',p_title:'排練 '+(n+1),p_due:t});
    }
  }
  await shift('ask');
  const logs=[];
  await open(a,width);await open(b,768);
  const calendar=()=>a.p.evaluate(async()=>((await (await fetch('/api/todos')).json()).todos||[]));
  const before=await calendar();
  await a.ctx.route('**/rpc/warmth_link_air_agenda',async route=>{
    logs.push(route.request().postDataJSON());
    await route.continue();
  });
  await b.tap('agenda');
  await b.q('.agenda .empty').waitFor();
  assert.equal(await b.b('agendaShow').count(),0);
  const slots=a.q('.agenda .slot'),item=slots.filter({hasText:title});
  const filter=async role=>{
    await a.q('#agendaFilter').selectOption(role);await a.ready();
    await a.q('#agendaFilter option:checked').filter({hasText:{asked:'排班待回覆',host:'我主持',ready:'已答應排班',all:'所有排班'}[role]}).waitFor({state:'attached'});
  };
  await a.tap('agenda');
  await a.b('agendaMove','next').waitFor();
  assert.equal(await slots.count(),12);
  assert.equal(await a.q('.clash').count(),0);
  const first=await slots.first().innerText();
  assert(first.includes('排練 1'));
  await a.tap('agendaMove','next');
  await item.waitFor();
  assert.equal(await slots.count(),1);
  assert.match(await item.innerText(),/同一分鐘/);
  assert(logs.some(r=>r.p_filter==='all'&&r.p_due&&r.p_number));
  await inspect(a,'agenda-second-'+width);
  await item.tap();await a.b('shifts').waitFor();
  await a.tap('back');await item.waitFor();
  assert.equal(await slots.count(),1);
  await a.tap('agendaMove','prev');await a.b('agendaMove','next').waitFor();
  assert.equal(await slots.first().innerText(),first);
  await filter('asked');await item.waitFor();
  await inspect(a,'agenda-offer-'+width);
  await item.tap();await a.tap('shifts');
  await a.tap('shift-yes');await a.tap('yes');
  await a.b('shifts').waitFor();await a.tap('back');
  await a.q('.agenda .empty').waitFor();
  assert.equal(await a.q('#agendaFilter').inputValue(),'asked');
  await filter('ready');await item.waitFor();
  assert.match(await item.innerText(),/已答應排班/);
  await inspect(a,'agenda-ready-'+width);
  await filter('host');
  await slots.filter({hasText:'排練 12'}).locator('.clash').waitFor();
  assert.deepEqual(await calendar(),before);
  await filter('ready');await item.tap();
  for(let n=0;n<2;n++){
    await a.tap('calendar');await a.submit();await a.q('dialog[open]').waitFor({state:'detached'});
  }
  const copies=(await calendar()).filter(r=>r.title.includes(title));
  assert.equal(copies.length,1);assert.equal(Date.parse(copies[0].due),Date.parse(due));
  await a.tap('back');await item.waitFor();
  await shift('cancel');
  await a.q('.agenda .empty').waitFor({timeout:24500});
  assert.deepEqual((await calendar()).filter(r=>r.title.includes(title)),copies);
  await filter('host');
  await slots.filter({hasText:'排練 12'}).waitFor();
  assert.equal(await a.q('.clash').count(),0);
  await a.tap('back');await a.q('#room').waitFor();
  assert(peers.every(u=>!u.errors));
  console.log('Private schedule, 13 shows, saved page and filter, overlapping single minute, one voluntary calendar copy',width);
}
try{await run();}
catch(e){
  for(const u of peers)console.log('Last view',await u.q?.('#air').innerText({timeout:1400}).then(x=>x.slice(-400)).catch(()=>'-'));
  throw e;
}finally{await Promise.allSettled(running.map(b=>b.close()));}
