import test from 'node:test';
import assert from 'node:assert/strict';
import {position,rectangle,validRect,pixels,scaled,fits,move,selected,samples,captionAt,visionRequest,sheetText} from '../../chizu/modules/scan/model.mjs';
import {rowsOf} from '../../chizu/modules/voice/transcript.mjs';
import {imagePDF,folder} from '../../chizu/modules/scan/output.mjs';
import {listZip} from '../../chizu/fmt/zip.mjs';

const page=(name='',checked=true)=>({name,checked,text:'內容'+name,blob:new Blob(['document-image-'+name],{type:'image/jpeg'}),width:960,height:640});

test('裁切向內、黑框向外取整，調換方向拖曳仍在原圖範圍內',()=>{
  const box=rectangle({x:90,y:88},{x:12,y:7});
  assert.deepEqual(box,{left:12,top:7,right:90,bottom:88});
  assert.deepEqual(rectangle({x:123,y:101},{x:-3,y:-45}),{left:0,top:0,right:100,bottom:100});
  assert.equal(rectangle({x:NaN,y:15},{x:55,y:65}),null);
  assert.throws(()=>pixels({...box,left:100},110,40));
  assert.throws(()=>pixels({...box,right:13},1,8));
  assert.throws(()=>pixels(box,-3,5));
  for(const w of [1,17,63,99,117,259,1108,1200,2400]){
    const h=w+13;
    for(let i=-2;i<=1020;i++){
      const rect=rectangle({x:i/10,y:74.99},{x:33.02,y:i/11});
      if(!validRect(rect))continue;
      const r=pixels(rect,w,h,true);
      assert.ok(r.x<=w*rect.left/100&&r.x+r.width>=w*rect.right/100);
      assert.ok(r.y<=h*rect.top/100&&r.y+r.height>=h*rect.bottom/100);
      assert.ok(r.x>=0&&r.y>=0&&r.x+r.width<=w&&r.y+r.height<=h);
      if((rect.right-rect.left)*w<220||(rect.bottom-rect.top)*h<220)continue;
      const c=pixels(rect,w,h);
      assert.ok(c.x>=w*rect.left/100&&c.x+c.width<=w*rect.right/100);
      assert.ok(c.y>=h*rect.top/100&&c.y+c.height<=h*rect.bottom/100);
    }
  }
});

test('照片依長邊等比縮小，張數和總量都有界線',()=>{
  assert.deepEqual(scaled(4800,3600),[2400,1800]);
  assert.deepEqual(scaled(1,20000),[1,2400]);
  assert.deepEqual(scaled(300,500),[300,500]);
  for(const [w,h] of [[1,0],[0,123],[1.1,120],[Infinity,9],[9999,9999],[40000,1]])assert.throws(()=>scaled(w,h));
  assert.equal(fits(Array(24).fill(page())).length,24);
  assert.throws(()=>fits(Array(25).fill(page())),/24/);
  assert.throws(()=>fits([{blob:{size:64000001}}]),/64 MB/);
});

test('只匯出勾選的內容，移動頁面不破壞來源',()=>{
  const a=page('第一'),b=page('第二',false),c={...page('第三'),time:63.5};
  const items=[a,b,c];
  assert.equal(move(items,1,8),items);
  const rows=move(items,2,0);
  assert.deepEqual(items,[a,b,c]);
  assert.deepEqual(selected(rows),[c,a]);
  assert.equal(sheetText([b]),'');
  assert.equal(sheetText(rows,'重點'),'[1] 00:01:03.500\n內容第三\n\n[2] 第一\n內容第一\n\n重點');
});

test('分鏡使用區間中點，時間有限且落在影片內',()=>{
  assert.deepEqual(samples(12,3,2,8),[3,5,7]);
  assert.deepEqual(samples(6,1),[3]);
  assert.deepEqual(samples(12,6),[1,3,5,7,9,11]);
  for(const pair of [[Infinity,1],[0,1],[1,0],[2,7],[4,2,2,2],[5,1,-1,4],[2,1,0,3],[4,1,0,NaN]])assert.throws(()=>samples(...pair));
  const cues=rowsOf('WEBVTT\n\n00:00:00.000 --> 00:00:08.000\n甲\n\n00:00:02.000 --> 00:00:04.000\n乙');
  assert.equal(captionAt(cues,2),'乙');
  assert.equal(captionAt(cues,4),'甲');
  assert.equal(captionAt(cues,8),'');
});

test('給模型的文字只含明確輸入、圖號與時間，不帶檔名、逐頁文字或外加字幕',()=>{
  const a={...page('測試原檔名'),time:65.25,text:'另外輸入的字幕'};
  for(const mode of ['ocr','timeline','question','compare','explain']){
    const req=visionRequest([a,page('不公開')],mode,'兩張圖有哪些顏色？');
    assert.doesNotMatch(req,/測試原檔名|不公開|另外輸入的字幕/);
    assert.match(req,/\[1\] 00:01:05\.250、\[2\]/);
    assert.match(req,/有哪些顏色/);
  }
  assert.throws(()=>visionRequest([], 'ocr'));
  assert.throws(()=>visionRequest([a], 'compare'));
  assert.throws(()=>visionRequest([a], 'question','   '));
  assert.throws(()=>visionRequest(Array(7).fill(a),'explain'));
  assert.throws(()=>visionRequest([a], 'toString'));
});

test('影像 PDF 的交叉參照指向各物件開頭，只有勾選畫面的資料，沒有文字草稿',async()=>{
  const on=()=>true,b={...page('B'),width:110,height:170,text:'PRIVATE'};
  const doc=await imagePDF([page('A'),b],on);
  assert.equal(doc.type,'application/pdf');
  const data=await doc.text(),start=Number(/startxref\n(\d+)/.exec(data)[1]);
  assert.match(data,/^%PDF-1\.4/);
  assert.doesNotMatch(data,/PRIVATE/);
  assert.ok(data.indexOf('document-image-A')<data.indexOf('document-image-B'));
  assert.match(data,/\/Count 2 \/Kids \[3 0 R 6 0 R\]/);
  assert.match(data,/\/MediaBox \[0 0 842 595\]/);
  assert.match(data,/\/MediaBox \[0 0 595 842\]/);
  const table=data.slice(start).split('\n');
  assert.deepEqual(table.slice(0,2),['xref','0 9']);
  for(let i=1;i<9;i++){
    const pointer=Number(table[i+2].slice(0,10));
    assert.ok(data.slice(pointer).startsWith(i+' 0 obj'));
  }
  await assert.rejects(imagePDF([],on),/勾選/);
  await assert.rejects(imagePDF([b],()=>false),{name:'AbortError'});
  await assert.rejects(folder([b],()=>false),{name:'AbortError'});
  const zip=new Uint8Array(await (await folder([b,page('A')],on)).arrayBuffer());
  assert.deepEqual(listZip(zip).map(e=>e.name),['page-01.jpg','page-02.jpg']);
});

test('時間碼可接受全形、SRT 與秒數，拒絕不完整或跨分鐘的秒數',()=>{
  for(const input of ['00:01:23.5','01:23,500','０１：２３．５０','83.5','1:23.500'])assert.equal(position(input),83.5);
  assert.equal(position('0'),0);
  for(const bad of ['','NaN','-1','1e5','1::2','00:3','1:60','5:64:02','1.1234','12:30.'])assert.ok(Number.isNaN(position(bad)));
  const pages=[1,2].map(video=>({...page('私密原檔名'),video,time:12.5,text:'編輯後的逐字稿'}));
  assert.ok(sheetText(pages).includes('編輯後的逐字稿'));
  assert.ok(!visionRequest(pages,'timeline').includes('編輯後的逐字稿'));
  for(const text of [sheetText(pages),visionRequest(pages,'timeline')]){
    assert.match(text,/V1 · 00:00:12.500/);
    assert.match(text,/V2 · 00:00:12.500/);
    assert.ok(!text.includes('私密原檔名'));
  }
});
