import {test} from 'node:test';
import assert from 'node:assert/strict';
import {blank,history,move,connection,changeJoin,dimensions,pairKey,replace,reorder,arrange} from '../../chizu/modules/scan/stitch/layout.mjs';
import {defaults,plan,readerPlan} from '../../chizu/modules/scan/stitch/output.mjs';

import {addMasks,removeMask} from '../../chizu/modules/scan/stitch/masks.mjs';

function doc(width=350,height=530){
  const d=blank();
  d.items=['a','b','c'].map(id=>({id,width,height,masks:[],blob:new Blob([id])}));
  const [a,b,c]=d.items;
  d.guesses[pairKey(a,b,'y')]={head:50,tail:100,matched:true};
  d.guesses[pairKey(b,c,'y')]={head:70,tail:40,matched:true};
  return d;
}
test('兩端裁切共用整數座標，對調、重裁與更換方向不套用舊接縫',()=>{
  const d=doc(),l=dimensions(d);
  assert.equal(l.height,1330);
  assert.equal(l.width,350);
  assert.equal(l.layers[1].clip.y,430);
  assert.equal(l.layers[1].full.y,380);
  assert.equal(l.layers[2].clip.y,870);
  assert.equal(dimensions({...d,mode:'horizontal'}).width,1050);
  assert.equal(dimensions({...d,mode:'vertical'}).height,1590);
  const manual=changeJoin(d,0,{tail:2,head:20});
  assert.equal(dimensions(manual).height,1458);
  assert.equal(dimensions({...manual,mode:'vertical'}).height,1590);
  assert.equal(changeJoin(d,0,{head:50,tail:100}),d);
  assert.equal(connection(changeJoin(manual,0,{head:50,tail:100}),0).manual,false);
  assert.equal(dimensions(reorder(d,0,1)).height,1590);
  assert.equal(connection(replace(d,'b',f=>({...f,crop:{x:0,y:10,w:350,h:520}})),0).tail,0);
});
test('略過多張重複圖之後仍能正確銜接，亦可手動取消去重',()=>{
  const d=doc();
  const ab=changeJoin(d,0,{duplicate:true});
  assert.equal(dimensions(ab).height,950);
  assert.deepEqual(dimensions(ab).skipped,[1]);
  const bc=changeJoin(ab,1,{duplicate:true});
  assert.equal(dimensions(bc).height,530);
  assert.equal(dimensions(changeJoin(bc,0,{head:0,tail:0})).height,1060);
});
test('自由位置含負座標與縮放。連續復原與重做參照同一張原圖',()=>{
  const d=doc(),a=arrange(d,'grid');
  const b=replace(a,'b',f=>({...f,free:{x:-40,y:-30,w:175}}));
  const art=dimensions(b);
  assert.equal(art.width,390);assert.equal(art.height,1090);
  assert.equal(art.layers[1].full.h,265);
  let r=history(d,d);
  for(let i=1;i<=500;i++)r=move(r,changeJoin(d,0,{head:i,tail:0}));
  for(let i=1;i<=500;i++)r=move(r,'undo');
  assert.equal(r.doc,d);assert.equal(r.dirty,false);
  for(let i=1;i<=500;i++)r=move(r,'redo');
  assert.equal(r.doc.items[0].blob,d.items[0].blob);
  assert.equal(connection(r.doc,0).head,500);
  const fresh=move(move(r,'undo'),b);
  assert.equal(move(fresh,'redo'),fresh);
});
test('自訂寬度、手動及自動切片，覆蓋所有像素且每片都符合畫布限制',()=>{
  const d=doc(1250,9800),art=dimensions(d);
  const t=plan(art,{...defaults(),width:'625',split:'1000'});
  assert.equal(t.parts.length,15);
  assert.equal(t.parts.at(-1).h,570);
  for(const a of [art,dimensions({...d,mode:'horizontal'}),dimensions(doc(5200,245))]){
    for(const format of ['jpg','png','webp','pdf']){
      const out=plan(a,{...defaults(),format});
      assert.equal(out.parts.reduce((s,r)=>s+r.w*r.h,0),a.width*a.height);
      assert.ok(out.parts.every(x=>x.w*x.h<=12000000&&x.w<=14000&&x.h<=14000));
    }
  }
  assert.throws(()=>plan(art,{...defaults(),width:'-1'}));
  assert.throws(()=>plan(art,{...defaults(),split:'0'}));
  assert.throws(()=>plan(art,{...defaults(),split:'10'}));
});

test('連拍只向下捲動幾個像素時，相鄰接縫不會讓內容多一段',()=>{
  const d=doc(),[a,b,c]=d.items;
  d.guesses[pairKey(a,b,'y')]={head:280,tail:247,matched:true};
  d.guesses[pairKey(b,c,'y')]={head:250,tail:276,matched:true};
  const art=dimensions(d);
  assert.equal(art.height,537);
  assert.deepEqual(art.layers.map(x=>x.full.y),[0,3,7]);
  for(let i=1;i<art.layers.length;i++){
    const last=art.layers[i-1].clip;
    assert.equal(last.y+last.h,art.layers[i].clip.y);
  }
});

test('重複內容的遮罩跟著圖片走，手調接縫、換方向、移除原件也不丟失',()=>{
  const d=doc();
  const [a,b,c]=d.items;
  d.guesses[pairKey(a,b,'y')]={...d.guesses[pairKey(a,b,'y')],offset:380,top:35,bottom:20};
  d.guesses[pairKey(b,c,'y')]={matched:true,duplicate:true};
  const area={index:1,x:8,y:69,w:83,h:25};
  const marked=addMasks(d,[area],'solid');
  assert.deepEqual(marked.items.map(it=>it.masks.map(m=>m.y)),[[449],[69],[69]]);
  assert.deepEqual(d.items.map(it=>it.masks.length),[0,0,0]);
  const placed=reorder(arrange(changeJoin(marked,0,{head:0,tail:0}),'grid'),2,0);
  assert.deepEqual(placed.items.map(it=>it.masks[0].y),[69,449,69]);
  assert.deepEqual(removeMask(placed,placed.items[0]).items.map(it=>it.masks.length),[0,0,0]);
  const header=addMasks(d,[{...area,index:2,y:1}],'solid');
  assert.deepEqual(header.items.map(it=>it.masks[0].y),[1,1,1]);
  const foot=addMasks(d,[{...area,index:0,y:510,h:20}],'pixel');
  assert.deepEqual(foot.items.map(it=>it.masks[0].y),[510,510,510]);
  const body=addMasks(d,[{...area,index:0,y:245}],'solid');
  assert.deepEqual(body.items.map(it=>it.masks.length),[1,0,0]);
  const both=addMasks(marked,[{...area,index:0,y:390}],'blur');
  assert.deepEqual(removeMask(both,both.items[0]).items,marked.items);
  d.guesses={};
  assert.deepEqual(addMasks(d,[area],'solid').items.map(it=>it.masks.length),[0,1,0]);
});
test('橫向遮罩換算裁切原點，且只覆蓋兩張共同可見的範圍',()=>{
  const d=doc();
  d.axis='x';
  const [a,b]=d.items;
  a.crop={x:20,y:25,w:300,h:420};b.crop={x:0,y:12,w:310,h:420};
  d.guesses[pairKey(a,b,'x')]={matched:true,offset:195,top:15,bottom:2};
  const r=addMasks(d,[{index:0,x:223,y:65,w:41,h:36}],'solid').items[1].masks[0];
  assert.deepEqual([r.x,r.y,r.w,r.h],[15,52,34,36]);
});

test('交接用的每頁不超出影像工具限制，預設分段避免只剩一行並保留自訂高度',()=>{
  const art={width:560,height:2401,layers:[{}]};
  const page=readerPlan(art,defaults());
  assert.deepEqual(page.parts.map(p=>p.h),[1201,1200]);
  assert.equal(page.width,560);
  assert.deepEqual(readerPlan(art,{...defaults(),format:'pdf',split:'600'}).parts.map(p=>p.h),[600,600,600,600,1]);
  assert.throws(()=>readerPlan(art,{...defaults(),split:'99'}),/24/);
  for(const [width,height] of [[201,131120],[7200,2778],[2400,2400],[1294,366]]){
    const result=readerPlan({width,height,layers:[{}]},defaults());
    assert.ok(result.parts.length<=24);
    assert.equal(result.parts.reduce((n,p)=>n+p.h,0),result.height);
    assert.ok(result.parts.every(p=>p.w<=2400&&p.h<=2400&&p.w===result.width));
    assert.ok(Math.abs(result.width/width*height-result.height)<1);
  }
});
