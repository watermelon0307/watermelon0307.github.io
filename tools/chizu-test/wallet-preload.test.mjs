import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync,existsSync} from 'node:fs';
import {Script} from 'node:vm';

const root=new URL('../../chizu/',import.meta.url);
const boot=new Script(readFileSync(new URL('shell/boot.js',root),'utf8'));
const money=readFileSync(new URL('money.html',root),'utf8');
const view=readFileSync(new URL('modules/ledger/view.mjs',root),'utf8');
const core=['module.mjs','view.mjs'];
const shared=['data.mjs','home.mjs','form.mjs','capture.mjs'];
const art='chizu-cards.webp';

// 獨立版的公用資源已由 HTML 預載，芝芝內頁則由 boot.js 補上。
function hints(hash,standalone=true,inspect){
  const links=[];
  const d={dataset:standalone?{solo:'ledger'}:{},hasAttribute:key=>standalone&&key==='data-money'};
  const document={documentElement:d,head:{appendChild:node=>links.push(node)},querySelector:()=>null,createElement:()=>({noModule:false,dataset:{}})};
  const events=new Map();
  const window={addEventListener(name,fn){
    if(!events.has(name)) events.set(name,[]);
    events.get(name).push(fn);
  },indexedDB:{}};
  document.addEventListener=(name,fn)=>window.addEventListener('document.'+name,fn);
  window.top=window;
  boot.runInNewContext({location:{hash,search:'',href:new URL('money.html'+hash,root).href},document,window,URL,URLSearchParams,navigator:{language:'zh-TW'},
    localStorage:{getItem:()=>null},matchMedia:()=>({matches:false}),CSS:{supports:()=>true}});
  // 載入提示可以先顯示，樣式會在 HTML 解析完後直接開始載入。
  const count=links.length;
  document.readyState='interactive';
  for(const fn of events.get('document.readystatechange')||[])fn();
  const styles=links.splice(count);
  assert.equal(styles.length,d.dataset.ledgerLaunch===undefined?0:1);
  const style=styles[0];
  if(style){
    assert.equal(style.href,'modules/ledger/style.css');
    assert.ok(existsSync(new URL(style.href,root)));
    assert.equal(style.rel,'stylesheet');
    assert.equal(style.dataset.czStyle,'pending');
  }
  inspect?.(d,events,style);
  return links.map(({href,rel,as})=>{
    assert.match(href,/^modules\/ledger\/[\w-]+\.(?:mjs|webp|css)$/);
    assert.ok(existsSync(new URL(href,root)),href);
    if(href.endsWith('.mjs'))assert.equal(rel,'modulepreload');
    else assert.deepEqual([rel,as],['preload',href.endsWith('.css')?'style':'image']);
    return href.slice('modules/ledger/'.length);
  });
}

test('模組預載失敗會留下供重試與手動恢復共用的標記',()=>{
  for(const solo of [true,false])hints('#/ledger',solo,(_,events)=>{
    const fail=(name,rel='modulepreload')=>{
      const target={tagName:'LINK',rel,href:new URL('modules/ledger/'+name,root).href,dataset:{}};
      for (const listener of events.get('error')) listener({target});
      return target.dataset.czRetry;
    };
    assert.equal(fail('module.mjs','preload'),undefined);
    assert.equal(fail('view.mjs'),'');
    assert.equal(fail('module.mjs'),'');
  });
});

test('首頁優先載入一份樣式表，失敗後讓主程式重試',()=>{
  assert.ok(!money.includes('href="modules/ledger/style.css"'));
  for(const solo of [true,false]){
    hints('#/ledger',solo,(_,events,style)=>{
      style.onload();
      assert.equal(style.dataset.czStyle,'ready');
    });
    hints('#/ledger',solo,(_,events,style)=>{
      let removed=false;
      style.remove=()=>{ removed=true; };
      style.onerror();
      assert.ok(removed);
    });
  }
});

test('獨立錢包與芝芝捷徑先抓當頁，不夾帶帳號、搜尋內容或其他頁面',()=>{
  assert.ok(!money.includes(art));
  for(const name of core)assert.ok(money.includes('href="modules/ledger/'+name+'"'));
  for (const file of shared) {
    assert.ok(view.includes("from './"+file+"'"), file);
    assert.ok(!money.includes('href="modules/ledger/'+file+'"'),file);
  }
  assert.deepEqual(hints(''),[...shared,art]);
  assert.deepEqual(hints('#/today',false),[]);
  assert.deepEqual(hints('#/ledger-other',false),[]);
  for(const solo of [false,true]){
    const base=solo?shared:[...core,...shared];
    for(const path of ['','/','?new=out'])assert.deepEqual(hints('#/ledger'+path,solo),[...base,art]);
    for(const path of ['toolbox','list','import','me','constructor','__proto__','..%2Fother','fake.mjs']){
      assert.deepEqual(hints('#/ledger/'+path+'?page=bank',solo),base);
    }
    for(const [page,file,cat] of [
      ['bank','bank',true],['accounts','accounts',true],['acc/a123','accounts',true],['book/b456','books'],
      ['stats','stats'],['library','report-gallery'],['security','security'],['map','places'],['bills','planned'],
      ['match','bank-match'],['invoices','vouchers'],['widgets','widget-gallery']
    ]){
      assert.deepEqual(hints('#/ledger/'+page+'?id=private&shop=88%25',solo),[...base,file+'.mjs',...(cat?[art]:[])]);
    }
  }
});

test('分頁的預載提示指向實際使用的模組',()=>{
  const files=new Map([...view.matchAll(/const (\w+)\s*=\s*screen\(\(\)\s*=>\s*import\('\.\/([^']+)'\)/g)].map(([,name,file])=>[name,file]));
  assert.ok(files.size>0);
  for(const [,page,line] of view.matchAll(/case '([a-z]+)':([^\n]+)/g)){
    for(const [,component] of line.matchAll(/<\$\{(\w+)\}/g)){
      if(files.has(component))assert.deepEqual(hints('#/ledger/'+page).filter(x=>x.endsWith('.mjs')),[...shared,files.get(component)],page);
    }
  }
});
