import test from 'node:test';
import assert from 'node:assert/strict';
import {route,consistent,movement} from '../../chizu/modules/scan/stitch/travel.mjs';
import {pairKey} from '../../chizu/modules/scan/stitch/layout.mjs';
import {sequence,proposals} from '../../chizu/modules/scan/stitch/sequence.mjs';
import {match,strip,BANDS} from '../../chizu/modules/scan/stitch/match.mjs';

const rand=i=>{
  let u=i+12345;
  u=Math.imul(u^(u>>>13),0x5bd1e995);
  return ((u^(u>>>15))>>>0)%231;
};
function make(row,length=860){
  const bytes=new Uint8ClampedArray(length*BANDS*4);
  for(let y=0;y<length;y++)for(let x=0;x<BANDS;x++)for(let c=0;c<3;c++)
    bytes[(y*BANDS+x)*4+c]=row(y,x,c);
  return strip(bytes,length);
}
function screen(offset,height=860,{chrome=0,noise=0,seed=0,night=false,flat=false}={}){
  return make((y,x,c)=>{
    const t=y<chrome||y>=height-chrome?y+6000:y+offset+seed;
    let color=flat?rand(t*671+x*3+c):
      (t%57>=21||x<3||x>33)?244:t%5===0?119:rand(t*671+x*3);
    if(night)color=255-color;
    return color+noise*(rand(y*229+x*3+c)/115-1);
  },height);
}
const check=(a,b,d,options)=>{
  const r=match(a,b,options);
  assert.equal(r.offset,d,JSON.stringify(r));
  assert.equal(a.length-r.head-r.tail,d);
  assert.equal(a.length+b.length-r.head-r.tail,d+b.length);
  assert.ok(r.head>=r.top&&r.tail>=r.bottom);
};

test('去重接縫保留首尾，跨越不同捲動距離和不同高度',()=>{
  for(const size of [140,395,860,2400,8610]){
    const a=screen(0,size,{flat:true});
    for(const d of [2,Math.round(size*.37),Math.floor(size*.88)])check(a,screen(d,size,{flat:true}),d);
  }
  check(screen(0,616),screen(300,431),300);
});

test('聊天工具列只保留首尾，深色模式及輕微壓縮雜訊不影響位移',()=>{
  for(const night of [true,false])for(const d of [37,167,403,571]){
    const opt={night,chrome:98},a=screen(0,860,opt);
    check(a,screen(d,860,opt),d,{chat:true});
    check(a,screen(d,860,{...opt,noise:3}),d,{chat:true,video:true});
  }
});

test('相同畫面會標記重複，多個可能接縫或內容不明則不裁',()=>{
  const a=screen(0);
  assert.equal(match(a,screen(0)).duplicate,true);
  assert.equal(match(a,screen(1267)).matched,false);
  assert.equal(match(a,screen(44,700,{flat:true})).matched,false);
  assert.equal(match(make(()=>255),make(()=>255)).matched,false);
  const stripe=d=>make((y,x)=>(y+d)%21<6?(x%2)*130:250);
  assert.equal(match(stripe(0),stripe(5)).matched,false);
  assert.equal(match(screen(0,11),screen(4,11)).matched,false);
});

test('內容排序只接受唯一且位移一致的完整串列，混在一起或反覆出現時不猜',()=>{
  const link=(from,to,offset=100)=>({from,to,offset});
  const edges=[link(1,3),link(3,0),link(0,2)];
  assert.deepEqual(sequence(4,[...edges,link(1,2,300)]),[1,3,0,2]);
  for(const bad of [edges.slice(0,2),[...edges,link(0,1)],[...edges,link(1,2,200)],[link(2,3),link(0,1),link(1,3)]])
    assert.equal(sequence(4,bad),null);
});
test('先用相符的內容提名大批次接縫，略過相同位置的導覽列',()=>{
  const permutation=[6,0,4,7,1,5,2,3,9,8];
  const strips=permutation.map(index=>screen(index*493,860,{chrome:43}));
  const pairs=proposals(strips);
  for(let i=0;i<permutation.length-1;i++){
    assert.ok(pairs[permutation.indexOf(i)].includes(permutation.indexOf(i+1)),JSON.stringify({i,pairs}));
  }
  assert.ok(pairs.every(row=>row.length<=6));
});

test('捲動錄影可往返，重新驗證每一段位移，碰到跳頁保留所有畫面',()=>{
  const frames=['a','b','c','d','e','f'].map(id=>({id,width:360,height:620}));
  const record={...route(frames,[288,-201,235,235,117]),axis:'y'};
  const {primary,offsets}=record;
  assert.deepEqual(primary.map(f=>f.id),['a','b','d','e','f']);
  assert.deepEqual(offsets,[288,34,235,117]);
  const doc={items:primary,mode:'smart',axis:'y',guesses:{},joins:{}};
  assert.ok(!consistent(doc,0,record));
  for(const [i,offset] of offsets.entries()){
    doc.guesses[pairKey(primary[i],primary[i+1],'y')]={matched:true,offset};
  }
  assert.ok(consistent(doc,0,record));
  assert.ok(!consistent(doc,0,{...record,axis:'x'}));
  assert.ok(!consistent(doc,0,{...record,offsets:[298,34,235,117]}));
  const back=route(frames,[-208,-120,8,-23,-14]);
  assert.deepEqual(back.primary.map(f=>f.id),['f','e','c','b','a']);
  assert.deepEqual(back.offsets,[14,15,120,208]);
  assert.deepEqual(route(frames,[200,132,-3,undefined,15]),{primary:frames});
});
test('橫向、反向和靜止的錄影逐格判斷',async()=>{
  const a={x:screen(0)},b={x:screen(245)};
  const test=(a,b,opt)=>match(a,b,opt);
  const x=await movement(a,b,null,test),reverse=await movement(b,a,'x',test);
  assert.equal(x.axis,'x');assert.equal(x.delta,245);assert.equal(reverse.delta,-245);
  assert.deepEqual(await movement(a,a,'x',test),{still:true});
});
