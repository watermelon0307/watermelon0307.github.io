// 只回應測試攔截的 JSON-RPC。測試帳號和文件都留在獨立的瀏覽器情境。
import assert from 'node:assert/strict';
import {withBrowser,overflow} from './browser.mjs';

const endpoint='https://catalog.example.test/mcp';
const schema={type:'object',required:['q'],additionalProperties:false,properties:{q:{type:'string',description:'查詢內容'}}};
const api=[
  {name:'search_books',title:'圖書搜尋',description:'搜尋書名',inputSchema:schema,annotations:{readOnlyHint:true,destructiveHint:false}},
  {name:'send_message',title:'寫入測試',description:'僅檢查格式',inputSchema:schema,annotations:{readOnlyHint:false}}
];
await withBrowser(async({open})=>{
  const p=await open({path:'/chizu/#/agents/connect',size:'small'});
  p.setDefaultTimeout(35000);
  const calls=[];
  await p.route(endpoint,async r=>{
    const headers={'access-control-allow-origin':'*','access-control-allow-headers':'*','access-control-allow-methods':'POST,OPTIONS'};
    if(r.request().method()==='OPTIONS')return r.fulfill({status:204,headers});
    const msg=r.request().postDataJSON();calls.push(msg);
    const result=msg.method==='server/discover'?{supportedVersions:['2026-07-28'],capabilities:{tools:{}}}:
      msg.method==='tools/list'?{tools:api}:{content:[{type:'text',text:'圖書館已回應'}]};
    await r.fulfill({headers,json:{jsonrpc:'2.0',id:msg.id,result}});
  });
  const btn=name=>p.getByRole('button',{name,exact:true}).last();
  const tab=name=>p.getByRole('tab',{name,exact:true});
  const toggle=name=>p.getByRole('switch',{name,exact:true});
  const state=()=>p.evaluate(async()=>{const m=await import('/chizu/ai/mcp.mjs');return m.mcpSig.peek();});
  await btn('新增 MCP 服務').click();
  await p.getByLabel('服務網址',{exact:true}).last().fill(endpoint);
  await p.getByLabel('名稱',{exact:true}).last().fill('書目中心');
  await p.getByLabel('存取權杖',{exact:true}).last().fill('ephemeral-fixture-pass');
  await btn('連接').click();
  const service=p.getByText('書目中心',{exact:true}).first();
  await service.waitFor({timeout:7000}).catch(async e=>{console.log(await p.locator('body').innerText(),p.errors,calls.map(m=>m.method));throw e;});
  assert.deepEqual(calls.map(m=>m.method),['server/discover','tools/list']);
  const summary=await state();
  assert.ok(!JSON.stringify(summary).includes('ephemeral-fixture-pass'));
  assert.equal(summary.tools,1);
  await toggle('啟動時載入工具').click();
  await service.click();
  await p.getByText('寫入測試',{exact:true}).first().click();
  await p.locator('textarea[aria-label="JSON 參數"]').fill('{"q":"test"}');
  await btn('檢查參數').click();
  await p.getByText('將送出的內容').waitFor();
  assert.equal(await btn('確認送出測試').count(),0);
  await p.keyboard.press('Escape');await p.locator('.ag-check-tool').waitFor({state:'hidden'});
  await p.getByText('圖書搜尋',{exact:true}).first().click();
  await btn('檢查參數').click();await p.locator('.ag-check-tool [role=alert]').waitFor();
  await p.locator('textarea[aria-label="JSON 參數"]').fill('{"q":"私人書名"}');
  await btn('檢查參數').click();
  assert.equal(calls.length,2);
  await btn('確認送出測試').click();await p.getByText('圖書館已回應',{exact:true}).waitFor();
  assert.equal(calls[2].params.arguments.q,'私人書名');
  await p.keyboard.press('Escape');await p.locator('.ag-check-tool').waitFor({state:'hidden'});
  await tab('執行紀錄').click();
  await p.locator('.ag-records b').first().waitFor();
  assert.doesNotMatch(await p.locator('.ag-records').innerText(),/私人書名|圖書館已回應/);
  await tab('工具清單').click();
  await toggle('允許芝芝使用圖書搜尋').click();
  assert.equal((await state()).tools,0);
  assert.deepEqual(await overflow(p),[]);
  await p.waitForTimeout(180);await p.reload();
  await service.waitFor();
  assert.equal((await state()).tools,0);
  await service.click();await toggle('允許芝芝使用圖書搜尋').click();
  assert.equal((await state()).tools,1);
  const checks=await p.evaluate(async()=>{
    const M=await import('/chizu/ai/mcp.mjs'),R=await import('/chizu/core/registry.mjs');
    const G=(await import('/chizu/core/settings.mjs')).settings;
    const t=R.toolList().find(t=>t.mcp);
    const result=await R.runTool(t.name,{q:'私人書名'},{source:'user'});
    const log=R.toolLog.peek().find(l=>l.tool===t.name);
    G.set('ai.localOnly',true);
    let blocked=false;
    try{await M.runConnected(t.mcp.sid,t.mcp.name,{q:'不該送出'});}catch{blocked=true;}
    return [result.data,log.private,log.args===undefined,blocked,M.mcpSig.peek().tools,JSON.stringify(localStorage).includes('私人書名')];
  });
  assert.deepEqual(checks,['圖書館已回應',true,true,true,0,false]);
  assert.equal(calls.length,4);
  assert.deepEqual(p.errors,[]);
  console.log('✓ MCP 新增、參數檢查、唯讀確認、按項停用、權杖隔離、狀態紀錄與純本機模式');
});
