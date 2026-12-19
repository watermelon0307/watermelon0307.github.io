// Socket-only throwaway database. Never pass production credentials.
import {randomUUID} from 'node:crypto';
import {readdirSync,readFileSync} from 'node:fs';
import assert from 'node:assert/strict';
import {createRequire} from 'node:module';
export const modules=createRequire(import.meta.url)('../../os/trpg-modules.js');
export const uuid=randomUUID;
export const launch=async(run)=>{
  const host=process.env.PGHOST;
  if(!host?.startsWith('/')||process.env.PGHOSTADDR||process.env.PGSERVICE)throw Error('Use an isolated PostgreSQL socket for TABLE checks');
  const {Client}=await import(process.env.PG_MODULE||'pg');
  const db='warmth_table_'+uuid().replaceAll('-',''),clients=[];
  async function connect(database=db){
    const c=new Client({host,database,statement_timeout:20000});
    await c.connect();
    if(database===db)clients.push(c);
    return c;
  }
  const admin=await connect('postgres');
  await admin.query('CREATE DATABASE '+db+' ENCODING \'UTF8\' LC_COLLATE \'C\' LC_CTYPE \'C\' TEMPLATE template0');
  try{
    const pg=await connect();
    const root=new URL('../../supabase/migrations/',import.meta.url);
    const load=file=>pg.query(readFileSync(file,'utf8'));
    const chain=readdirSync(root).filter(f=>/^\d+_warmth_(link|friends)(_[a-z_]+)?\.sql$/.test(f)).sort();
    await load(new URL('../link-test/stub-auth.sql',import.meta.url));
    for(const file of chain)await load(new URL(file,root));
    const upgrade=()=>load(new URL('20270118_warmth_table.sql',root));
    await upgrade();await upgrade();
    const users=new Map();
    const login=async(k)=>{
      const c=await connect();
      if(!users.has(k)){
        const id=uuid();
        await pg.query('INSERT INTO auth.users(id,email) VALUES($1,$2)',[id,k+'@example.invalid']);
        users.set(k,id);
      }
      await c.query("select set_config('request.jwt.claim.sub',$1,false)",[users.get(k)]);
      await c.query("set role authenticated");
      const call=async(name,...args)=>{
        assert.match(name,/^[a-z_]+$/);
        const params=args.map((_,i)=>'$'+(i+1)).join(',');
        const r=await c.query('select public.warmth_link_'+name+'('+params+') as reply',args);
        return r.rows[0].reply;
      };
      const me=await call('hello','旅人 '+k);
      return {c,call,me,pid:me.id,uid:users.get(k),rpc:(op,...args)=>call('table_'+op,...args)};
    };
    const friend=async(a,b)=>pg.query('insert into public.warmth_link_friends(user_id,friend_id) values($1,$2),($2,$1) on conflict do nothing',[a.pid,b.pid]);
    const query=async(q,args)=>(await pg.query(q,args)).rows;
    await run({pg,upgrade,login,friend,query,connect});
  } finally{
    await Promise.all(clients.map(c=>c.end()));
    await admin.query('DROP DATABASE IF EXISTS '+db+' WITH (FORCE)');
    await admin.end();
  }
};
