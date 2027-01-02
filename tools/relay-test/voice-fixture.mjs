// Disposable database and provider boundary. No audio, provider keys or
// network connections are used. The real llm handler drives real SQL calls.
import {readFile} from 'node:fs/promises';
import {randomUUID} from 'node:crypto';
import {makeHandler} from '../../supabase/functions/llm/index.ts';
export const speechPath = '/el/v1/text-to-speech/Voicetest0123';
export async function voiceFixture(factory=makeHandler) {
  const {PGlite}=await import(process.env.PGLITE_MODULE || '@electric-sql/pglite');
  const db = new PGlite();
  const uid=randomUUID();
  const val=async (q,values=[]) => (await db.query(q,values)).rows[0].result;
  await db.exec(`create schema auth;
    create table auth.users(id uuid primary key,email text);
    create function auth.uid() returns uuid language sql stable as $$ select null::uuid $$;
    create role anon; create role authenticated; create role service_role;
    insert into auth.users(id) values ('${uid}');`);
  for (const name of ['20261202_warmth_billing','20261207_warmth_tasks','20261213_warmth_chat_quota',
                      '20261228_warmth_daily_coins','20270107_warmth_voice_reservations',
                      '20270327_warmth_wallet_summary']) {
    await db.exec(await readFile(new URL('../../supabase/migrations/'+name+'.sql',import.meta.url),'utf8'));
  }
  await db.query('insert into public.warmth_wallets(user_id,coins,bonus) values($1,5000,0)',[uid]);
  const state={speech:0,begin:0,finish:0,mode:'normal',aborted:0,calls:[],lost:0,offline:0};
  const env={SUPABASE_URL:'https://account.test',SUPABASE_SERVICE_ROLE_KEY:'service-test',
    SUPABASE_ANON_KEY:'anon-test',WARMTH_ELEVEN_KEY:'voice-test',WARMTH_LLM_KEY:'text-test',
    WARMTH_PER_MIN:'100',WARMTH_VOICE_DAILY:'2000'};
  const send=(url,init={}) => handler(new Request('https://warmth.test/functions/v1/llm'+url,
      {method:'GET',headers:{authorization:'Bearer user-test'},...init}));
  const provider=async (input,options={})=>{
    const url=new URL(input);
    if (url.pathname.startsWith('/rest/v1/')) state.trace?.push(url.pathname.slice(9));
    if (url.hostname==='api.elevenlabs.io') {
      state.speech++;
      state.calls.push({path:url.pathname,headers:new Headers(options.headers),body:JSON.parse(options.body)});
      if (state.mode==='empty') return new Response(new Uint8Array());
      if (state.mode==='bad') return Response.json({error:'no audio'});
      if (state.mode==='rate') return new Response(null,{status:429});
      if (state.mode==='timed') return new Promise((resolve,reject)=>{
        options.signal.addEventListener('abort',()=>reject(options.signal.reason),{once:true});
      });
      if (state.mode==='timestamps') return Response.json({audio_base64:'AQIDBA==',alignment:{characters:['甲']}});
      const mode=state.mode;
      return new Response(new ReadableStream({
        start(controller) {
          state.controller=controller;
          if(mode==='wait') return;
          controller.enqueue(new Uint8Array([1,2]));
          if(mode==='open') return;
          controller.enqueue(new Uint8Array([3,4]));
          controller.close();
        },
        cancel() { state.aborted++; }
      }),{headers:{'content-type':'audio/mpeg','content-length':mode==='short'?'5':'4'}});
    }
    if (url.hostname!=='account.test') throw Error('not a fixture endpoint');
    if (url.pathname==='/auth/v1/user') {
      const auth=new Headers(options.headers).get('authorization');
      if (auth!=='Bearer user-test') return Response.json({error:'expired'},{status:401});
      return Response.json({id:uid,email:'account@test.local'});
    }
    if (url.pathname==='/rest/v1/warmth_caps') {
      if(state.capsFailed) return new Response('',{status:503});
      return Response.json((await db.query('select caps,pending,pending_at from public.warmth_caps where user_id=$1',[uid])).rows);
    }
    if (url.pathname==='/rest/v1/warmth_coin_tx') {
      if (url.searchParams.get('kind')==='eq.welcome') return Response.json([]);
      const rows=(await db.query(`select amount,bonus,balance,ref,kind,note,created_at from public.warmth_coin_tx
        where user_id=$1 order by id desc limit $2`,[uid,Number(url.searchParams.get('limit')||40)])).rows;
      return Response.json(rows);
    }
    if (url.pathname.startsWith('/rest/v1/rpc/')) {
      const fn=url.pathname.split('/').at(-1);
      const args=JSON.parse(options.body || '{}');
      const fns={
        warmth_coins_spend:['p_user','p_amount','p_kind','p_ref','p_note','p_cap','p_since'],
        warmth_coins_refund:['p_user','p_ref','p_amount','p_note'],
        warmth_voice_begin:['p_user','p_request','p_amount','p_chars','p_daily','p_cap'],
        warmth_voice_finish:['p_user','p_request','p_complete'],
        warmth_voice_recover:['p_user'],
        warmth_rc_since:['p_user','p_since'],
        warmth_cash_periods:['p_user','p_day','p_month'],
        warmth_wallet_snapshot:['p_user','p_limit'],
        warmth_wallet_summary:['p_user','p_today'],
        warmth_wallet_view:['p_user'],
        warmth_coin_month:['p_user','p_since']
      };
      if (!Object.hasOwn(fns,fn)) return new Response('',{status:404});
      if (state.missing===fn) return new Response('',{status:404});
      if (state.unavailable===fn) return new Response('',{status:503});
      if (fn==='warmth_voice_begin') state.begin++;
      if (fn==='warmth_voice_finish') {
        state.finish++;
        if(state.offline>0) {state.offline--;throw Error('offline');}
      }
      const params=fns[fn];
      const result=await val(`select public.${fn}(${params.map((k,i)=>'$'+(i+1)).join(',')}) result`,params.map(k=>args[k]));
      if (fn==='warmth_wallet_summary' && state.badSummary) return Response.json(state.badSummary);
      if (fn==='warmth_voice_finish' && state.lost>0) {state.lost--;throw Error('response lost');}
      if (fn==='warmth_voice_begin' && state.lostBegin) {state.lostBegin=false;throw Error('response lost');}
      return Response.json(result);
    }
    return Response.json([]);
  };
  const handler=factory({get:k=>env[k]},provider);
  const speak=(id=randomUUID(),opts={})=>send(speechPath+(opts.path || ''),{
    method:'POST',headers:{authorization:'Bearer user-test','x-warmth-voice-id':id,
      'content-type':'application/json',accept:'audio/mpeg'},
    body:JSON.stringify({text:opts.text??'早安'}),signal:opts.signal
  });
  return {
    db,uid,handler,provider,state,env,send,speak,
    balance:()=>val('select coins result from public.warmth_wallets where user_id=$1',[uid]),
    receipt:id=>val('select state result from public.warmth_voice_reservations where user_id=$1 and request_id=$2',[uid,id]),
    expire:id=>db.query("update public.warmth_voice_reservations set deadline=now()-'1 minute'::interval where request_id=$1",[id])
  };
}
