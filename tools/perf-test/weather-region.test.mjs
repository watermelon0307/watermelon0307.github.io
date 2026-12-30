// Exercise the same code as Home without reading any real device locations.
import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
import vm from 'node:vm';
import test from 'node:test';

const source=await readFile(new URL('../../os/weather-bottle/wb-core.js',import.meta.url),'utf8');
function environment(zone) {
  const polls={timeZone:0,dateFormat:0};
  const context={
    window:{}, navigator:{languages:['ja-JP']},
    Intl:{DateTimeFormat(){polls.dateFormat++;return {resolvedOptions:()=>({timeZone:'Asia/Taipei'})};}},
    Temporal:zone && {Now:{timeZoneId(){polls.timeZone++;return zone();}}}
  };
  vm.runInNewContext(source,context);
  return {api:context.window.WBCore,polls,context};
}

test('Home uses the current time zone ID without retaining a city or changing location permissions',()=>{
  let zone='Asia/Seoul';
  const {api,polls,context}=environment(()=>zone);
  const ls={getItem:()=>null};
  const cfg=api.cleanCfg(null,ls);
  assert.equal(cfg.city.name,'首爾');
  cfg.city.name='改名';
  assert.equal(api.savedCfg({}).city.name,'首爾');
  zone='Asia/Taipei';
  assert.equal(api.cleanCfg(cfg,ls).city.name,'台北');
  zone='UTC';
  assert.equal(api.cleanCfg(cfg,ls).city.name,'東京');
  context.navigator.languages=['zh-HK'];
  assert.equal(api.cleanCfg(cfg,ls).city.name,'香港');
  assert.deepEqual(polls,{timeZone:5,dateFormat:0});
  const chosen={city:{name:'手選',lat:22,lon:114}};
  assert.equal(api.cleanCfg(chosen,ls).city.name,'手選');
  const loc=JSON.stringify({v:1,on:true,city:{name:'定位',lat:23,lon:113}});
  const real=api.cleanCfg(chosen,{getItem:key=>key===api.LOCATE_KEY?loc:null});
  assert.equal(real.city.name,'定位');
  assert.equal(real.mine.name,'手選');
  assert.deepEqual(polls,{timeZone:5,dateFormat:0});
});

test('Older browsers and blocked or incomplete APIs still show the correct region',()=>{
  for(const zone of [null,()=>{throw Error('blocked');},()=>undefined,()=>'',()=>42]){
    const {api,polls,context}=environment(zone);
    assert.equal(api.savedCfg({}).city.name,'台北');
    assert.equal(polls.dateFormat,1);
    context.Intl={};
    assert.equal(api.savedCfg({}).city.name,'東京');
    context.navigator={};
    assert.equal(api.savedCfg({}).city,null);
  }
});
