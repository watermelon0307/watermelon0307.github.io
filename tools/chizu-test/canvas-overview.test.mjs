import {test} from 'node:test';
import assert from 'node:assert/strict';
import {Model} from '../../chizu/canvas/model.mjs';
import {Camera} from '../../chizu/canvas/camera.mjs';
import {Sheet} from '../../chizu/canvas/sheet.mjs';
import {Stage} from '../../chizu/canvas/stage.mjs';

// 測試舞台用的真實文件、鏡頭和空間索引，只省略建立 DOM。
function overview(){
  const nodes=Array.from({length:500},(_,i)=>({
    id:'a'+i,type:'sticky',w:100,h:100,x:i%25*120-1500,y:Math.floor(i/25)*120-1200
  }));
  const model=new Model({nodes,edges:[]}),cam=new Camera();
  cam.resize(900,680);cam.zoom=.1;
  const stage=Object.assign(Object.create(Stage.prototype),{
    s:{model,cam,moving:new Set(),typeOf:()=>({}),isContainer:()=>false},
    views:new Map(),under:{},over:{}
  });
  stage.cull();
  return stage;
}
test('整面參考板已縮為色塊時重用上次分層，跨回細節、焦點、移出範圍和修改都要重算',()=>{
  const stage=overview(),{cam,model}=stage.s;
  assert.equal(stage.boxes.length,500);
  assert.equal(stage.queue.length,0);
  cam.zoom=.04;
  assert.equal(stage.needsCull(cam),false);
  cam.zoom=.22;
  assert.equal(stage.needsCull(cam),true);
  cam.zoom=.04;cam.x=20000;
  assert.equal(stage.needsCull(cam),true);
  cam.x=0;stage.s.focusId='a0';
  assert.equal(stage.needsCull(cam),true);
  stage.s.focusId=null;
  assert.equal(stage.needsCull(cam),false);
  model.apply([{op:'set',kind:'node',id:'a1',value:{w:3000}}]);
  assert.equal(stage.needsCull(cam),true);
  stage.cull();
  assert.ok(stage.queue.includes('a1'));
});
test('連線超出節點時不能沿用未畫完的區域，整張重用仍遵守縮放倍率與視窗尺寸',()=>{
  const {s:{cam}}=overview();
  const sheet=Object.assign(Object.create(Sheet.prototype),{cam:{...cam},pad:60,whole:false});
  cam.zoom=.065;
  assert.equal(sheet.covers(cam),false);
  sheet.whole=true;assert.equal(sheet.covers(cam),true);
  cam.zoom=.025;assert.equal(sheet.covers(cam),false);
  assert.equal(sheet.covers(cam,true),true);
  assert.equal(sheet.crisp(cam),false);
  sheet.whole=false;assert.equal(sheet.covers(cam,true),false);
  sheet.whole=true;cam.zoom=.01;assert.equal(sheet.covers(cam,true),false);
  cam.zoom=.065;cam.resize(800,600);assert.equal(sheet.covers(cam),false);
});
test('查詢和重畫大量舊路線後仍會開始計算新路線，下幀繼續直到全數畫完',t=>{
  let time=0;
  t.mock.method(performance,'now',()=>time);
  const ids=['a','b','c','d'],routes=new Map([['a',true]]);
  const wires={routes,index:{query:()=>ids},isOver:()=>false};
  const area={x:0,y:0,w:10,h:10};
  const stage=Object.assign(Object.create(Stage.prototype),{
    s:{model:{edge:id=>({id})},liveEdges:new Set(),wires},
    edgeItem(id){time+=10;routes.set(id,true);return {route:{box:area}};}
  });
  for(let i=2;i<=ids.length;i++){
    stage.wireDebt=false;
    assert.equal(stage.edgesIn(area,false).length,i);
    assert.equal(stage.wireDebt,i<ids.length);
  }
});

test('尚未完成的路線先分幀計算，畫完一層才重畫該層，已刪除的連線不會復活',t=>{
  let time=0;
  t.mock.method(performance,'now',()=>time);
  const computed=[];
  const model={edge:id=>id!=='removed'};
  const wires={routes:new Map([['ready',null]]),route(id){computed.push(id);time+=4;this.routes.set(id,{id});}};
  const under={pending:['second','ready','removed','first'],dirty:false},over={dirty:false};
  const stage=Object.assign(Object.create(Stage.prototype),{
    s:{model,wires},moving:true,under,over,wireDebt:false
  });
  stage.prepareWires(under);
  assert.deepEqual(computed,['first']);
  assert.equal(stage.wireDebt,true);
  assert.equal(under.dirty,false);
  stage.wireDebt=false;
  stage.prepareWires(under);
  assert.deepEqual(computed,['first','second']);
  assert.equal(under.pending.length,0);
  assert.equal(stage.wireDebt,true);
  assert.equal(under.dirty,true);
  assert.equal(over.dirty,false);
});
