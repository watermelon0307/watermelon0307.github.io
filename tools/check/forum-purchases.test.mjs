// PG_BIN=... PG_MODULE=... node tools/check/forum-purchases.test.mjs
import assert from 'node:assert/strict';
import {randomUUID as uuid} from 'node:crypto';
import {withPostgres} from '../relay-test/postgres-fixture.mjs';
import {makeHandler} from '../../supabase/functions/llm/index.ts';

const upgrades = ['20270303_warmth_forum_guests', '20270304_warmth_purchase_limits'];
const existing = ['20261202_warmth_billing','20261207_warmth_tasks','20261210_warmth_claim_limits','20261213_warmth_chat_quota',
  '20261228_warmth_daily_coins','20261229_warmth_forum','20270107_warmth_voice_reservations'];
await withPostgres([...existing, ...upgrades, ...upgrades], async (db, connect) => {
  const a = uuid(), b = uuid(), guest = uuid();
  await db.query('insert into auth.users(id) values ($1),($2)', [a,b]);
  const one = async (c, sql, ...args) => (await c.query(sql,args)).rows[0].v;
  const other = await connect();
  const post = (c, id, reply=null, body='晚安') => one(c, `select warmth_forum_guest_write(
    $1,'network',$2,false,'player','','daily','問候',$3,null,null) v`,id,reply,body);
  const race = async (fn, reason) => {
    const res = await Promise.allSettled([fn(db),fn(other)]);
    assert.equal(res.filter(r=>r.status==='fulfilled').length,1,JSON.stringify(res));
    assert.match(res.find(r=>r.status==='rejected').reason.message,reason);
    return res.find(r=>r.status==='fulfilled').value;
  };
  const p = await race(c=>post(c,guest),/FORUM_RATE/);
  assert.equal(p.status,'visible');
  const visitor = uuid();
  const reply = await post(db,visitor,p.id);
  assert.equal(reply.comments,1);
  const get = id => one(db,'select warmth_forum_get($1,$2) v',id,p.id);
  assert.equal((await get(guest)).post.mine,true);
  assert.equal((await get(b)).post.mine,false);
  assert.equal((await get(null)).comments[0].author_name,'訪客');
  await assert.rejects(post(db,a),/FORUM_AUTH/);
  await assert.rejects(post(db,uuid(),p.id,'https://example.com'),/FORUM_LINK/);
  assert.equal((await post(db,uuid(),null,'https://example.com')).status,'pending');
  await assert.rejects(one(db,'select warmth_forum_delete($1,$2,null) v',uuid(),p.id),/FORUM_NONE/);
  await assert.rejects(one(db,'select warmth_forum_delete($1,null,$2) v',b,reply.id),/FORUM_NONE/);
  assert.equal((await one(db,'select warmth_forum_delete($1,null,$2) v',visitor,reply.id)).ok,true);
  assert.equal((await get(guest)).post.comments,0);
  await db.query('set role anon');
  await assert.rejects(post(db,uuid()),/permission denied/);
  await db.query('reset role');
  await db.query("insert into warmth_forum_posts(author_id,title) values ($1,'會員')",[b]);
  console.log('✓ 訪客身分隔離、限速、留言與內容審核');

  const bundles = {starter:{coins:5000,items:['halo','stardust','aurora']}};
  const order = (c,user=a,kind='bundle',sku='starter') => one(c,`insert into warmth_orders
    (code,user_id,kind,sku,title,amount_cny) values ($1,$2,$3,$4,'商品',12) returning code v`,uuid(),user,kind,sku);
  const fulfill = (c,code,force=false,items=bundles) => one(c,"select warmth_limited_fulfill($1,$2,'test',$3) v",code,force,items);
  const balance = () => one(db,'select coins::int v from warmth_wallets where user_id=$1',a);
  const place = (c,user=a) => one(c,`select warmth_limited_order(
    $1,$2,'bundle','starter','新手禮包',12,'manual','manual')->>'code' v`,user,uuid());
  await db.query('set role authenticated');
  await assert.rejects(place(db),/permission denied/);
  await db.query('reset role');
  const first = await race(c=>place(c),/LIMIT_PENDING/);
  await db.query("update warmth_orders set status='cancelled' where code=$1",[first]);
  const code = await place(db);
  await db.query("update warmth_orders set status='review' where code=$1",[code]);
  await assert.rejects(order(db),/LIMIT_PENDING/);
  await assert.rejects(fulfill(db,code,false,{}),/UNKNOWN_BUNDLE/);
  assert.equal(await one(db,'select status v from warmth_orders where code=$1',code),'review');
  const results = await Promise.all([fulfill(db,code),fulfill(other,code)]);
  assert.equal(results.filter(r=>r.ok).length,1);
  assert.equal(results.filter(r=>r.already).length,1);
  assert.equal((await fulfill(db,first,true)).duplicate,true);
  assert.equal(await balance(),5000);
  assert.equal(await one(db,'select count(*)::int v from warmth_entitlements where user_id=$1',a),4);
  await assert.rejects(order(db),/LIMIT_OWNED/);
  await assert.rejects(place(db),/LIMIT_OWNED/);
  await place(db,b);
  // 兩個不同單號的實付通知同時抵達，也只能核銷一筆。
  const late = await order(db,a,'item','race');
  await db.query("update warmth_orders set status='cancelled' where code=$1",[late]);
  const replacement = await order(db,a,'item','race');
  const both = await Promise.all([fulfill(db,late,true),fulfill(other,replacement,true)]);
  assert.equal(both.filter(x=>x.ok).length,1);
  assert.equal(both.filter(x=>x.duplicate).length,1);
  assert.deepEqual((await db.query("select status from warmth_orders where sku='race' order by status")).rows,[{status:'paid'},{status:'review'}]);
  assert.equal(await one(db,"select count(*)::int v from warmth_entitlements where user_id=$1 and sku='race'",a),1);
  // 舊版已付款的歷史訂單即使缺少權益標記，仍然要擋下第二次購買。
  const old = await order(db,a,'item','legacy');
  await db.query("update warmth_orders set status='paid' where code=$1",[old]);
  await assert.rejects(order(db,a,'item','legacy'),/LIMIT_OWNED/);
  for (let i=0;i<2;i++) await order(db,a,'coins','c30');
  const spend = (c,sku='frame',cost=500) => one(c,`select warmth_item_spend($1,$2,$3,'素材',1,$4,null,null) v`,a,sku,uuid(),cost);
  await race(c=>spend(c),/LIMIT_OWNED/);
  assert.equal(await balance(),4500);
  assert.equal((await spend(db,'large',9999)).ok,false);
  await order(db,a,'item','large');
  await assert.rejects(spend(db,'large'),/LIMIT_PENDING/);
  assert.equal(await balance(),4500);
  await db.query("insert into warmth_caps(user_id,caps) values($1,'{\"day_rc\":550}')",[a]);
  assert.equal((await spend(db,'over-cap',100)).cap,true);
  assert.equal(await one(db,"select count(*)::int v from warmth_orders where sku='over-cap'"),0);
  assert.equal(await balance(),4500);
  await db.query('delete from auth.users where id=$1',[b]);
  assert.equal(await one(db,'select count(*)::int v from warmth_forum_posts where author_id=$1',b),0);
  assert.equal((await get(guest)).post.mine,true);
  assert.equal((await one(db,'select warmth_forum_delete($1,$2,null) v',guest,p.id)).ok,true);
  assert.equal(await one(db,'select count(*)::int v from warmth_forum_posts where id=$1',p.id),0);
  console.log('✓ 建單競爭、核銷重送、取消與遲到付款、交易回滾、虹幣限購、刪帳');

  // 讓真正的 llm 路由用相同的具名參數，經 service_role 呼叫上面的 PostgreSQL 函式。
  // 模擬身分驗證和 PostgREST 傳輸，不使用遠端帳號或付款服務。
  const member=uuid(), service=await connect();
  await db.query('insert into auth.users(id) values ($1)',[member]);
  await service.query('set role service_role');
  const env={SUPABASE_URL:'https://db.test',SUPABASE_ANON_KEY:'test',SUPABASE_SERVICE_ROLE_KEY:'test-service',
    WARMTH_ADMIN_TOKEN:uuid(),WARMTH_TIP_CODES:'off'};
  const handler=makeHandler({get:k=>env[k]},async (url,init)=>{
    const u=new URL(url);
    assert.equal(u.host,'db.test');
    if (u.pathname==='/auth/v1/user') return Response.json({id:member});
    if (u.pathname.startsWith('/rest/v1/rpc/')) {
      const fn=u.pathname.split('/').at(-1), args=JSON.parse(init.body);
      assert.match(fn,/^warmth_(forum_(guest_write|comment|get|delete)|limited_(order|fulfill)|item_spend)$/);
      const keys=Object.keys(args);
      keys.forEach(k=>assert.match(k,/^p_[a-z_]+$/));
      const named=keys.map((k,i)=>k+' => $'+(i+1)).join(',');
      try {return Response.json(await one(service,'select public.'+fn+'('+named+') v',...Object.values(args)))}
      catch(e) {return Response.json({message:e.message},{status:400})}
    }
    if (u.pathname==='/rest/v1/warmth_caps') return Response.json([]);
    if (u.pathname==='/rest/v1/warmth_entitlements') return Response.json((await db.query(
      'select sku from warmth_entitlements where user_id=$1 and sku=$2',[member,u.searchParams.get('sku').slice(3)])).rows);
    if (u.pathname==='/rest/v1/warmth_orders') {
      const code=u.searchParams.get('code');
      return Response.json((await db.query(code ? 'select kind from warmth_orders where code=$1' :
        "select id from warmth_orders where user_id=$1 and status='pending'",[code?code.slice(3):member])).rows);
    }
    throw Error('Unexpected local fixture request '+u.pathname);
  });
  const guestA={'x-warmth-forum-guest':'a'.repeat(64)},guestB={'x-warmth-forum-guest':'b'.repeat(64)};
  const login={authorization:'Bearer test'}, admin={'x-admin-token':env.WARMTH_ADMIN_TOKEN};
  async function api(path,headers,body,status=200) {
    const r=await handler(new Request('https://local.test/functions/v1/llm/'+path,{
      method:body?'POST':'GET',headers,body:JSON.stringify(body)}));
    const out=await r.json();
    assert.equal(r.status,status,path+' '+JSON.stringify(out));
    return out;
  }
  const created=await api('forum/post',guestA,{board:'daily',title:'一起玩',author_name:'偽造的名稱'});
  await api('forum/comment',login,{post:created.id,body:'好啊',author_name:'會員'});
  await api('forum/comment',guestB,{post:created.id,body:'加一',anon:true});
  const thread=await api('forum/post?id='+created.id,guestA);
  assert.equal(thread.post.author_name,'訪客');
  assert.equal(thread.post.mine,true);
  assert.equal(thread.comments.length,2);
  assert.equal(thread.comments.filter(c=>c.anon).length,1);
  await api('forum/delete',guestB,{post:created.id},404);
  await api('forum/delete',guestA,{post:created.id});
  const starter={kind:'bundle',sku:'starter',channel:'manual'};
  const placed=await api('order',login,starter);
  assert.equal((await api('order',login,starter,409)).code,'LIMIT_PENDING');
  const confirm={code:placed.order.code};
  await api('admin/fulfill',admin,confirm);
  assert.equal((await api('admin/fulfill',admin,confirm)).already,true);
  await api('order',login,starter,409);
  const item={kind:'item',sku:'desk-dawn'};
  assert.equal((await api('spend',login,item)).coins,2000);
  await api('spend',login,item,409);
  assert.equal(await one(db,'select coins::int v from warmth_wallets where user_id=$1',member),2000);
  console.log('✓ llm 與 PostgreSQL 聯合測試，訪客和會員同串回覆、帳號限購、核銷及虹幣餘額');
});
