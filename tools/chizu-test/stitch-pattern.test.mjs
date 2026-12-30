import assert from 'node:assert/strict';
import {test} from 'node:test';
import {quietLine} from '../../chizu/modules/scan/stitch/breaks.mjs';
import {pattern,search,checkCount} from '../../chizu/modules/scan/stitch/pattern.mjs';
import {addMasks,groups,revise,uniqueAreas} from '../../chizu/modules/scan/stitch/masks.mjs';
import {blank,pairKey,reorder} from '../../chizu/modules/scan/stitch/layout.mjs';

const pixels=(width,height,fill=255)=>({width,height,data:new Uint8ClampedArray(4*width*height).fill(fill)});
function logo(tile,x,y,n=0){
  for(let j=0;j<21;j++)for(let i=0;i<27;i++){
    const k=4*((y+j)*tile.width+x+i);
    tile.data.set([(i+j)%7<4?40+n:220-n,Math.abs(8-i)*10+n,j*11+n,255],k);
  }
}
test('非方形圖案能在行首、最右下角及不同區塊比對，容許小幅色差',()=>{
  const patch=pixels(27,21);logo(patch,0,0);
  const tile=pixels(270,87);logo(tile,0,0);logo(tile,243,66,6);logo(tile,75,5,60);
  const found=[],needle=pattern(patch);
  search(tile,needle,found,14,100);search(tile,needle,found,14,100);
  assert.deepEqual(found.map(({x,y})=>[x,y]),[[14,100],[257,166]]);
  assert.equal(found[0].cost,0);
  assert.throws(()=>pattern(pixels(32,32)),/單色/);
  assert.throws(()=>pattern(pixels(8,5)),/512/);
  assert.throws(()=>checkCount(500),/太多/);
});
test('調整只作用於選定整組，重排後找不到的舊交集保留為獨立遮罩',()=>{
  const items=['a','b','c'].map(id=>({id,width:300,height:500,masks:[]}));
  const doc={...blank(),items},[a,b,c]=items;
  doc.guesses[pairKey(a,b,'y')]={matched:true,offset:320,top:30,bottom:17};
  doc.guesses[pairKey(b,c,'y')]={matched:true,duplicate:true};
  const r={index:0,x:11,y:381,w:36,h:38},other={...r,y:80};
  const input=[r,other,{...r,index:1,y:61},{...r,index:2,y:61}];
  assert.deepEqual(uniqueAreas(doc,input),[r,other]);
  const next=addMasks(doc,[r,other],'solid'),[entry,second]=groups(next);
  assert.equal(entry.parts,3);assert.equal(second.parts,1);
  assert.equal(revise(next,entry,r,'solid'),next);
  const wider=revise(next,entry,{...r,w:40},'blur');
  assert.deepEqual(wider.items.map(f=>f.masks.map(m=>m.w)),[[36,40],[40],[40]]);
  assert.deepEqual(wider.items.map(f=>f.masks.map(m=>m.type)),[['solid','blur'],['blur'],['blur']]);
  assert.equal(next.items[0].masks[0].w,36);
  const sorted=reorder(next,2,0),first=groups(sorted).find(g=>g.parts===3);
  assert.equal(first.index,1);
  const resized=revise(sorted,first,{...r,y:373},'solid');
  assert.deepEqual(resized.items.map(f=>f.masks.map(m=>m.y)),[[61],[80,373],[53]]);
  assert.equal(groups(resized).length,3);
  const changed=revise(sorted,first,r,'pixel');
  assert.equal(groups(changed).length,2);
  assert.ok(changed.items.every(f=>f.masks.some(m=>m.type==='pixel')));
});

test('分頁傾向在文字下方的空白，支援深淺背景與指定的窄搜尋範圍',()=>{
  for(const bg of [0,255]){
    const image=pixels(240,90,bg);
    for(let y=20;y<54;y++)for(let x=27;x<204;x+=6){
      const key=(y*image.width+x)*4;
      image.data.fill(255-bg,key,key+3);
    }
    const y=quietLine(image,45,6,83);
    assert.ok(y>54&&y<60);
    const horizontal=pixels(image.height,image.width,bg);
    for(let j=0;j<image.height;j++)for(let i=0;i<image.width;i++){
      const from=(j*image.width+i)*4,to=(i*horizontal.width+j)*4;
      horizontal.data.set(image.data.subarray(from,from+4),to);
    }
    assert.equal(quietLine(horizontal,45,6,83,'x'),y);
    assert.equal(quietLine(image,11,5,15),11);
    const forced=quietLine(image,43,41,45);
    assert.ok(forced>=41&&forced<=45);
  }
});
