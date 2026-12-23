"""Foreground delivery test on a disposable loopback cluster. See README.md.

There is no remote mode. Use real local executables and never read an account,
connection string or credential from the surrounding environment.
"""
import asyncio
import base64
import contextlib
import datetime as dt
import hashlib
import hmac
import json
import os
from pathlib import Path
import re
import secrets
import signal
import socket
import subprocess
import tempfile
import time
import uuid

from aiohttp import ClientSession, ClientTimeout, web

ROOT = Path(__file__).resolve().parents[2]
HOST = '127.0.0.1'
PATH = '/functions/v1/flow'
UTC = dt.timezone.utc


def require(ok, message):
    if not ok:
        raise RuntimeError(message)


def executable(name):
    file = Path(os.environ[name]).resolve(strict=True)
    require(file.is_file() and os.access(file, os.X_OK), 'Missing ' + name)
    return str(file)


def jwt(secret, role):
    def encoded(data):
        return base64.urlsafe_b64encode(data).rstrip(b'=')
    now = int(time.time())
    header = encoded(b'{"alg":"HS256","typ":"JWT"}')
    claims = dict(role=role, iss='supabase', iat=now, exp=now+54000)
    body = header + b'.' + encoded(json.dumps(claims).encode())
    return (body + b'.' + encoded(hmac.digest(secret.encode(), body, 'sha256'))).decode()


def port():
    with socket.socket() as s:
        s.bind((HOST, 0))
        return s.getsockname()[1]


def local_sql(url):
    # Keep production SQL identical except for the destination and the
    # actual clock. Only the foreground test is allowed to advance it.
    require(re.fullmatch(r'http://127\.0\.0\.1:\d{1,5}', url), 'Nonlocal destination')
    sql = (ROOT/'supabase/sql/flow.sql').read_text()
    cron = "select cron.schedule('warmth-flow-v1','* * * * *','select public.warmth_flow_tick()');"
    require(sql.count(cron) == 1 and sql.count('net.http_post(') == 1, 'Review schedule')
    sql = sql.replace('create extension if not exists pg_cron;', '').replace(cron, '')
    sql, count = re.subn(r'https://[a-z0-9]+\.supabase\.co/functions/v1/flow', url+PATH, sql)
    require(count == 1 and sql.count('http://') == 1 and 'https://' not in sql
            and 'cron.' not in sql, 'Review worker destination')
    return sql


class Lab:
    def __init__(self, work):
        self.work = Path(work)
        self.env = dict(PATH=os.environ['PATH'], HOME=work, LC_ALL='C.UTF-8', TZ='UTC', TMPDIR=work)
        self.pg = Path(os.environ['FLOW_PG_BIN']).resolve(strict=True)
        self.psql = executable('FLOW_PSQL')
        self.secret = secrets.token_hex(36)
        self.pw = secrets.token_hex(24)
        self.anon = jwt(self.secret, 'anon')
        self.children = []
        self.pgport, self.auth, self.rest, self.worker, gateway = [port() for _ in range(5)]
        require(len(set([self.pgport,self.auth,self.rest,self.worker,gateway])) == 5, 'Port collision')
        self.gateway = gateway
        self.url = f'http://{HOST}:{gateway}'
        self.lost = False
        self.drop = False
        self.replays = 0
        self.accepted = 0

    def process(self, name, cmd, env=None, wait=False, stdin=None):
        with open(self.work/(name+'.log'), 'ab') as log:
            p = subprocess.Popen(cmd, cwd=self.work, env={**self.env, **(env or {})},
                                 stdin=subprocess.PIPE if stdin is not None else subprocess.DEVNULL,
                                 stdout=log, stderr=log, start_new_session=True)
        self.children.append(p)
        if wait:
            p.communicate(input=stdin, timeout=60)
            self.check(name, p.returncode)
        return p

    def check(self, name, status):
        if status == 0:
            return
        # Child diagnostics may contain short-lived secrets. Report only
        # the process name, never the command line, raw request or log.
        raise RuntimeError(name + ' exited with code ' + str(status))

    def sql(self, sql):
        self.process('psql', [self.psql, '-Xq', '-U','postgres', '-d','postgres',
                     '-p',str(self.pgport),'-h',self.work,'-v','ON_ERROR_STOP=1'],
                     wait=True, stdin=sql.encode())

    async def ready(self, name, proc, number):
        for _ in range(300):
            if proc.poll() is not None:
                raise RuntimeError(name + ' stopped during initialization')
            try:
                _, writer = await asyncio.wait_for(asyncio.open_connection(HOST, number), 1)
                writer.close()
                await writer.wait_closed()
                return
            except (OSError, TimeoutError):
                await asyncio.sleep(.1)
        raise RuntimeError(name + ' did not start')

    async def launch(self):
        password = self.work/'password'
        password.write_text(self.pw+'\n')
        data = self.work/'data'
        self.process('init', [self.pg/'initdb','-D',data,'-U','postgres','--no-locale','--no-sync',
                     '-E','UTF8','--auth-local=trust','--auth-host=scram-sha-256','--pwfile='+str(password)],wait=True)
        password.unlink()
        p = self.process('postgres',[self.pg/'postgres','-D',data,'-h',HOST,'-k',self.work,
                         '-p',str(self.pgport),'-c','shared_preload_libraries=pg_net','-c','jit=off',
                         '-c','shared_buffers=16MB','-c','max_wal_size=160MB','-c','log_min_error_statement=panic'])
        await self.ready('postgres',p,self.pgport)
        self.sql(f"""
          create role anon nologin;
          create role authenticated nologin;
          create role service_role nologin bypassrls;
          create role authenticator login noinherit password '{self.pw}';
          create role supabase_auth_admin login createrole password '{self.pw}';
          create schema auth authorization supabase_auth_admin;
          create schema extensions;
          create extension if not exists pgcrypto schema extensions;
          create extension if not exists "uuid-ossp" schema extensions;
          alter role supabase_auth_admin set search_path=auth,public,extensions;
          grant anon,authenticated,service_role to authenticator;
          grant usage on schema auth,public,extensions to anon,authenticated,service_role,supabase_auth_admin;
        """)
        def uri(role):
            return f'postgres://{role}:{self.pw}@{HOST}:{self.pgport}/postgres?sslmode=disable'
        auth = self.process('auth',[executable('FLOW_AUTH')],dict(
            API_EXTERNAL_URL=self.url,GOTRUE_API_HOST=HOST,GOTRUE_API_PORT=str(self.auth),
            GOTRUE_SITE_URL=self.url,GOTRUE_JWT_SECRET=self.secret,GOTRUE_JWT_AUD='authenticated',
            GOTRUE_JWT_DEFAULT_GROUP_NAME='authenticated',GOTRUE_JWT_ADMIN_ROLES='service_role',
            GOTRUE_JWT_EXP='54000',GOTRUE_DB_DRIVER='postgres',
            GOTRUE_DB_DATABASE_URL=uri('supabase_auth_admin'),GOTRUE_DB_NAMESPACE='auth',
            GOTRUE_EXTERNAL_EMAIL_ENABLED='true',GOTRUE_MAILER_AUTOCONFIRM='true',
            GOTRUE_LOG_LEVEL='error',GOTRUE_DISABLE_SIGNUP='false'))
        await self.ready('auth',auth,self.auth)
        self.sql(local_sql(self.url))
        rest = self.process('rest',[executable('FLOW_POSTGREST'),'+RTS','-N1','-RTS'],dict(
            PGRST_SERVER_HOST=HOST,PGRST_SERVER_PORT=str(self.rest),PGRST_DB_URI=uri('authenticator'),
            PGRST_DB_SCHEMAS='public',PGRST_DB_ANON_ROLE='anon',PGRST_JWT_SECRET=self.secret,
            PGRST_LOG_LEVEL='error',PGRST_DB_POOL='5'))
        await self.ready('rest',rest,self.rest)
        wrapper=self.work/'worker.ts'
        entry=(ROOT/'supabase/functions/flow/index.ts').as_uri()
        wrapper.write_text("const serve=Deno.serve;\n"
                           f"Deno.serve=f=>serve({{hostname:'127.0.0.1',port:{self.worker},onListen:()=>{{}}}},f);\n"
                           f"await import({json.dumps(entry)});\n")
        edge=self.process('worker',[executable('FLOW_DENO'),'run','--no-lock','--no-remote','--no-config',
             '--allow-env',f'--allow-net={HOST}:{self.worker},{HOST}:{self.gateway}',
             '--allow-read='+str(ROOT),wrapper],dict(
                 SUPABASE_ANON_KEY=self.anon,SUPABASE_URL=self.url,
                 SUPABASE_SERVICE_ROLE_KEY=jwt(self.secret,'service_role'),
                 DENO_NO_UPDATE_CHECK='1',DENO_DIR=str(self.work/'deno')))
        await self.ready('worker',edge,self.worker)
        print('Ready: disposable PostgreSQL, pg_net, Auth, PostgREST and Deno')

    async def proxy(self, req):
        routes={PATH:(self.worker,PATH), '/rest/v1/rpc/warmth_flow_api':(self.rest,'/rpc/warmth_flow_api'),
                '/auth/v1/user':(self.auth,'/user'), '/auth/v1/signup':(self.auth,'/signup')}
        if req.path not in routes or req.query_string:
            return web.Response(status=404)
        number, route = routes[req.path]
        data = await req.read()
        headers = {k:req.headers[k] for k in ('Content-Type','Authorization','apikey') if k in req.headers}
        if 'Origin' in req.headers:
            headers['Origin']=req.headers['Origin']
        dispatch = (route == PATH and req.method=='POST' and 'Authorization' not in headers and
                    json.loads(data).get('action')=='dispatch')
        if dispatch and self.drop:
            self.drop=False
            self.lost=True
            return web.Response(status=503)
        dest=f'http://{HOST}:{number}{route}'
        async with self.http.request(req.method,dest,data=data,headers=headers,allow_redirects=False) as r:
            body = await r.read()
            status = r.status
        if dispatch and status==200:
            require(json.loads(body).get('saved') is True,'Unconfirmed delivery')
            self.accepted+=1
            # Send an exact duplicate to the local worker. Its already-used
            # dispatch must never produce a second completion.
            async with self.http.post(dest,data=data,headers=headers,allow_redirects=False) as duplicate:
                await duplicate.read()
                if duplicate.status==403:
                    self.replays+=1
        return web.Response(status=status,body=body,content_type='application/json')

    async def request(self, path, body, user=None, expect=200):
        headers={'apikey':self.anon}
        if user:
            headers['Authorization']='Bearer '+user
        async with self.http.post(self.url+path,json=body,headers=headers,allow_redirects=False) as r:
            require(r.status==expect, f'Unexpected HTTP {r.status} on {path} for '+body.get('action','signup'))
            return await r.json()

    async def run(self, minutes):
        async with ClientSession(timeout=ClientTimeout(total=20),trust_env=False) as self.http:
            app=web.Application(client_max_size=200000)
            app.router.add_route('*','/{path:.*}',self.proxy)
            runner=web.AppRunner(app,access_log=None)
            await runner.setup()
            try:
                await web.TCPSite(runner,HOST,self.gateway).start()
                await self.launch()
                await self.exercise(minutes)
            finally:
                await runner.cleanup()

    def close(self):
        for child in reversed(self.children):
            if child.poll() is None:
                with contextlib.suppress(ProcessLookupError):
                    os.killpg(child.pid,signal.SIGTERM)
        for child in reversed(self.children):
            try:
                child.wait(timeout=8)
            except subprocess.TimeoutExpired:
                with contextlib.suppress(ProcessLookupError):
                    os.killpg(child.pid,signal.SIGKILL)
                child.wait(timeout=4)


    async def verify_browser(self, job, session, ids, journal, records):
        # Session credentials exist only inside this fresh cluster and
        # are sent via stdin, never as a command line parameter or URL.
        runner=os.getenv('FLOW_LAB_BROWSER')
        if not runner:
            return
        require(runner in ('chromium','webkit','both'),'Unexpected browser')
        events=journal['events']
        first=next(e for e in events if e['event']=='dispatched')
        final=events[-1]
        retried=any(e['event']=='retry' for e in events)
        def millis(iso):
            moment=dt.datetime.fromisoformat(iso)-dt.datetime(1970,1,1,tzinfo=UTC)
            return moment//dt.timedelta(milliseconds=1)
        end=millis(final['at'])
        expected=dict(actions=len(events),retried=retried,ms=end-millis(first['due']),
                      recovery=(end-millis(first['at'])) if retried else None)
        # Calculate the expected combined timings from actual server
        # receipts independently from the browser analyzer. No synthetic
        # results or task inputs are used in the browser.
        observed={}
        for jid, entry in records.items():
            if jid not in ids:
                continue
            timeline=entry['events']
            if entry['state']=='cancelled':
                observed[jid]=dict(cancelled=True)
            else:
                sent=next(e for e in timeline if e['event']=='dispatched')
                observed[jid]=dict(ms=millis(timeline[-1]['at'])-millis(sent['due']),
                                   retry=sum(e['event']=='retry' for e in timeline))
        task=dict(api=self.url,anon=self.anon,identity=session,job=job,mine=ids,expected=expected,observed=observed)
        for browser in (['chromium','webkit'] if runner=='both' else [runner]):
            env=dict(self.env)
            for key in ['PLAYWRIGHT_MODULE','PLAYWRIGHT_BROWSERS_PATH','CHROMIUM_PATH','GSETTINGS_SCHEMA_DIR',
                        'XDG_DATA_DIRS','LD_LIBRARY_PATH','PLAYWRIGHT_SKIP_VALIDATE_HOST_REQUIREMENTS','FLOW_LAB_WIDTH',
                        'FLOW_LAB_HANDOFF','FLOW_LAB_COMPARE','CHROME_PATH']:
                if key in os.environ:
                    env[key]=os.environ[key]
            if os.getenv('FLOW_LAB_SHOTS') and browser=='chromium':
                env['FLOW_LAB_SHOTS']=str(Path(os.environ['FLOW_LAB_SHOTS']).resolve())
            if browser=='webkit':
                env['CHECK_WEBKIT']='1'
            process=await asyncio.create_subprocess_exec('node','tools/flow-lab/read-ui.mjs',
                stdin=asyncio.subprocess.PIPE,env=env,cwd=ROOT)
            try:
                await asyncio.wait_for(process.communicate(json.dumps(task).encode()),timeout=200)
                require(process.returncode==0,'Receipt page did not pass')
            finally:
                if process.returncode is None:
                    process.kill()
                    await process.wait()

    async def exercise(self, minutes):
        users=[]
        sessions={}
        for _ in range(2):
            account=await self.request('/auth/v1/signup', {
                'email':uuid.uuid4().hex+'@example.invalid', 'password':secrets.token_urlsafe(32)})
            require(account.get('expires_in',0)>60*minutes+180,'Short test session')
            users.append(account['access_token'])
            sessions[users[-1]]=dict(access_token=users[-1],user=dict(id=account['user']['id']))
        graph=json.loads(subprocess.check_output(['node','--input-type=module','-e',
            "import {chain} from './os/flow/graph.mjs';console.log(JSON.stringify(chain('Test','time','output')))"],
            cwd=ROOT,env=self.env,timeout=15))
        async def call(user, action, **kw):
            return (await self.request(PATH,dict(action=action,**kw),user))['result']
        await self.request(PATH,dict(action='list'),None,401)
        schedule = [0,0,0] if not minutes else [
            0,1,3,6,*[int(f*(minutes-1)) for f in [.02,.05,.1,.16,.25,.33,.5,.67,.75,.9,1]]]
        start=dt.datetime.now(UTC)
        jobs=[]
        for i, offset in enumerate(schedule):
            user=users[i%2]
            at=start+dt.timedelta(minutes=offset)
            job=dict(request=str(uuid.uuid4()),due=at.isoformat(timespec='milliseconds').replace('+00:00','Z'),
                     period=0,times=1,version=1,message='Clock check',graph=dict(graph,name=f'校時練習 {i+1:02d}'))
            result=await call(user,'submit',job=job)
            same=await call(user,'submit',job=job)
            require(result.get('id') and same['id']==result['id'],'Submit replay mismatch')
            jobs.append((user,result['id'],at))
        cancelled=jobs[1]
        await call(cancelled[0],'cancel',id=cancelled[1])
        await self.request(PATH,dict(action='journal',id=jobs[0][1]),users[1],409)
        print('Checked two accounts, submission retries, owner isolation and cancellation')
        ticks=max(1,minutes)
        for i in range(ticks):
            delay=(start+dt.timedelta(minutes=i,seconds=1)-dt.datetime.now(UTC)).total_seconds()
            if delay>0:
                await asyncio.sleep(delay)
            if i==3:
                self.drop=True
            # The current test process drives the deployed SQL tick directly.
            # pg_net sends the POST after commit, with an actual one-use ticket.
            self.sql('select public.warmth_flow_tick()')
            if i%30==0 or i in (4,7,ticks-1):
                print('Tick',i+1,'of',ticks,'accepted',self.accepted,'duplicates rejected',self.replays)
            if not minutes:
                continue
            # Check progress only on the due minutes. No repeated polling of
            # someone's task history or use of non-local endpoints.
            if i not in schedule and i%30!=0:
                continue
            for owner in users:
                rows=await call(owner,'list')
                own=[j for j in jobs if j[0]==owner]
                require({r['id'] for r in rows}=={j[1] for j in own},'Wrong account scope')
                for row in rows:
                    require(row['state']!='failed' and row['completed']<=1,'Error or repeated job')
        for _ in range(60):
            if self.replays==len(jobs)-1:
                break
            await asyncio.sleep(.4)
        require(self.accepted==self.replays==len(jobs)-1,'Wrong number of completions or rejected repeats')
        require(self.lost==bool(minutes),'Transport interruption was not exercised')
        sample=None
        journals=[]
        delays=[]
        retries=0
        for owner,job_id,at in jobs:
            journal=await call(owner,'journal',id=job_id)
            journals.append(journal)
            receipt=journal['events']
            if job_id==cancelled[1]:
                require(journal['state']=='cancelled' and journal['completed']==0 and
                        [r['event'] for r in receipt]==['submitted','cancelled'],'Cancelled job ran')
                continue
            require(journal['state']=='done' and journal['completed']==1,'Expected a completed job')
            require([e['revision'] for e in receipt]==list(range(1,journal['revision']+1)),'Missing revisions')
            actual=[e['event'] for e in receipt]
            if 'retry' in actual:
                retries+=1
            expected=['submitted','dispatched']+(['retry','dispatched'] if 'retry' in actual else [])
            require(actual==expected+['claimed','completed'],'Incorrect receipt sequence')
            result=await call(owner,'result',id=job_id)
            require(len(result['steps'])==3 and len(result['outputs'])==1,'Incomplete server result')
            executed=dt.datetime.fromisoformat(result['outputs'][0]['iso'].replace('Z','+00:00'))
            done=dt.datetime.fromisoformat(receipt[-1]['at'])
            lag=round((done-at).total_seconds()*1000)
            require(at-dt.timedelta(milliseconds=1)<=executed<=done+dt.timedelta(milliseconds=1)
                    and 0<=lag<275000,'Unexpected clock result')
            if sample is None or 'retry' in actual:
                sample=(job_id,sessions[owner],[j[1] for j in jobs if j[0]==owner],journal)
            delays.append(lag)
        require(retries==int(self.lost),'Missing or repeated recovery')
        subprocess.run(['node','tools/flow-lab/check-receipts.mjs'],cwd=ROOT,env=self.env,
                       input=json.dumps(journals).encode(),timeout=15,check=True)
        await self.verify_browser(*sample, dict(zip([job[1] for job in jobs],journals,strict=True)))
        print('PASS',json.dumps(dict(ticks=ticks,submitted=len(jobs),cancelled=1,accepted=self.accepted,
            rejected_replays=self.replays,transport_retries=retries,median_ms=sorted(delays)[(len(delays)-1)//2],
            longest_ms=max(delays),elapsed_s=round((dt.datetime.now(UTC)-start).total_seconds()))))


if __name__=='__main__':
    os.umask(0o077)
    minutes=int(os.getenv('FLOW_MINUTES','0'))
    require(minutes==0 or 12<=minutes<=720,'Use a smoke test or 12–720 minutes')
    def stop(*_):
        raise KeyboardInterrupt
    signal.signal(signal.SIGTERM,stop)
    with tempfile.TemporaryDirectory(prefix='flow-http-') as directory:
        lab=Lab(directory)
        try:
            asyncio.run(lab.run(minutes))
        finally:
            lab.close()
