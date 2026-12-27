import test from 'node:test';
import assert from 'node:assert/strict';
import {adjust,aspect,dimensions,frame,material,photoStyle,orient} from '../../chizu/modules/ledger/card-frame.mjs';

test('直式、橫式和全景照片填滿卡片，等比例放大，不露出空邊',()=>{
  for(const ratio of [1/32,9/16,1,aspect,4/3,16/9,16]){
    for(const zoom of [1,1.35,2,4]){
      for(const [x,y] of [[0,100],[50,50],[100,0],[18,78]]){
        const look={ratio,x,y,zoom},r=dimensions(look,316,200);
        assert.ok(r.left<=0&&r.top<=0&&r.left+r.width>315.999&&r.top+r.height>199.999);
        assert.ok(Math.abs(r.width/r.height-ratio)<1e-6);
        const style=photoStyle(look);
        assert.ok(Math.abs(parseFloat(style.left)*3.16-r.left)<1e-6);
        assert.ok(Math.abs(parseFloat(style.top)*2-r.top)<1e-6);
      }
    }
  }
});
test('拖曳、捏合和放大中心，越過邊界或損壞設定仍有限制',()=>{
  const look={ratio:1,zoom:2,x:50,y:50},d=dimensions(look,316,200);
  const moved=adjust(look,316,200,28,-34);
  const pos=dimensions({...look,...moved},316,200);
  assert.equal(Math.round(pos.left-d.left),28);assert.equal(Math.round(pos.top-d.top),-34);
  const zoomed=adjust(look,316,200,0,0,2,85,87);
  const next=dimensions({...look,...zoomed},316,200);
  assert.equal(Math.round(next.left),85+2*(d.left-85));
  assert.equal(Math.round(next.top),87+2*(d.top-87));
  assert.deepEqual(adjust(look,316,200,-800,1024,8),{zoom:4,x:100,y:0});
  assert.deepEqual(adjust(look,0,0,99,99),frame(look));
  assert.deepEqual(frame({x:NaN,y:undefined,zoom:'bad'}),{x:50,y:50,zoom:1});
  assert.equal(material('weird'),'gloss');
});
test('旋轉和鏡射不改變原始比例，每一種卡片大小都填滿且取景可逆',()=>{
  for(const ratio of [1/8,.6,1,1.58,2,16]){
    for(const box of [1,1.12,aspect,2.4]){
      const original={ratio,x:20,y:80,zoom:1.3};
      let look=original;
      for(let i=0;i<4;i++){
        for(const it of [look,orient(look,'mirror')]){
          const size=dimensions(it,box*200,200);
          assert.ok(size.left<=0&&size.top<=0&&size.left+size.width>=box*200-1e-6&&size.top+size.height>=200-1e-6);
          const style=photoStyle(it,box);
          const w=parseFloat(style.width)*2*box,h=parseFloat(style.height)*2;
          assert.ok(Math.abs(w/h-ratio)<1e-6);
          assert.ok(Math.abs(parseFloat(style.top)*2+(h-size.height)/2-size.top)<1e-6);
          assert.ok(Math.abs(parseFloat(style.left)*2*box+(w-size.width)/2-size.left)<1e-6);
          assert.deepEqual(frame(orient(orient(it,'left'),'right')),frame(it));
          assert.deepEqual(frame(orient(orient(it,'mirror'),'mirror')),frame(it));
        }
        look=orient(look,'right');
      }
      assert.deepEqual(frame(look),frame(original));
    }
  }
  assert.deepEqual(frame({turn:'1',mirror:'true'}),frame());
});
