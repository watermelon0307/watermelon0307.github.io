import assert from 'node:assert/strict';
import { readFileSync, existsSync } from 'node:fs';
import { test } from 'node:test';
import vm from 'node:vm';

const asset = name=>new URL('../../'+name, import.meta.url);
const source = name=>readFileSync(asset(name),'utf8');
test('遊戲仍可從遊戲中心開啟，舊安裝清單不能重建遊戲與展演入口',()=>{
  let data='["drawparty","hop","festival","buddy"]';
  const ctx={window:{},localStorage:{getItem:()=>data,setItem:(_,v)=>{data=v;}}};
  vm.runInNewContext(source('os/market-builtin.js'),ctx);
  const b=ctx.window.YWBuiltin;
  for(const id of ['drawparty','hop','festival']){
    assert.equal(b.has(id),false); assert.equal(b.add(id),false); assert.equal(b.get(id),null);
  }
  assert.equal(b.got().length,1); assert.equal(b.has('buddy'),true);
  assert.equal(b.add('talkpack'),true);
  assert.deepEqual(JSON.parse(data),['buddy','talkpack']);
  assert.deepEqual(Array.from(b.get('talkpack').pack,p=>p[1]),['情侶空間','信箱','通信']);
  assert.ok(!b.get('talkpack').tags.some(t=>/A(?:NG|EG)EL/i.test(t)));
  assert.equal(b.remove('talkpack'),true); assert.equal(b.has('buddy'),true);
  for (const id of ['Hop','DrawParty']){
    assert.ok(source('os/games/catalog.mjs').includes("g('"+id+"'"));
    assert.ok(existsSync(asset('os/'+id+'.html')));
  }
});
test('已下架頁面沒有應用、捷徑、離線套件與公開劇場入口',()=>{
  for(const path of ['os/Festival.html','os/festival','chizu/modules/kitchen']) assert.ok(!existsSync(asset(path)));
  for(const name of ['os/market-builtin.js','os/icons.js','os/air/app.mjs','os/air/views.mjs','os/stage/app.mjs','os/stage/views.mjs','warmth-os.js','os/bridge.js']){
    assert.doesNotMatch(source(name),/Festival\.html|公開展演|雙人創作室|#\/kitchen/);
  }
  assert.doesNotMatch(source('sw.js'),/FESTIVAL_BUNDLE|os\/festival\/.*\.mjs/);
  const launcher=source('os/chizu/app.mjs');
  assert.match(launcher,/Bluu\.html#chizu/);
  assert.doesNotMatch(launcher,/#\/?kitchen|小廚房|食譜|週菜單/);
  assert.doesNotMatch(source('chizu/modules/index.mjs'),/'kitchen'/);
  assert.doesNotMatch(source('os/desk.js'),/#\/kitchen/);
  assert.doesNotMatch(source('index.app.js'),/stage\/:id\/festival/);
});
