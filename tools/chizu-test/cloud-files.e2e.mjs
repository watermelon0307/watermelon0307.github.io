import assert from 'node:assert/strict';
import {withBrowser,overflow} from './browser.mjs';
import {oauthFixtures} from './one-read.mjs';
await withBrowser(async({open})=>{
  const p=await open({path:'/chizu/#/media',size:'small',init:()=>{
    const f=window.fetch.bind(window);window.driveCalls=[];window.errorsDrive=[];
    window.fetch=async(url,o)=>{
      const u=new URL(url.url||url,location.href);
      const record=(name)=>driveCalls.push(name);
      if(u.hostname==='login.microsoftonline.com'&&u.pathname.endsWith('/token')){
        return Response.json({access_token:'one-read-only-for-fixture',scope:'Files.Read',expires_in:600});
      }
      if(['www.googleapis.com','graph.microsoft.com'].includes(u.hostname)){
        if(o.headers.Authorization!=='Bearer one-read-only-for-fixture'||o.redirect!=='error')errorsDrive.push('credentials');
        if(u.pathname.endsWith('/children')){
          record('onelist');return Response.json({value:[{id:'bank',name:'本期帳單.csv',file:{mimeType:'text/csv'}}]});
        }
        if(u.pathname.endsWith('/items/bank')){
          record('onemeta');
          return Response.json({id:'bank',name:'本期帳單.csv','@microsoft.graph.downloadUrl':'https://fixture.sharepoint.com/file/test'});
        }
        if(u.pathname.endsWith('/files/text')){record('selected');return new Response('只有選取的內容',{headers:{'content-type':'text/plain'}});}
        if(u.searchParams.get('q')?.includes("'root'")){
          record('root');return Response.json({files:[{id:'folder',name:'閱讀',mimeType:'application/vnd.google-apps.folder'}]});
        }
        record('folder');return Response.json({files:[{id:'text',name:'講義.txt',size:1024,mimeType:'text/plain'}]});
      }
      if(u.hostname==='fixture.sharepoint.com'){
        if(o.headers||o.credentials!=='omit'||o.redirect!=='error'||o.referrerPolicy!=='no-referrer')errorsDrive.push('filehost');
        record('bill');return new Response('日期,項目,金額,收支\n2025-01-02,蔥油餅,52,支出',{headers:{'content-type':'text/csv'}});
      }
      return f(url,o);
    };
  }});
  p.setDefaultTimeout(40000);
  const consent=await oauthFixtures(p,{value:'ok'});
  const text=t=>p.getByText(t,{exact:true}).last();
  const button=t=>p.getByRole('button',{name:t,exact:true}).last();
  const start=async()=>{
    await p.getByLabel('公開的 Client ID',{exact:true}).last().fill('fixture.files');await button('授權查看檔案清單').click();
  };
  const calls=()=>p.evaluate(()=>driveCalls);
  await button('從雲端選取').click();
  assert.deepEqual(await calls(),[]);
  await start();
  await text('閱讀').click();
  await text('講義.txt').waitFor();
  assert.deepEqual(await calls(),['root','folder']);
  await button('上一層').click();await text('閱讀').click();
  await text('講義.txt').click();
  await p.waitForFunction(()=>[...document.querySelectorAll('textarea')].some(e=>e.value==='只有選取的內容'));
  assert.deepEqual(await overflow(p),[]);
  assert.equal(consent[0].searchParams.get('scope'),'https://www.googleapis.com/auth/drive.readonly');
  await p.evaluate(()=>location.hash='#/ledger');
  await p.waitForSelector('.le-wallet');
  await text('我的').click();
  await text('從雲端匯入帳單').click();await text('OneDrive').click();await start();
  await text('本期帳單.csv').click();await p.waitForSelector('.le-preview');
  const rows=async()=>p.evaluate(async()=>(await import('/chizu/core/store.mjs')).store.all('expense'));
  assert.deepEqual(await rows(),[]);
  await button('放進 1 筆').click();await p.waitForSelector('.le-preview',{state:'detached'});
  assert.equal((await rows())[0]?.amount,52);
  assert.deepEqual(await calls(),['root','folder','folder','selected','onelist','onemeta','bill']);
  assert.deepEqual(await p.evaluate(()=>errorsDrive),[]);
  assert.deepEqual(p.errors,[]);
  console.log('✓ 雲端資料夾、選取後才下載、單次授權、下載站不帶權杖和帳單預覽');
});
