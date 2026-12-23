// 自動定位（yw-locate.js）：時機、共用、拒絕／逾時／離線、關掉清空、隱私、感知、天氣跟著走。沒有網路，也沒有真的定位。
import assert from 'node:assert/strict';
import {createRequire} from 'node:module';
import {readFileSync} from 'node:fs';
import * as geo from '../../os/travel/geo.mjs';
const require=createRequire(import.meta.url);
const lib=require('../../yw-locate.js'),percept=require('../../yw-percept.js'),C=require('../../os/weather-bottle/wb-core.js');
const MIN=6e4,HOUR=36e5;
const AT={beijing:[39.904211,116.407394],chengdu:[30.572815,104.066803],taipei:[25.032969,121.565418],tianjin:[39.084158,117.200983],sea:[20.123456,130.654321]};

function fixture() {
  const data=new Map(),f={at:'beijing',err:0,asked:0,now:1.8e12,online:true,visible:true,paused:false,current:true,grant:false,hold:null,opts:[]};
  const storage={getItem:k=>data.get(k)??null,setItem:(k,v)=>data.set(k,String(v)),removeItem:k=>data.delete(k)};
  f.data=data; f.storage=storage;
  f.P=percept.create({storage,now:()=>f.now});
  f.L=lib.create({storage,now:()=>f.now,cities:()=>f.noTable?Promise.reject(Error('chunk')):geo.cities(),nearest:geo.nearest,guard:f.guard,
    online:()=>f.online,visible:()=>f.visible,paused:()=>f.paused,current:()=>f.current,granted:async()=>f.grant,percept:()=>f.P,
    geo:{getCurrentPosition(ok,no,opt){f.asked++;f.opts.push(opt);
      const go=()=>f.err?no({code:f.err}):ok({coords:{latitude:AT[f.at][0],longitude:AT[f.at][1]}});
      if(f.hold)f.hold.push(go);else queueMicrotask(go);}}});
  f.raw=()=>JSON.parse(data.get(lib.KEY)||'null');
  f.wait=async(ms,why)=>{f.now+=ms;return f.L.maybe(why||'tick');};
  return f;
}
const clean=f=>{const all=JSON.stringify([...f.data]);for(const [a,b] of Object.values(AT))for(const n of [a,b])assert.ok(!all.includes(String(n).slice(0,String(n).indexOf('.')+4)),'精確座標留下來了：'+n);};

// 沒打開之前：什麼都不做，系統早就允許過也一樣
{
  const f=fixture(); f.grant=true;
  for(const why of ['open','back','tick','online'])await f.L.maybe(why);
  await f.L.refresh({user:true}); f.L.follow(true); f.L.share();
  assert.equal(f.asked,0); assert.equal(f.data.size,0);
  f.L.hideHint(); assert.deepEqual([f.L.state().hintOff,f.L.state().on],[true,false]);
}
// 打開：各地的城市名，只留小數一位；海上不亂說
for(const [at,name,lat,lon] of [['beijing','北京',39.9,116.4],['chengdu','成都',30.6,104.1],['taipei','台北',25,121.6],['sea','目前位置附近',20.1,130.7]]) {
  const f=fixture(); f.at=at; const r=await f.L.enable(); assert.equal(r.ok,true);
  assert.deepEqual([f.L.state().city.name,f.L.state().city.lat,f.L.state().city.lon],[name,lat,lon]);
  assert.equal(!!f.L.state().city.vague,at==='sea'); clean(f);
  assert.equal(f.opts[0].enableHighAccuracy,false);
}
// 共用同一個請求；30 分鐘內不重複；看不到、暫停、換了身分都不問
{
  const f=fixture(); f.hold=[]; const a=f.L.enable(),b=f.L.refresh(),c=f.L.maybe('back');
  assert.equal(f.L.state().busy,true); f.hold.splice(0).forEach(go=>go()); f.hold=null; await Promise.all([a,b,c]);
  assert.equal(f.asked,1); assert.equal(f.L.state().busy,false);
  await f.wait(29*MIN,'back'); assert.equal(f.asked,1,'還沒到 30 分鐘');
  f.now+=2*MIN;
  f.visible=false; await f.L.maybe('tick'); f.visible=true; f.paused=true; await f.L.maybe('back'); f.paused=false; f.current=false; await f.L.maybe('back'); f.current=true;
  assert.equal(f.asked,1); f.at='chengdu'; await f.L.maybe('back'); assert.equal(f.asked,2); assert.equal(f.L.state().city.name,'成都');
}
// 拒絕：沿用上次、不再自己問；她按了才問；系統改成允許後才會自己恢復
{
  const f=fixture(); await f.L.enable(); f.err=1; await f.wait(3*HOUR,'open');
  assert.equal(f.asked,2); assert.deepEqual([f.L.state().err,f.L.state().city.name,f.L.state().ago],['denied','北京','3 小時前']);
  for(let i=0;i<5;i++)await f.wait(HOUR,'back'); assert.equal(f.asked,2,'拒絕後不重問');
  await f.L.refresh({user:true}); assert.equal(f.asked,3);
  f.err=0; f.grant=true; await f.wait(MIN,'back'); assert.equal(f.asked,4); assert.equal(f.L.state().err,'');
}
// 第一次就被拒：沒有城市，天氣退回原來的
{
  const f=fixture(); f.err=1; assert.equal((await f.L.enable()).code,'denied');
  assert.equal(f.L.state().city,null); assert.equal(C.locatedCity(f.storage),null);
}
// 逾時：隔 10 分鐘才再試；離線：不問，連上就補
{
  const f=fixture(); await f.L.enable(); f.err=3; await f.wait(31*MIN); assert.equal(f.L.state().err,'timeout');
  await f.wait(5*MIN); assert.equal(f.asked,2); f.err=0; await f.wait(6*MIN); assert.equal(f.asked,3); assert.equal(f.L.state().err,'');
  f.online=false; await f.wait(40*MIN); assert.equal(f.asked,3); assert.equal(f.L.state().err,'offline'); assert.equal(f.L.state().city.name,'北京');
  f.online=true; await f.wait(MIN,'online'); assert.equal(f.asked,4); assert.equal(f.L.state().err,'');
}
// 瀏覽器兩個回呼都不叫：放手，之後真的回來了還是收
{
  const f=fixture(); f.hold=[]; const g=lib.create({storage:f.storage,now:()=>f.now,cities:geo.cities,nearest:geo.nearest,guard:20,geo:{getCurrentPosition:ok=>f.hold.push(()=>ok({coords:{latitude:30.57,longitude:104.06}}))}});
  assert.equal((await g.enable()).code,'timeout'); assert.equal(g.state().busy,false);
  f.hold[0](); await new Promise(r=>setTimeout(r,20)); assert.equal(g.state().city.name,'成都'); assert.equal(g.state().err,'');
}
// 城市表沒載到：先不說名字，之後用存著的約略座標補，不必再定位
{
  const f=fixture(); f.noTable=true; await f.L.enable(); assert.equal(f.L.state().city.name,'目前位置附近');
  f.noTable=false; await f.wait(MIN); assert.equal(f.L.state().city.name,'北京'); assert.equal(f.asked,1);
}
// 關掉：城市、座標、那座城市的天氣、感知的城市都清掉；進行中的結果晚到也不寫回來
{
  const f=fixture(); await f.L.enable(); f.P.configure({on:true,who:['a'],src:{city:{on:true}}}); f.L.share();
  assert.equal(f.P.cityFor('a'),'北京');
  f.data.set(C.WX_KEY,JSON.stringify({'39.90,116.40':{at:1},'35.68,139.69':{at:2}}));
  f.hold=[]; const late=f.L.refresh({user:true}); f.L.disable(); f.hold[0](); assert.equal((await late).ok,false);
  assert.deepEqual(f.raw(),{v:1,on:false,follow:false,hintOff:true}); assert.deepEqual(JSON.parse(f.data.get(C.WX_KEY)),{'35.68,139.69':{at:2}});
  assert.equal(f.P.settings().src.city.on,false); assert.equal(f.P.cityFor('a'),''); assert.doesNotMatch(JSON.stringify([...f.data]),/北京/);
  // 關掉馬上再開：舊請求不能讓新請求看起來已經結束
  const h=fixture(); h.hold=[]; const one=h.L.enable(); h.L.disable(); const two=h.L.enable(); h.hold[0](); await one; assert.equal(h.L.state().busy,true); h.hold[1](); await two; assert.equal(h.L.state().busy,false);
}
// 天氣跟著走，但不碰她自己選的城市；買外觀、改設定時也不會把定位的城市寫進會同步的那份
{
  const f=fixture(),store=C.makeStore(f.storage),tokyo={name:'東京',country:'日本',lat:35.68,lon:139.69};
  store.update({city:tokyo}); await f.L.enable();
  assert.equal(store.cfg().city.name,'北京'); assert.equal(store.cfg().city.located,true); assert.equal(store.cfg().mine.name,'東京');
  store.update({biome:'forest'}); store.buy('nordic'); assert.doesNotMatch(f.data.get(C.CFG_KEY),/北京|located|39\.9/); assert.match(f.data.get(C.CFG_KEY),/東京/);
  f.L.follow(false); assert.equal(store.cfg().city.name,'東京'); f.at='chengdu'; await f.wait(HOUR); assert.equal(store.cfg().city.name,'東京','固定之後不被蓋掉'); assert.equal(f.L.state().city.name,'成都');
  f.L.follow(true); assert.equal(store.cfg().city.name,'成都'); f.L.disable(); assert.equal(store.cfg().city.name,'東京');
}
// 感知：預設不說；開放後 TA 知道；同一帶安靜更新；到新城市待了半小時才說一次
{
  const f=fixture(); await f.L.enable(); assert.equal(f.P.status().sources.find(s=>s.id==='city').on,false); assert.equal(f.L.openTo('a'),false); assert.equal(f.L.cityFor('a'),null);
  f.P.configure({on:true,who:['a'],src:{city:{on:true}}}); f.L.share();
  assert.deepEqual([f.L.openTo('a'),f.L.openTo('b'),f.L.cityFor('a').name,f.L.cityFor('b')],[true,false,'北京',null]);
  assert.match(f.P.note('a'),/人在北京/); assert.equal(f.P.note('b'),''); assert.equal(f.P.status().pending.length,0,'剛開放不算換城市');
  f.at='tianjin'; await f.wait(31*MIN); assert.equal(f.P.status().wakes.length,0,'剛到還不說'); assert.equal(f.L.state().city.name,'天津');
  await f.wait(31*MIN); assert.equal(f.P.status().wakes.length,1); assert.deepEqual(f.P.status().wakes[0].lines,['人已經在天津了']);
  for(let i=0;i<4;i++)await f.wait(31*MIN); assert.equal(f.P.status().wakes.length,1,'待著不重複說');
  // 只是路過：半小時後又離開原地，不算到了
  f.at='chengdu'; await f.wait(31*MIN); f.at='tianjin'; await f.wait(31*MIN); assert.equal(f.P.status().wakes.length,1);
  f.paused=true; assert.equal(f.L.openTo('a'),false); f.paused=false;
  f.now+=73*HOUR; assert.equal(f.L.cityFor('a'),null,'三天前的城市不當成現在'); clean(f);
}
// 存的東西被塞了別的：精確座標、多餘欄位、壞資料都不會往下走
{
  assert.deepEqual(lib.clean({v:1,on:true,city:{name:'北京',lat:39.904211,lon:116.407394,exact:1},at:5,raw:[1]}),{v:1,on:true,follow:true,hintOff:false,city:{name:'北京',lat:39.9,lon:116.4},at:5});
  assert.deepEqual(lib.clean({v:1,on:true,city:{lat:999,lon:'x'},at:'x'}),{v:1,on:true,follow:true,hintOff:false});
  assert.equal(lib.clean('壞掉').on,false);
}
// 城市表：中國大陸每個地級行政區都認得到，補充表沒有重複、沒有放錯地方
{
  const list=await geo.cities(),base=(await geo.places()).length,more=list.slice(base);
  assert.equal(new Set(list.map(p=>p.id)).size,list.length); assert.ok(more.length>80);
  for(const p of more){assert.match(p.iso,/^(CN|TW)$/); assert.ok(p.lat>16&&p.lat<51&&p.lng>73&&p.lng<125,p.zh); assert.ok(!list.slice(0,base).some(q=>q.zh===p.zh&&q.iso===p.iso),p.zh+' 重複');}
  for(const zh of ['中山','咸陽','延安','曲靖','舟山','康定','馬爾康','凱里','景洪','鄂爾多斯','巴彥淖爾','慶陽','酒泉','德令哈','阿圖什','儋州','三沙','恩施','吉首'])assert.ok(list.some(p=>p.zh===zh),zh);
  for(const [lat,lng,zh] of [[22.52,113.39,'中山'],[31.38,120.98,'蘇州'],[23.03,113.14,'佛山'],[22.3,114.2,'香港'],[22.2,113.5,'澳門'],[31.2,121.5,'上海'],[35.7,139.7,'東京'],[37.6,127,'首爾']])assert.equal(geo.nearest(list,{lat,lng}).place.zh,zh);
}
const src=readFileSync(new URL('../../yw-locate.js',import.meta.url),'utf8');
assert.doesNotMatch(src.replace(/\/\*[\s\S]*?\*\//g,''),/watchPosition|enableHighAccuracy: true/);
console.log('✓ 自動定位：沒開不碰定位、共用一次、30 分鐘、拒絕不重問、逾時離線沿用上次、關掉清空、不蓋掉自己選的城市、TA 只在開放後知道');
