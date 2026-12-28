import {test} from 'node:test';
import assert from 'node:assert/strict';
import {Model} from '../../chizu/canvas/model.mjs';
import {Camera} from '../../chizu/canvas/camera.mjs';
import {Sheet} from '../../chizu/canvas/sheet.mjs';
import {Stage} from '../../chizu/canvas/stage.mjs';
import {Wires} from '../../chizu/canvas/wires.mjs';
import {paintBoxes, paintEdges} from '../../chizu/canvas/paint.mjs';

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

test('畫面上的縮圖層級與逐一計算相同，忽略筆畫並保留相同邊長的臨界點', () => {
  const stage = Object.assign(Object.create(Stage.prototype), { s: { typeOf: n => n } });
  for (const count of [0, 40, 420, 421, 501, 1000, 2400]) {
    const nodes = Array.from({length: count}, (_, i) => ({ w: 100 + i % 3 * 10, h: 80 + (i % 5) * 16, ink: i % 7 === 0 }));
    for (const zoom of [0.03, 0.15, 0.3, 0.49, 0.7, 1, 1.8]) {
      const expected = [30, 46, 70, 110, 170].find(step =>
        nodes.filter(n => !n.ink && Math.max(n.w, n.h) * zoom >= step).length <= 420);
      assert.equal(stage.pickLod(nodes, zoom), expected ?? 170);
    }
  }
});

test('連續同色實線可以合併，粗細、透明度及虛線不同時保留原繪製順序', () => {
  const painted = [];
  const ctx = {
    beginPath() { this.paths = []; },
    setLineDash(value) { this.dash = value; },
    moveTo(x) { this.paths.push(x); }, lineTo() {},
    stroke() { painted.push([this.strokeStyle, this.lineWidth, this.globalAlpha, this.dash, this.paths]); }
  };
  const line = (x, changes = {}) => ({
    color: 'gold', width: 2, dash: [], dim: false,
    route: { kind: 'straight', pts: [{x, y: 0}, {x, y: 1}] },
    ...changes
  });
  paintEdges(ctx, [
    line(1), line(2), line(3, {width: 6}), line(4, {dash: [2, 3]}),
    line(5), line(6, {dim: true}), line(7, {color: 'teal'}), line(8, {color: 'teal'})
  ], { zoom: 0.2 });
  assert.deepEqual(painted, [
    ['gold', 4.5, 1, [], [1, 2, 5]], ['gold', 6, 1, [], [3]],
    ['gold', 4.5, 1, [2, 3], [4]], ['gold', 4.5, 0.25, [], [6]], ['teal', 4.5, 1, [], [7, 8]]
  ]);
  assert.equal(ctx.globalAlpha, 1);
  assert.deepEqual(ctx.dash, []);
});

test('大圖移動時保留鍵盤焦點和正在編輯的卡片，停下時恢復細節', () => {
  const stage = overview(), {cam, model} = stage.s;
  model.apply([{op:'set', kind:'node', id:'a20', value:{w:200}}]);
  cam.zoom = 0.2;
  stage.s.focusId = 'a3';
  stage.s.edit = {id:'a7'};
  stage.cull(true);
  assert.equal(stage.region.preview, true);
  assert.deepEqual(stage.queue.slice().sort(), ['a3','a7']);
  assert.equal(stage.boxes.length, 498);

  // 鏡頭停在相同位置，不能只靠移動或縮放門檻判斷要不要重新分層。
  const sheet = () => ({dirty:false, draw(){}, covers:()=>true, crisp:()=>true});
  Object.assign(stage, {
    moving:true, movedAt:0, under:sheet(), over:sheet(), stale:new Set(),
    placeWorld(){}, work(){return this.queue.length>0;}, setMoving(v){this.moving=v;}, paintLive(){}, settle(){}
  });
  assert.equal(stage.needsCull(cam), false);
  assert.equal(stage.frame(1000, false), true);
  assert.equal(stage.moving, false);
  assert.ok(!stage.region.preview);
  assert.deepEqual(stage.queue.slice().sort(), ['a20','a3','a7']);
  stage.s.focusId = stage.s.edit = null;
  stage.cull(true);
  assert.equal(stage.queue.length, 0);
  assert.equal(stage.needsCull(cam), false);
  cam.zoom = 0.32;
  assert.equal(stage.needsCull(cam), true);
});

test('移至上層、復原與刪除線條後，正確判斷何時需要查上層的線', () => {
  const line = {id:'e', from:{node:'a'}, to:{node:'b'}};
  const edges = new Map([['e', line]]);
  const model = {edges, edge:id=>edges.get(id), restBox:()=>({x:0,y:0,w:60,h:30})};
  const wires = new Wires({model});
  const refresh = () => wires.touch([{kind:'edge',id:'e'}]);
  assert.equal(wires.above.size, 0);
  let queries = 0;
  const area = {x:0,y:0,w:100,h:100}, query = wires.index.query.bind(wires.index);
  wires.index.query = box => { queries++; return query(box); };
  const stage = Object.assign(Object.create(Stage.prototype), {
    s:{model,wires,liveEdges:new Set()}, edgeItem:()=>({route:{box:area}})
  });
  assert.deepEqual(stage.edgesIn(area, true), []);
  assert.equal(queries, 0);
  edges.set('e', {...line, over:true});
  refresh();
  assert.ok(wires.above.has('e'));
  assert.equal(stage.edgesIn(area, true).length, 1);
  assert.equal(queries, 1);
  edges.set('e', line);
  refresh();
  assert.equal(wires.above.size, 0);
  edges.set('e', {...line, to:{x:60,y:40}});
  refresh();
  assert.ok(wires.above.has('e'));
  edges.delete('e');
  refresh();
  assert.equal(wires.above.size, 0);
});

test('畫布外的卡片不必取得縮圖，描邊、旋轉物件和沒有裁切範圍的輸出仍會畫', () => {
  const tiles = [
    { id:'in', x:40, y:60, w:20, h:20 }, { id:'border', x:102, y:50, w:10, h:10 },
    { id:'out', x:110, y:50, w:20, h:20 }, { id:'turned', x:110, y:40, w:5, h:80, rot:60 }
  ];
  const options = {
    zoom:0.5, boxOf:id=>tiles.find(t=>t.id===id),
    looks:n=>{ seen.push(n.id); return {}; }
  };
  const seen = [];
  paintBoxes({}, tiles, {...options, area:{x:0,y:0,w:100,h:100}});
  assert.deepEqual(seen, ['in','border','turned']);
  seen.length = 0;
  paintBoxes({}, tiles, options);
  assert.deepEqual(seen, tiles.map(n=>n.id));
});

test('避開畫布外的已知連線，保留剛好擦到邊緣的線，第一次算出的路線也要裁切', () => {
  const area = {x:0,y:0,w:100,h:100};
  const near = {box:{x:119,y:60,w:30,h:5}}, far = {box:{x:121,y:60,w:30,h:5}};
  const routes = new Map([['empty',null],['near',near],['outside',far]]);
  const ids = [...routes.keys(), 'fresh'];
  const wires = {routes, isOver:()=>false, index:{query:()=>ids}};
  const styled = [];
  const stage = Object.assign(Object.create(Stage.prototype), {
    s:{model:{edge:id=>({id})},wires,liveEdges:new Set()},
    edgeItem(id, live, edge, cached) {
      styled.push(id);
      return {edge, route:cached ?? far};
    }
  });
  assert.deepEqual(stage.edgesIn(area, false).map(it=>it.edge.id), ['near']);
  assert.deepEqual(styled, ['near','fresh']);
});

test('移動預覽可跳過離開畫面的縮圖，靜止時兩層都恢復完整繪製範圍',()=>{
  const stage=overview(), {s}=stage, seen=[];
  s.dimmed=()=>false;
  Object.assign(stage, {
    boxes:[s.model.get('a0')], tops:[s.model.get('a1')], inks:[], queue:[],
    edgesIn:()=>[], stillBox:id=>s.model.get(id),
    look:n=>{seen.push(n.id);return {};}
  });
  const draw=()=>{
    const area={x:0,y:0,w:100,h:100};
    stage.paintUnder({},area,s.cam);
    stage.paintOver({},area,s.cam);
  };
  stage.region.preview=true;
  draw();
  assert.deepEqual(seen,[]);
  stage.region.preview=false;
  draw();
  assert.deepEqual(seen,['a0','a1']);
});
