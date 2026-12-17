// Continue the corrected, divergent device-B scenario through the local
// message writer, manual batch, official client, gateway and real quota RPCs.
// Auth, cloud storage, PostgREST transport and the two model endpoints are
// fixtures. The browser's network remains restricted to the loopback app.
import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
import {makeHandler} from '../../supabase/functions/llm/index.ts';
import {withPostgres} from '../relay-test/postgres-fixture.mjs';
import {owner} from './local-app.mjs';

const migrations=['20261202_warmth_billing','20261207_warmth_tasks','20261213_warmth_chat_quota',
  '20261228_warmth_daily_coins','20261233_warmth_charge_reuse','20270107_warmth_voice_reservations',
  '20270110_warmth_quota_receipts'];
const official=await readFile(new URL('../../yw-official.js',import.meta.url),'utf8');
const question='請核對最後確認的讀書會時間';
const answer='讀書會改到週日 15 時了。';
const endpoint='/functions/v1/llm/v1/chat/completions';

function packet(content,finish=null){
  return 'data: '+JSON.stringify({choices:[{index:0,delta:{content},finish_reason:finish}]})+'\n\n';
}

export async function verifyStudyLedger(device,base,dates){
  const p=device.page;
  const out={clientRequests:0,attempts:[],correctContexts:0,holds:0,adjustments:0};
  await withPostgres(migrations,async(admin,connect)=>{
    const client=await connect();
    await admin.query('insert into auth.users(id) values($1)',[owner]);
    await client.query('set role service_role');
    const env={SUPABASE_URL:base,SUPABASE_ANON_KEY:'local',SUPABASE_SERVICE_ROLE_KEY:'local-service',
      WARMTH_LLM_BASE:'https://model.invalid/v1',WARMTH_LLM_KEY:'local-model',
      WARMTH_MODEL_BASIC:'study-primary',WARMTH_MODEL_FALLBACK:'study-backup',WARMTH_UP_TIMEOUT_MS:'15000'};
    const entered=Promise.withResolvers(),release=Promise.withResolvers(),received=Promise.withResolvers();
    const issues=[];
    const handler=makeHandler({get:k=>env[k]},async(url,init={})=>{
      const u=new URL(url),fn=u.pathname.split('/').at(-1);
      if(u.origin===base&&u.pathname==='/auth/v1/user')return Response.json({id:owner});
      if(u.origin==='https://model.invalid'&&fn==='completions'){
        const input=JSON.parse(init.body);
        const text=JSON.stringify(input.messages);
        const clean=text.replace('原本記成「'+dates.sat+'」是錯的','');
        const correct=clean.includes(dates.sun)&&!clean.includes(dates.sat)&&!clean.includes(dates.mon)&&
          !/device-A-only|must-stay-local|unsubmitted-note/.test(clean)&&clean.includes(question);
        if(correct)out.correctContexts++;
        out.attempts.push(input.model);
        if(input.model==='study-primary'){
          entered.resolve();
          await release.promise;
          return new Response('temporary outage',{status:503});
        }
        if(input.model!=='study-backup')return new Response('unknown fixture',{status:400});
        return new Response(packet(answer.slice(0,5))+packet(answer.slice(5),'stop')+'data: [DONE]\n\n',
          {headers:{'content-type':'text/event-stream; charset=utf-8'}});
      }
      if(u.origin!==base)throw Error('Unexpected non-fixture service');
      if(!u.pathname.includes('/rpc/'))return Response.json([]);
      const a=JSON.parse(init.body||'{}');
      if(fn==='warmth_consume2'){
        out.holds++;
        out.held=a.p_cost;
        const {rows}=await client.query('select public.warmth_consume2($1,$2,$3,$4,$5,$6,$7,$8,$9) result',
          [a.p_user,a.p_bucket,a.p_cat,a.p_cost,a.p_limit,a.p_month_prefix,a.p_month_limit,a.p_charge,a.p_pack]);
        return Response.json(rows[0].result);
      }
      if(fn==='warmth_settle'){
        out.adjustments++;
        const {rows}=await client.query('select public.warmth_settle($1,$2) result',[a.p_charge,a.p_cost]);
        out.returned=rows[0].result.back;
        return Response.json(rows[0].result);
      }
      return new Response(null,{status:404});
    });
    await p.route(base+endpoint,async route=>{
      try{
        const request=route.request(),payload=request.postDataJSON();
        out.clientRequests++;
        assert.equal(request.method(),'POST');
        assert.ok(payload.stream&&payload.warmth?.id&&payload.warmth?.k==='chat');
        assert.equal(payload.warmth.len,'story');
        const headers=await request.allHeaders();
        const fakeToken=await p.evaluate(()=>window.YowenID.accessToken());
        assert.ok(headers.authorization==='Bearer '+fakeToken,'Expected the fixture session');
        const res=await handler(new Request(base+endpoint,{method:'POST',headers:{
          'content-type':'application/json',authorization:headers.authorization
        },body:request.postData()}));
        const bytes=Buffer.from(await res.arrayBuffer());
        out.status=res.status;
        out.backup=res.headers.get('x-warmth-fallback')==='backup';
        await route.fulfill({status:res.status,headers:Object.fromEntries(res.headers),body:bytes});
        received.resolve();
      }catch(error){
        issues.push(error.message);
        entered.resolve();
        received.resolve();
        await route.fulfill({status:400,body:'{"error":{"message":"local fixture rejected request"}}'});
      }
    });
    const initChat=()=>p.evaluate(()=>{
      YWVecMemApp.data.tuning.chat.voiceMessageChance=0;
      window.studyCall=async(path,body,method='POST')=>{
        const res=await fetch('/api/conversations/books'+path,{method,headers:{'content-type':'application/json'},body:JSON.stringify(body)});
        if(!res.ok)throw Error('Local conversation response '+res.status);
        return res.json();
      };
    });
    await initChat();
    const saved=await p.evaluate(async question=>{
      await studyCall('',{settings:{burst:'manual'}},'PUT');
      const sent=await studyCall('/messages',{text:question,operationId:'study-received-twice'});
      await __yuwenLocal.flush();
      return sent.id;
    },question);
    assert.ok(saved);
    await p.reload({waitUntil:'domcontentloaded'});
    await device.attach();
    await initChat();
    out.resumed=await p.evaluate(async()=>{
      const {n,mode,until}=await studyCall('/burst',undefined,'GET');
      return {n,mode,until};
    });
    assert.deepEqual(out.resumed,{n:1,mode:'manual',until:0});
    assert.equal(out.clientRequests,0);
    // The cloud experiment activated the synthetic account after boot.
    // Load the production connector once with that loopback identity.
    await p.evaluate(()=>{delete window.YWOfficial;});
    await p.addScriptTag({content:official});
    let timer;
    const timeout=new Promise((_,fail)=>{
      timer=setTimeout(()=>fail(Error('Study gateway stalled '+JSON.stringify({out,issues}))),25000);
    });
    try{
      const local=await p.evaluate(async ({question,saved})=>{
        const a=YWVecMemApp;
        const provider=new study.mdA('warmth-official',YWOfficial.v1,'warmth-binary',false,false);
        const stream=provider.stream.bind(provider);
        provider.stream=(input,write,tools)=>input.purpose==='chat'?stream(input,write,tools):Promise.resolve('');
        a.llm.get=()=>provider;
        YWLen.set('story');
        window.studyPending=0;
        addEventListener('yw-official-settlement-pending',()=>studyPending++);
        const data={text:question,operationId:'study-received-twice'};
        const replay=await studyCall('/messages',data);
        const first=await studyCall('/burst',{});
        return {duplicate:replay.dup===true&&replay.id===saved,accepted:first.went};
      },{question,saved});
      assert.deepEqual(local,{duplicate:true,accepted:true});
      await Promise.race([entered.promise,timeout]);
      assert.deepEqual(issues,[]);
      const again=await p.evaluate(()=>studyCall('/burst',{}));
      assert.equal(again.went,false);
      release.resolve();
      await Promise.race([received.promise,timeout]);
      assert.deepEqual(issues,[]);
      assert.equal(out.status,200);
      assert.ok(out.backup);
      assert.deepEqual(out.attempts,['study-primary','study-backup']);
      assert.equal(out.correctContexts,2);
      assert.equal(out.clientRequests,1);
      assert.equal(out.holds,1);
      assert.equal(out.adjustments,1);
      await p.waitForFunction(answer=>!!YWVecMemApp.db.get(
        "select id from messages where conversation_id='books' and sender='reader' and deleted_at is null and content=?",answer),answer);
      out.pending=await p.evaluate(async()=>{await __yuwenLocal.flush();return studyPending;});
      assert.equal(out.pending,0);
      const {rows:[ledger]}=await admin.query(
        'select count(*)::int receipts,sum(cost)::int net from warmth_charges where user_id=$1',[owner]);
      assert.deepEqual(ledger,{receipts:1,net:1});
      assert.equal(out.held-out.returned,ledger.net);
      Object.assign(out,ledger);
      const {rows:[usage]}=await admin.query(
        "select sum(used)::int n from warmth_usage where user_id=$1 and cat='chat'",[owner]);
      assert.equal(usage.n,ledger.net);
      await p.reload({waitUntil:'domcontentloaded'});
      await device.attach();
      await initChat();
      out.remaining=await p.evaluate(async()=>(await studyCall('/burst',undefined,'GET')).n);
      assert.equal(out.remaining,0);
      out.reopened=await p.evaluate(([question,answer])=>{
        const count=(text,sender)=>YWVecMemApp.db.get(
          "select count(*) n from messages where conversation_id='books' and sender=? and content=? and deleted_at is null",
          sender,text).n;
        return {question:count(question,'user'),answer:count(answer,'reader')};
      },[question,answer]);
      assert.deepEqual(out.reopened,{question:1,answer:1});
    }finally{clearTimeout(timer);release.resolve();}
  });
  return out;
}
