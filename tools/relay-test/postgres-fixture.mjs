// Run only as an unprivileged user. Uses a new private Unix socket and a
// disposable cluster. Never reads a connection string or an existing database.
import {execFile,spawn} from 'node:child_process';
import {promisify} from 'node:util';
import {mkdtemp,readFile,rm} from 'node:fs/promises';
import {join} from 'node:path';
import {strict as assert} from 'node:assert';
import {once} from 'node:events';
import {initLocale} from './pg-locale.mjs';

export async function withPostgres(migrations, test) {
  const {Client}=await import(process.env.PG_MODULE || 'pg');
  const bin=process.env.PG_BIN || '';
  const sock=await mkdtemp('/tmp/warmth-pg-');
  const data=join(sock,'data'),user='warmth_test',port=54417;
  const env={PATH:process.env.PATH,LANG:'C',LC_ALL:'C',HOME:sock};
  const clients=[];
  let server,exit;
  try {
    await initLocale(async(flags)=>{
      await rm(data,{recursive:true,force:true});
      await promisify(execFile)(join(bin,'initdb'),['-D',data,'--no-sync','-U',user,
        '--auth-local=trust','--auth-host=reject',...flags],{env,timeout:30000});
    });
    server=spawn(join(bin,'postgres'),['-D',data,'-k',sock,'-h','','-p',String(port),
      '-c','statement_timeout=12000','-c','unix_socket_permissions=0700','-c','max_connections=35'],
      {env,stdio:['ignore','ignore','pipe']});
    exit=once(server,'exit');
    await new Promise((resolve,reject)=>{
      let output='';
      const timer=setTimeout(()=>reject(Error('Local PostgreSQL did not start')),20000);
      server.once('error',err=>{clearTimeout(timer);reject(err);});
      server.once('exit',()=>{clearTimeout(timer);reject(Error(output));});
      server.stderr.setEncoding('utf8');
      server.stderr.on('data',data=>{
        output=(output+data).slice(-3500);
        if(output.includes('ready to accept connections')) {clearTimeout(timer);resolve();}
      });
    });
    async function connect() {
      const c=new Client({host:sock,port,user,database:'postgres',ssl:false,
        password:'',connectionTimeoutMillis:5000,application_name:'warmth-fixture'});
      clients.push(c);
      await c.connect();
      return c;
    }
    const admin=await connect();
    const {rows:[info]}=await admin.query(
      "select current_setting('server_version') version, current_setting('listen_addresses') hosts, current_setting('data_directory') path");
    assert.equal(info.hosts,'');
    assert.equal(info.path,data);
    console.log('PostgreSQL',info.version,'· private Unix socket');
    await admin.query(`create schema auth;
      create table auth.users(id uuid primary key,email text);
      create function auth.uid() returns uuid language sql stable as $$ select null::uuid $$;
      create role anon; create role authenticated; create role service_role;`);
    for(const name of migrations) {
      assert.match(name,/^[a-z0-9_]+$/i);
      await admin.query(await readFile(new URL('../../supabase/migrations/'+name+'.sql',import.meta.url),'utf8'));
    }
    await test(admin,connect);
  } finally {
    await Promise.allSettled(clients.map(c=>c.end()));
    if (server?.pid && server.exitCode===null && server.signalCode===null) {
      server.kill('SIGINT');
      await exit;
    }
    // sock is the directory we created above, never user-supplied.
    await rm(sock,{recursive:true,force:true});
  }
}
