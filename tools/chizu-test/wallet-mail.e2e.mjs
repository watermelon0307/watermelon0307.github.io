import assert from 'node:assert/strict';
import {withBrowser,overflow} from './browser.mjs';
import {oauthFixtures} from './one-read.mjs';

await withBrowser(async({open})=>{
  const p=await open({size:'small',path:'/chizu/#/ledger',init:()=>{
    if(top!==window)return;
    window.mailCalls=[];window.unexpected=[];
    const f=window.fetch.bind(window);
    window.fetch=async(url,o)=>{
      const u=new URL(url.url||url,location.href),host=u.hostname;
      if(host==='login.microsoftonline.com'&&u.pathname.endsWith('/token')){
        const body=new URLSearchParams(o.body);
        if(!body.get('code_verifier')||body.get('code')!=='only-a-test-code'||o.redirect!=='error')unexpected.push('pkce');
        return Response.json({access_token:'one-read-only-for-fixture',expires_in:900,scope:'Mail.Read'});
      }
      if(!['gmail.googleapis.com','graph.microsoft.com'].includes(host)){
        if(o?.headers?.Authorization?.includes('one-read')||host==='no-tracking.example')unexpected.push(host);
        return f(url,o);
      }
      if(o.headers.Authorization!=='Bearer one-read-only-for-fixture'||o.cache!=='no-store'||o.credentials!=='omit'||o.redirect!=='error'||o.method)unexpected.push('headers');
      mailCalls.push(u.href);
      if(host==='graph.microsoft.com'){
        return Response.json(u.pathname.endsWith('/messages')?
          {value:[{id:'two',subject:'發票 雜誌',receivedDateTime:'2026-01-01T11:00:00Z'}]}:
          {id:'two',body:{contentType:'html',content:'<img src="https://no-tracking.example/no"><p>實付金額 331</p>'}});
      }
      if(u.pathname.endsWith('/messages'))return Response.json({messages:[{id:'one'}]});
      if(u.searchParams.get('format')==='metadata')return Response.json({id:'one',internalDate:10,payload:{headers:[{name:'Subject',value:'書店收據'}]}});
      return Response.json({id:'one',payload:{mimeType:'text/plain',body:{data:btoa(unescape(encodeURIComponent('商家：書店\n實付金額 NT$ 219\n內文不上傳')))}}});
    };
  }});
  p.setDefaultTimeout(35000);
  await p.waitForSelector('.le-wallet');
  const mode={value:'partial'},consent=await oauthFixtures(p,mode);
  const text=t=>p.getByText(t,{exact:true}).last();
  const button=t=>p.getByRole('button',{name:t,exact:true}).last();
  const inbox=()=>p.evaluate(async()=>{await (await import('/chizu/modules/ledger/incoming.mjs')).incoming();});
  const query=()=>p.evaluate(()=>mailCalls);
  const records=()=>p.evaluate(async()=>(await import('/chizu/core/store.mjs')).store.all('expense'));
  const connect=async()=>{
    await p.getByLabel('公開的 Client ID',{exact:true}).last().fill('fixture.test');
    await button('授權並列出收據').click();
  };
  await inbox();
  await button('Gmail 或 Outlook').click();
  assert.equal(consent.length,0);
  assert.deepEqual(await overflow(p),[]);
  await connect();
  await text('尚未允許所需的唯讀權限。').waitFor();
  assert.deepEqual(await query(),[]);
  mode.value='wait';await connect();
  await button('中止連線').click();
  mode.value='ok';
  await button('Gmail 或 Outlook').click();
  await connect();
  await text('書店收據').waitFor();
  const q=consent.at(-1).searchParams;
  assert.equal(q.get('scope'),'https://www.googleapis.com/auth/gmail.readonly');
  assert.equal(q.has('include_granted_scopes'),false);
  assert.equal((await query()).some(x=>x.includes('format=full')),false);
  await text('書店收據').click();
  await p.waitForFunction(()=>document.querySelector('.le-incoming textarea')?.value.includes('219'));
  assert.equal((await query()).length,3);
  await button('預覽帳單').click();
  await button('確認記帳').waitFor();
  assert.deepEqual(await records(),[]);
  await button('確認記帳').click();
  await p.waitForFunction(()=>!document.querySelector('.le-incoming'));
  const rows=await records();
  assert.equal(rows.length,1);assert.equal(rows[0].amount,219);
  assert.doesNotMatch(JSON.stringify(rows),/內文不上傳|one-read-only/);
  await inbox();
  await button('Gmail 或 Outlook').click();await text('Outlook').click();await connect();
  await text('發票 雜誌').click();
  await p.waitForFunction(()=>document.querySelector('.le-incoming textarea')?.value.includes('331'));
  assert.equal((await query()).length,5);
  assert.equal(consent.at(-1).searchParams.get('code_challenge_method'),'S256');
  assert.equal(consent.at(-1).searchParams.get('scope'),'https://graph.microsoft.com/Mail.Read');
  await p.evaluate(async()=>{(await import('/chizu/core/settings.mjs')).settings.set('ai.localOnly',true);});
  await button('Gmail 或 Outlook').waitFor({state:'hidden'});
  assert.deepEqual(await p.evaluate(()=>unexpected),[]);
  assert.doesNotMatch(await p.evaluate(()=>JSON.stringify([localStorage,sessionStorage])),/one-read-only|內文不上傳|書店收據/);
  assert.deepEqual(p.errors,[]);assert.deepEqual(await overflow(p),[]);
  console.log('✓ 暫時授權與中止、唯讀與權限不足、兩家郵件、主旨後單選、預覽與確認、純本機模式');
});
