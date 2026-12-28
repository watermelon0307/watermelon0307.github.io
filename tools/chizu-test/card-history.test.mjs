import { test } from 'node:test';
import assert from 'node:assert/strict';
import { framing } from '../../chizu/modules/ledger/card-history.mjs';

test('快移、捏合和滑桿各算一次取景，復原不保存影像、識別碼或裁切設定',()=>{
  const h=framing({draft:new Blob(['秘密']),img:'不可帶入',cropToFrame:true,ratio:3,zoom:2,turn:1,mirror:true,finish:'foil'});
  const start={turn:1,mirror:true,framed:false,x:50,y:50,zoom:2,finish:'foil'};
  assert.deepEqual(h.value,start);
  assert.equal(h.undo(),null);
  for(let i=1;i<=30;i++)h.edit({...h.value,x:50+i,zoom:2+i/100},'drag');
  const moved={...start,x:80,zoom:2.3};
  assert.deepEqual(h.value,moved);
  h.end();
  for(let i=1;i<=20;i++)h.edit({...h.value,zoom:2.3+i/100},'range');
  assert.equal(h.value.zoom,2.5);
  assert.deepEqual(h.undo(),moved);
  assert.deepEqual(h.undo(),start);
  assert.equal(h.canUndo,false);
  assert.deepEqual(h.redo(),moved);
  assert.equal(h.redo().zoom,2.5);
  assert.equal(h.canRedo,false);
  h.undo();
  h.edit({finish:'matte'});
  assert.equal(h.canRedo,false);
  assert.deepEqual(h.value,{zoom:1,x:50,y:50,finish:'matte',turn:0,mirror:false,framed:false});
});

test('重複設定與同一次拖回原處不新增記錄，最多保留 30 次',()=>{
  const h=framing({});
  h.edit({x:60},'drag');h.edit({x:50},'drag');
  assert.equal(h.canUndo,false);
  for(let n=1;n<=45;n++){
    h.edit({x:n});
    assert.equal(h.edit({x:n}),null);
  }
  for(let x=44;x>=15;x--)assert.equal(h.undo().x,x);
  assert.equal(h.canUndo,false);
  assert.equal(h.undo(),null);
});

test('切換相框、還原和重做都會覆寫前一個排版，略過無效值',()=>{
  const h=framing({framed:'false'});
  assert.equal(h.value.framed,false);
  assert.equal(h.edit({...h.value,framed:true}).framed,true);
  assert.equal(h.undo().framed,false);
  assert.equal(h.redo().framed,true);
  assert.equal(h.edit({...h.value,framed:false}).framed,false);
  assert.equal(h.undo().framed,true);
  assert.equal(h.redo().framed,false);
});
