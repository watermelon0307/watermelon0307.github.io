// 鎖屏的核心（os/lock-screen.js）：只存加鹽雜湊、錯太多次要等、調時鐘不會等到天荒地老也不會提早、設定壞掉＝不鎖、不同步。
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {webcrypto} from 'node:crypto';
import vm from 'node:vm';
const read=p=>readFileSync(new URL('../../'+p,import.meta.url),'utf8'),src=read('os/lock-screen.js');
function boot(){
  const m=new Map(),store={getItem:k=>m.has(k)?m.get(k):null,setItem:(k,v)=>m.set(k,String(v)),removeItem:k=>m.delete(k)};
  let shift=0;class D extends Date{constructor(...a){a.length?super(...a):super(Date.now()+shift);}static now(){return Date.now()+shift;}}
  const w={localStorage:store,crypto:webcrypto,TextEncoder,Uint8Array,Date:D,Promise,JSON,Math,Intl,setTimeout,clearTimeout,setInterval,clearInterval,btoa,atob,navigator:{},isSecureContext:true,addEventListener(){}};
  w.window=w.top=w.self=w.globalThis=w;w.document={documentElement:{classList:{contains:()=>false,add(){},remove(){}},getAttribute:()=>null,lang:'zh-Hant'},addEventListener(){},getElementById:()=>null,querySelector:()=>null};
  vm.runInNewContext(src,w);return {K:w.WarmthLock,m,move:ms=>{shift+=ms;}};
}
const near=(a,b)=>assert.ok(a<=b&&a>b-5000,a+' ≈ '+b);
const {K,m,move}=boot(),KEY=K.KEY,ST=K.STATE;
assert.equal(K.read(),null,'沒設過＝關著');
for(const bad of ['{','null','[]','{"on":true}','{"on":true,"pin":{"s":"","h":""}}','{"on":true,"bio":{"id":"x"}}']){m.set(KEY,bad);assert.equal(K.read(),null,'壞掉的設定不能把人鎖在外面：'+bad);}
m.clear();
const pin=await K.make('pin','482913'),pin2=await K.make('pin','482913'),qa=await K.make('qa',K.answerOf(' Ａ 灣 '));qa.q='第一次看海的地方';
assert.ok(pin.i>=600000);assert.notEqual(pin.s,pin2.s);assert.notEqual(pin.h,pin2.h,'同一組數字每次的鹽不同');
assert.ok(K.save({v:1,on:true,main:'pin',pin,qa,away:1}));
assert.ok(!/482913|灣/.test(m.get(KEY)));
assert.equal((await K.check('pin','482913')).ok,true);assert.equal((await K.check('qa','a灣')).ok,true,'全形、大小寫、空白都算對');
assert.equal((await K.check('pat','0-1-2-5')).gone,true);
// 一直錯：第 5 次開始等，越等越久、有上限；等的時候對也不開；時間到照樣能開
for(let i=1;i<5;i++)assert.equal((await K.check('pin','000000')).wait||0,0,'第 '+i+' 次');
near((await K.check('pin','000000')).wait,30000);
assert.ok((await K.check('pin','482913')).wait>0,'等的時候不核對');
assert.equal(K.waitLeft('qa'),0,'密保另外算');
move(30001);near((await K.check('pin','000000')).wait,60000);
assert.deepEqual([4,5,6,7,8,9,40].map(K.stepFor),[0,30000,60000,300000,900000,1800000,1800000]);
move(-5*864e5);assert.ok(K.waitLeft('pin')<=1800000,'時鐘往回調：最多等 30 分鐘');
move(1800001);assert.equal((await K.check('pin','482913')).ok,true);assert.equal(K.state().n||0,0,'對了就清掉');
// 太好猜的不收
for(const v of ['123','123456789','12a4'])assert.equal(K.weakPin(v),'len');
for(const v of ['1111','1234','6789','4321','7890'])assert.equal(K.weakPin(v),'easy');
assert.equal(K.weakPin('4829'),'');
// 24 小時：往回調時鐘從現在重算，不會更久
assert.equal(K.askLeft(),-1);const base=Date.now();K.patch({ask:base});assert.equal(K.askLeft(base+1000),864e5-1000);assert.equal(K.askLeft(base+864e5),0);
assert.equal(K.askLeft(base-9e8),864e5);assert.equal(K.askLeft(base-9e8+864e5),0);
K.clear();assert.equal(m.size,0,'關掉就全部拿掉');
// 只留在這台：雲端存檔與備份都不收；換身分共用同一個鎖；啟動不載
const ex=read('yw-cloud-save.js').match(/const EXCL = (\/.+\/);/);const EXCL=vm.runInNewContext(ex[1]);
for(const k of [KEY,ST,'warmth.local.screenlock.wall'])assert.ok(EXCL.test(k),k+' 不同步');
assert.match(read('yw-idn.js'),/warmth\\\.local\\\.screenlock/);
assert.ok(!/lock-(screen|setup)/.test(read('index.html')),'開機頁不載鎖屏');
console.log('PASS lock-screen core');
