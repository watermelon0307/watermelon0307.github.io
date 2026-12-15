// No real accounts or purchased credit. Exercise the existing local token keys.
import assert from 'node:assert/strict';
import {createRequire} from 'node:module';
const C=createRequire(import.meta.url)('../../os/weather-bottle/wb-core.js');
const coins='warmth.coins', history='warmth.coinlog', cfg='warmth.bottle.v1';
const ids=[cfg,history,coins];
const now=1765710000000;
function device({bad,empty=false,current,skip,onSet}={}) {
  const raw=new Map(empty ? [] : [
    [coins,'150'],[history,'[{"id":"earlier","amt":15}]'],
    [cfg,'{"city":{"lat":10,"lon":20,"name":"甲"},"versionFlag":4}']
  ]);
  const before=new Map(raw);
  const store=C.makeStore({
    getItem:k=>raw.get(k)??null,
    setItem(k,v) {
      if(k===bad) throw new DOMException('full','QuotaExceededError');
      if(k!==skip) raw.set(k,v);
      onSet?.(k,v,raw);
    },
    removeItem:k=>raw.delete(k)
  }, current);
  return {raw,before,store};
}
const pair={city2:{lat:11,lon:21,name:'乙'},dual:true};
{
  const {raw,store,before}=device({bad:cfg});
  const result=store.buy('potion',now);
  console.log(JSON.stringify({cfgWriteFailed:!result.ok,historyChanged:raw.get(history)!==before.get(history),
    chargeChanged:raw.get(coins)!==before.get(coins),dual:C.cleanCfg(pair).dual===true}));
  if(process.argv.includes('--baseline')) process.exit(0);
  assert.equal(result.err,'save');
  assert.deepEqual(raw,before);
}
for (const key of ids) {
  for (const empty of [false,true]) for (const mode of ['bad','skip']) {
    const {raw,store,before}=device({[mode]:key,empty});
    const result=store.buy('potion',now);
    assert.equal(result.ok,false,mode+' '+key);
    assert.deepEqual(raw,before,mode+' '+key+' '+empty);
    assert.equal(store.owned('potion'),false);
  }
  const {raw,store}=device();
  raw.set(key,'malformed');
  const expected=new Map(raw);
  assert.equal(store.buy('potion',now).ok,false);
  assert.deepEqual(raw,expected);
}
{
  const {raw,store}=device();
  const first=store.buy('potion',now,true);
  assert.equal(first.ok,true);
  assert.equal(first.coins,30);
  assert.equal(store.cfg().skin,'potion');
  const purchased=new Map(raw);
  assert.equal(store.buy('potion',now+1,true).already,true);
  assert.equal(store.buy('hourglass',now+1,true).need,150);
  assert.deepEqual(raw,purchased);
  assert.equal(JSON.parse(raw.get(history)).length,2);
  assert.equal(JSON.parse(raw.get(history))[0].amt,-120);
  assert.equal(JSON.parse(raw.get(cfg)).versionFlag,4);
  assert.equal(store.set(pair).dual,true);
  assert.equal(store.cfg().dual,true);
  assert.equal(store.set({city2:null}).dual,false);
  assert.equal(JSON.parse(raw.get(cfg)).versionFlag,4);
  assert.equal(store.owned('potion'),true);
}
{
  const {raw,store,before}=device({current:()=>false});
  assert.equal(store.buy('potion',now).ok,false);
  assert.equal(store.update(pair).ok,false);
  assert.deepEqual(raw,before);
}
{
  const {raw,store,before}=device({onSet(k,v,map){
    if (k===cfg) map.set(coins,'200');
  }});
  assert.equal(store.buy('potion',now).ok,false);
  assert.equal(raw.get(coins),'200');
  assert.equal(raw.get(history),before.get(history));
  assert.equal(raw.get(cfg),before.get(cfg));
}
{
  const {raw,store}=device({bad:coins,onSet(k,v,map){
    if(k===history) map.set(cfg,'{"newer":true}');
  }});
  assert.equal(store.buy('potion',now).err,'check');
  assert.equal(raw.get(cfg),'{"newer":true}');
  assert.equal(raw.get(coins),'150');
}
console.log('✓ 雙地點、既有外觀、低容量回滾、靜默失敗、損壞資料、重複兌換、換帳號、並行變更');
