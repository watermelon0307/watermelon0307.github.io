// A real Chromium POST hits the real Edge Function and a disposable database.
// The image is generated locally. Simulate a lost response after paid work,
// then deliver an exact copy to an independent handler using the same DB.
import assert from 'node:assert/strict';
import {randomUUID} from 'node:crypto';
import {localBrowser} from '../check/browser-fixture.mjs';
import {withPostgres} from '../relay-test/postgres-fixture.mjs';
import {makeHandler} from '../../supabase/functions/ocr/index.ts';

await withPostgres(['20261237_warmth_fn_quota','20270112_warmth_ocr_receipts'],async(admin,connect)=>{
  const uid=randomUUID();
  await admin.query('insert into auth.users(id) values ($1)',[uid]);
  const forwarded=[],arrived=[],errors=[];
  const env={SUPABASE_URL:'https://auth.invalid',SUPABASE_SERVICE_ROLE_KEY:'fixture-service',
    SUPABASE_ANON_KEY:'fixture-public',GOOGLE_API_KEY:'fixture-google'};
  async function create(){
    const c=await connect();
    await c.query('set role service_role');
    return makeHandler({get:k=>env[k]},async (url,init)=>{
      assert.equal(init.redirect,'error');
      if (url===env.SUPABASE_URL+'/auth/v1/user'){
        assert.equal(init.headers.Authorization,'Bearer fixture.user.token');
        return Response.json({id:uid});
      }
      if (url===env.SUPABASE_URL+'/rest/v1/rpc/warmth_ocr_claim'){
        const row=JSON.parse(init.body);
        assert.deepEqual(Object.keys(row).sort(),['p_dispatch','p_per_day','p_per_min','p_user']);
        const result=await c.query('select public.warmth_ocr_claim($1,$2,$3,$4) as receipt',
          [row.p_user,row.p_dispatch,row.p_per_min,row.p_per_day]);
        return Response.json(result.rows[0].receipt);
      }
      assert.equal(url,'https://vision.googleapis.com/v1/images:annotate');
      const request=JSON.parse(init.body).requests[0];
      assert.equal(init.headers['X-Goog-Api-Key'],'fixture-google');
      assert.equal(request.features[0].type,'DOCUMENT_TEXT_DETECTION');
      assert.ok(request.image.content.length>50);
      forwarded.push(url);
      return Response.json({responses:[{fullTextAnnotation:{text:'模擬辨識成功'}}]});
    });
  }
  const pair=await Promise.all([create(),create()]);
  let interrupt=true,replay=null;
  const world=await localBrowser(undefined,[],{
    async serve(req,res,path){
      if(path==='fixture-ocr'){
        res.writeHead(200,{'content-type':'text/html; charset=utf-8'}).end('<!doctype html><title>loopback OCR</title>');
        return true;
      }
      if(path!=='functions/v1/ocr')return false;
      try{
        assert.equal(req.method,'POST');
        let bytes='';
        for await(const chunk of req)bytes+=chunk;
        const data=JSON.parse(bytes);
        assert.equal(data.kind,'doc');
        assert.ok(data.dispatch);
        const make=()=>new Request(env.SUPABASE_URL+'/functions/v1/ocr',{method:'POST',headers:req.headers,body:bytes});
        if(!replay)replay=make;
        const handler=pair[arrived.length%2];
        arrived.push(data.dispatch);
        const result=await handler(make());
        if(interrupt && result.ok)req.socket.destroy();
        else res.writeHead(result.status,Object.fromEntries(result.headers)).end(await result.text());
      }catch(e){errors.push(e);res.writeHead(500).end();}
      return true;
    }
  });
  const {page,base}=world;
  page.on('pageerror',error=>errors.push(error));
  try{
    await page.goto(base+'/fixture-ocr');
    await page.addScriptTag({url:base+'/os/ocr.js'});
    await page.evaluate(async()=>{
      window.YOWEN_AUTH_CONFIG={supabaseUrl:location.origin,supabasePublishableKey:'fixture-public'};
      window.YowenID={accessToken:async()=>'fixture.user.token'};
      WarmthOCR.setConfig({mode:'server',key:'unused'});
      const canvas=document.createElement('canvas');
      canvas.width=120;canvas.height=60;
      canvas.getContext('2d').fillRect(4,3,18,36);
      const blob=await new Promise(ok=>canvas.toBlob(ok,'image/png'));
      window.scan=fresh=>WarmthOCR.read(blob,{kind:'doc',fresh}).then(
        result=>result.text,e=>e.code||'unknown');
    });
    const group=await page.evaluate(()=>Promise.all(Array.from({length:12},()=>scan(false))));
    assert.ok(group.length===12 && group.every(r=>['unconfirmed','duplicate'].includes(r)));
    const copies=arrived.length;
    assert.ok(copies>=1);
    assert.equal(new Set(arrived).size,1);
    assert.equal(forwarded.length,1);
    assert.equal(await page.evaluate(()=>scan(false)),'stopped');
    assert.equal(arrived.length,copies);
    // The browser may stop on the first lost response. Explicit replays
    // ensure both instances re-check the same receipt in every browser build.
    const repeats=await Promise.all(pair.map(handler=>handler(replay())));
    assert.deepEqual(repeats.map(r=>r.status),[409,409]);
    assert.equal(forwarded.length,1);
    interrupt=false;
    const again=await page.evaluate(()=>Promise.all([scan(true),scan(true),scan(true)]));
    assert.deepEqual(again,['模擬辨識成功','模擬辨識成功','模擬辨識成功']);
    assert.equal(await page.evaluate(()=>scan(false)),'模擬辨識成功');
    assert.equal(new Set(arrived).size,2);
    assert.equal(forwarded.length,2);
    const totals=await admin.query(`select
      (select count(*)::int from public.warmth_ocr_receipts where user_id=$1) as receipts,
      (select sum(n)::int from public.warmth_fn_hits where user_id=$1 and fn='ocr') as usage`,[uid]);
    assert.deepEqual(totals.rows,[{receipts:2,usage:2}]);
    assert.deepEqual(errors,[]);
    console.log('✓ 12 次讀取，回應中斷前後收到',copies,'個 HTTP 副本，強制重播兩次，總共送出一次');
    console.log('✓ 手動重讀三次共用新編號，兩輪合計兩張收據與兩次轉送');
  }finally{
    await world.browser.close();
    world.srv.close();
  }
});
