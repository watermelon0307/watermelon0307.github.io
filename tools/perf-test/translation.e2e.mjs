// 隔離私聊、群聊翻譯面板，用可控制順序的回應驗證。
import assert from 'node:assert/strict';
import { createServer } from 'node:http';
import { readFile } from 'node:fs/promises';
import { extname, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

const {chromium} = await import(process.env.PLAYWRIGHT_MODULE || 'playwright');
const root = fileURLToPath(new URL('../../', import.meta.url));
const types = {".webp":"image/webp",'.js':'text/javascript','.css':'text/css','.html':'text/html','.svg':'image/svg+xml','.wasm':'application/wasm','.json':'application/json'};
const srv = createServer(async (req, res) => {
  const path = resolve(root, '.' + new URL(req.url,'http://localhost').pathname);
  if (!path.startsWith(root)) return res.writeHead(403).end();
  try {
    const data = await readFile(path);
    res.writeHead(200, {'content-type':types[extname(path)] || 'application/octet-stream'}).end(data);
  } catch { res.writeHead(404).end(); }
});
const browser = await chromium.launch({executablePath:process.env.CHROMIUM_PATH,args:['--autoplay-policy=no-user-gesture-required']});
await new Promise(ok => srv.listen(0,'127.0.0.1',ok));
try {
  const base = 'http://127.0.0.1:' + srv.address().port;
  const context = await browser.newContext({viewport:{width:390,height:844},serviceWorkers:'block'});
  for (const group of [false,true]) {
    const page=await context.newPage();
    const source=await readFile(resolve(root,group?'os/group.js':'os/chat-menu.js'),'utf8');
    const start=source.indexOf('var TL =');
    const end=source.indexOf('}',source.indexOf('go(def);',start));
    const report=await page.evaluate(async ({code,group})=>{
      const pending=[], copies=[];
      const $=s=>document.querySelector(s), $$=s=>document.querySelectorAll(s);
      const esc=s=>s.replaceAll('&','&amp;').replaceAll('<','&lt;');
      const api=(_,opts)=>new Promise((resolve,reject)=>pending.push({resolve,reject,opts}));
      let action;
      function render(html,label,handler){document.body.innerHTML=html; action=handler}
      const env={sheet:group?render:document.body,openSheet:render,sheetHead:()=>'',esc,$,$$,api,
        noAI:async()=>false,S:{},copy:s=>copies.push(s),copyText:s=>copies.push(s),flash(){},toast(){}};
      window.WarmthLanguages={get:()=>'ja'};
      const translate=new Function(...Object.keys(env),code+'; return translate;')(...Object.values(env));
      const original='<img>中文かな한글'+'🌸'.repeat(2010);
      const tick=()=>new Promise(ok=>setTimeout(ok,0));
      translate(original,'字幕');
      await tick();
      const box=$('.g-trres,.xm-tr');
      const change=v=>action('to',$('[data-v="'+v+'"]'));
      change('ko'); await tick();
      pending[1].resolve({text:'안녕'}); await tick();
      pending[0].resolve({text:'古い'}); await tick();
      action('cp');
      const current=[box.lang,box.textContent,box.previousElementSibling.textContent];
      change('en'); action('cp'); await tick();
      change('zh-Hant'); await tick();
      if(group) pending[3].resolve({text:'中文'});
      pending[2].reject(new Error('old failure')); await tick();
      action('cp');
      return [current,copies,$('p').textContent===original,!$('img'),Array.from(pending[0].opts.body.prompt).length,pending.length];
    },{code:source.slice(start,end+1),group});
    assert.deepEqual(report,[['ko','안녕','譯文 · 한국어'],['안녕',group?'中文':'字幕'],true,true,2000,group?4:3]);
    await page.close();
  }
  console.log('✓ both translation panels: source, target, stale success/error, copy, subtitle and Unicode limit');
}finally{await browser.close();srv.close()}
