// Real loopback SQLite wallet. Never touch a user account or bill a model.
import assert from 'node:assert/strict';
import {withAngel} from './angel-fixture.mjs';

await withAngel(async (page,base)=>{
  const setup=await page.evaluate(async()=>{
    const db=window.YWVecMemApp.db;
    const id='shop-reader';
    angelAdd(id);
    db.setSetting('wallet_user',10000);
    for(const room of ['main','side'])
      db.run("INSERT INTO conversations(id,type,members,settings,created_at) VALUES(?,'direct',?,?,?)",room,
        JSON.stringify([id]),JSON.stringify(room==='main'?{}:{branchOf:'main'}),Date.now());
    const mall=await api('life/mall');
    const item=mall.items.find(x=>x.category==='服飾'&&x.price>0&&x.price<=1800);
    if(!item)throw Error('Missing fixture');
    const request=window.fetch;
    let hold,release;
    const orders=[],reads=[];
    const take=()=>{
      const counts=q=>db.get('SELECT COUNT(*) AS n FROM '+q).n;
      return [db.getSetting('wallet_user'),counts('inventory'),counts("collection WHERE kind='gift_op'"),
        counts("pay_tx WHERE kind='b9_mall'")];
    };
    window.cart={
      orders,reads,item,take,id,checks:0,
      pause(){this.held=false;hold=new Promise(ok=>{release=()=>{hold=null;ok()}})},
      release:()=>release(),
      open:(turn,qty=1)=>YWShopAgent.handleMessage({id:turn,conversationId:'side',sender:id,kind:'text',
        content:'[[代購 商品='+item.name+' 數量='+qty+' 給=我]]'})
    };
    window.fetch=async(url,opt)=>{
      if(typeof url==='string'){
        if(url.startsWith('/api/theater/gate')){
          if(hold){cart.held=true;await hold;}
          if(cart.offline)throw new TypeError('offline');
        }
        if(url.startsWith('/api/life/mall?view=agent-receipt')){
          ++cart.checks;
          if(cart.holdRead)throw new TypeError('offline');
        }
        if(url==='/api/life/mall/buy')orders.push(JSON.parse(opt.body));
        if(url.startsWith('/api/characters')||url.startsWith('/api/conversations'))reads.push(url);
      }
      const result=await request.call(window,url,opt);
      if(url==='/api/life/mall/buy' && cart.drop){
        cart.drop=false;
        if(!result.ok)cart.bad=result.status;
        throw new TypeError('Lost response');
      }
      return result;
    };
    return {before:take(),price:item.price};
  });
  const open=async(turn,qty=1)=>{
    assert.ok(await page.evaluate(([key,n])=>cart.open(key,n),[turn,qty]));
    await page.waitForSelector('.ywd-card.on [data-k=yes]:not(:disabled)');
  };
  const waitDone=()=>page.waitForSelector('.ywd-card .ywd-st');
  await open('one');
  await page.evaluate(()=>{
    cart.pause();
    const b=document.querySelector('.ywd-card [data-k=yes]');
    b.click();
    b.click();
  });
  await page.evaluate(()=>cart.release());
  await waitDone();
  const actual=await page.evaluate(()=>({after:cart.take(),sent:cart.orders.length,keys:new Set(cart.orders.map(x=>x.opId)).size}));
  console.log('Virtual wallet',JSON.stringify({setup,actual}));
  const [total,items,ops,tx]=setup.before;
  assert.deepEqual(actual,{after:[total-setup.price,items+1,ops+1,tx+1],sent:1,keys:1});
  const totalNow=()=>page.evaluate(()=>cart.take());
  const idle=async()=>page.waitForSelector('.ywd-card',{state:'detached'});
  const dismiss=async()=>{
    await page.evaluate(()=>document.querySelector('.ywd-card [data-k=close]')?.click());
    await idle();
  };
  const press=()=>page.evaluate(()=>document.querySelector('.ywd-card [data-k=yes]').click());
  const count=()=>page.evaluate(()=>cart.orders.length);
  await page.waitForFunction(()=>YWVecMemApp.db.get("SELECT COUNT(*) n FROM messages WHERE conversation_id='side' AND kind='system'").n===1);
  const firstReview=await page.evaluate(async()=>{
    const raw=cart.orders[0];
    const again=await api('life/mall/buy',raw);
    const different=await fetch('/api/life/mall/buy',{method:'POST',
      headers:{'Content-Type':'application/json'},body:JSON.stringify({...raw,assisted:{...raw.assisted,quantity:2}})});
    const accidental=await fetch('/api/life/mall/buy',{method:'POST',
      headers:{'Content-Type':'application/json'},body:JSON.stringify({...raw,opId:'assist-never-sent'})});
    const text=document.querySelector('.ywd-card').textContent;
    const rows=YWVecMemApp.db.all("SELECT conversation_id id FROM messages WHERE kind='system' AND content LIKE '%模擬元%'");
    return {replay:again.again,changed:different.status,unapproved:accidental.status,rows,amount:cart.take(),
      reads:cart.reads.filter(url=>url==='/api/characters'||url==='/api/conversations').length,
      described:text.includes('模擬元')&&!text.includes('虹幣')};
  });
  assert.deepEqual(firstReview,{replay:true,changed:409,unapproved:403,rows:[{id:'side'}],amount:actual.after,reads:0,described:true});
  await dismiss();

  // No changed quantity, cancellation, account switch or withdrawn grant
  // during the preflight can get through to a purchase.
  for(const kind of ['cancel','revoke','session']){
    const sent=await count();
    await open(kind);
    await page.evaluate(()=>{
      cart.pause();
      document.querySelector('.ywd-card [data-k=yes]').click();
    });
    await page.waitForFunction(()=>cart.held);
    await page.evaluate(kind=>{
      if(kind==='revoke')YWShopAgent.setPerm(cart.id,false);
      if(kind==='cancel')document.querySelector('.ywd-card [data-k=cancel]').click();
      if(kind==='session'){
        cart.owner=localStorage.getItem('yowen_session');
        localStorage.setItem('yowen_session',JSON.stringify({id:'u_other'}));
      }
      cart.release();
    },kind);
    await idle();
    console.log('cancelled',kind);
    await page.evaluate(kind=>{
      if(kind==='revoke')YWShopAgent.setPerm(cart.id,true);
      if(kind==='session')localStorage.setItem('yowen_session',cart.owner);
    },kind);
    assert.equal(await count(),sent,kind);
    assert.deepEqual(await totalNow(),actual.after,kind);
  }
  // A declined card in an isolated or quiet conversation must never
  // become a memory hint in another branch, even if it arrived first.
  const history=()=>page.evaluate(()=>JSON.parse(localStorage.getItem('yw_daigou_v1')).log);
  const firstLog=await history();
  assert.equal(firstLog[0].room,'side');
  const setPolicy=opts=>page.evaluate(opts=>YWVecMemApp.db.run("UPDATE conversations SET settings=? WHERE id='side'",
    JSON.stringify({branchOf:'main',...opts},null,2)),opts);
  for(const [key,opts]of Object.entries({quiet:{quiet:true},isolated:{noRecall:true},changed:{}})){
    await setPolicy(opts);
    await open(key);
    if(key==='changed')await setPolicy({noRecall:true});
    await page.evaluate(()=>document.querySelector('.ywd-card [data-k=no]').click());
    await idle();
    assert.deepEqual(await history(),firstLog,key);
  }
  await setPolicy({});
  await open('no-limits');
  await page.evaluate(()=>{cart.offline=true;});
  await press();
  await page.waitForSelector('.ywd-card .ywd-err');
  assert.deepEqual(await totalNow(),actual.after);
  await page.evaluate(()=>{
    cart.offline=false;
    document.querySelector('.ywd-card [data-k=no]').click();
  });
  await idle();

  // A failure on the second actual SQL insert rolls back the whole card.
  const expected=actual.after;
  const beforeWear=await page.evaluate(()=>{
    const db=YWVecMemApp.db;
    cart.clothes=(()=>db.get("SELECT COUNT(*) n FROM collection WHERE kind='wardrobe'").n);
    cart.beforeWear=cart.clothes();
    db.run("CREATE TRIGGER qa_fail BEFORE INSERT ON pay_tx WHEN NEW.kind='b9_mall' AND (SELECT COUNT(*) FROM pay_tx WHERE kind='b9_mall')>1 BEGIN SELECT RAISE(ABORT,'fixture stop'); END");
    return cart.beforeWear;
  });
  console.log('gate failed closed');
  await open('atomic',2);
  await press();
  await page.waitForSelector('.ywd-card [data-k=verify]:not(:disabled)');
  assert.deepEqual(await totalNow(),expected);
  assert.equal(await page.evaluate(()=>cart.clothes()),beforeWear);
  await page.evaluate(()=>YWVecMemApp.db.run('DROP TRIGGER qa_fail'));
  await dismiss();

  // Drop only the response after a real commit. Do not submit another order.
  const before=await count();
  console.log('batch rolled back');
  await open('delivery',2);
  await page.evaluate(()=>{cart.drop=true;cart.holdRead=true;});
  await press();
  await page.waitForSelector('.ywd-card [data-k=verify]:not(:disabled)');
  assert.equal(await count(),before+1);
  await page.evaluate(()=>{
    cart.holdRead=false;
    document.querySelector('.ywd-card [data-k=verify]').click();
  });
  await waitDone();
  const last=await page.evaluate(()=>({receipts:cart.checks,spent:JSON.parse(localStorage.getItem('yw_daigou_v1')).spent.d,
    amount:cart.take(),wardrobe:cart.clothes(),attempts:cart.orders.length,model:sim.calls}));
  const final=[total-3*setup.price,items+3,ops+2,tx+3];
  assert.deepEqual(last,{receipts:3,spent:3*setup.price,amount:final,wardrobe:beforeWear+2,attempts:before+1,model:0});
  console.log('Atomic purchases, read-only receipt recovery, cancellation, revocation and branch isolation',JSON.stringify(last));
  await dismiss();
  // Navigate away before the UI can confirm the last receipt. Its cap
  // counter must survive even when the local history mirror lags behind.
  await open('leave');
  await page.evaluate(()=>{cart.drop=true;cart.holdRead=true;});
  await press();
  await page.waitForSelector('.ywd-card [data-k=verify]:not(:disabled)');
  assert.equal(await page.evaluate(()=>JSON.parse(localStorage.getItem('yw_daigou_v1')).spent.d),3*setup.price);
  await page.goto(base+'/index.html?from=intro',{waitUntil:'domcontentloaded'});
  await page.waitForFunction(()=>window.__yuwenLocal?.ok&&window.WarmthOS?.homeReady,null,{timeout:45000});
  const recovered=await page.evaluate(async()=>{
    const db=YWVecMemApp.db;
    const response=await fetch('/api/life/mall?view=agent-receipt&op=assist-leave');
    const report=await response.json();
    return [db.getSetting("shop:spent").d,response.status,report.assisted?.quantity,report.balance,db.get("SELECT COUNT(*) n FROM pay_tx WHERE kind='b9_mall'").n];
  });
  assert.deepEqual(recovered,[4*setup.price,200,1,final[0]-setup.price,tx+4]);
});
