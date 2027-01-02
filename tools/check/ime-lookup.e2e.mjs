// Real dictionary parsing and composition, on a private loopback origin.
import assert from 'node:assert/strict';
import {localBrowser} from './browser-fixture.mjs';

let reads=0;
const {page,browser,srv,base}=await localBrowser(undefined,[],{serve(req,res,path){
  if(path==='keys.html'){
    res.writeHead(200,{'content-type':'text/html;charset=utf-8'}).end(
      '<!doctype html><meta charset="utf-8"><script src="/os/ime/ime.js"></script>');
    return true;
  }
  if (path.startsWith('os/ime/data/')) reads++;
  return false;
}});
try{
  const errors=[];
  page.on('pageerror',err=>errors.push(err.message));
  await page.goto(base+'/keys.html');
  await page.evaluate(async()=>{
    const I=WarmthIME;
    const [Z,data,bi]=await Promise.all([I.loadScript('Zh','zh'),I.fetchData('zh'),I.fetchData('zh-bi')]);
    window.pack={Z,data,bi};
  });
  assert.equal(reads,2);
  await page.context().setOffline(true);
  const out=await page.evaluate(async()=>{
    const {Z,data,bi}=pack;
    const dict=Z.open(data);
    const keys=dict.keys;
    let inspected=0;
    dict.keys=new Proxy(keys,{get(target,index){inspected++;return target[index];}});
    const one=dict.ini('n');
    const first=inspected;
    const two=dict.ini('nh');
    dict.keys=keys;
    const type=(en,word)=>{
      for(const c of word) en.feed(c);
      return en.cands.map(c=>c.t);
    };
    const spell=(script,word)=>type(Z.pinyin(dict,{script,learn:false}),word);
    const raw=spell('hant','xian'), short=spell('hant','nh');
    const pref=dict.preSet('ni');
    const before=dict._pre.size;
    for(let n=0;n<10000;n++){
      // Misses must never become permanent input fragments.
      const flags=dict.preSet('zz'+String.fromCharCode(97+n%26,97+Math.floor(n/26)%26,97+Math.floor(n/676)));
      if(flags[dict.sid.get('ni')])throw Error('Bad prefix flags');
      if(n%1000===999)await new Promise(resolve=>setTimeout(resolve,0));
    }
    const stable=before===dict._pre.size && !dict._pre.has('zzaaa') && pref===dict.preSet('ni');
    if(!dict.setBigram(bi))throw Error('Failed to activate local context dictionary');
    const traditional=spell('hant','jintiantianqihenhao')[0];
    const simple=spell('hans','jintiantianqihenhao')[0];
    const user=new Z.MemUser(), en=Z.pinyin(dict,{script:'hant',user,learn:true});
    const alt=type(en,'nihao').indexOf('妳好');
    if(alt<0)throw Error('Missing candidate');
    en.pick(alt);
    const learned=type(en,'nihao')[0];
    const privateUser=spell('hant','nihao')[0];
    const tone=type(Z.zhuyin(dict,{script:'hant',learn:false}),'ㄨㄛˇㄒㄧㄤˇㄋㄧˇ')[0];
    return {size:dict.G,first,inspected,one:one.length,two:two.length,stable,
      variants:raw.includes('先') && raw.includes('西安') && short.includes('你好'),
      traditional,simple,learned,privateUser,tone};
  });
  console.log('Local Chinese dictionary',JSON.stringify(out));
  assert.ok(out.one>0 && out.two>0);
  assert.ok(out.first<out.size/10 && out.inspected<out.size/2,'a cold partial input scanned the dictionary');
  assert.equal(out.stable,true);
  assert.equal(out.variants,true);
  assert.deepEqual([out.traditional,out.simple,out.learned,out.privateUser,out.tone],
    ['今天天氣很好','今天天气很好','妳好','你好','我想你']);
  assert.equal(reads,2);
  assert.deepEqual(errors,[]);
}finally{
  await browser.close();
  srv.close();
}
