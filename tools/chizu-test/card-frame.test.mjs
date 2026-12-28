import test from 'node:test';
import assert from 'node:assert/strict';
import {adjust,aspect,dimensions,frame,material,photoStyle,orient,setFramed} from '../../chizu/modules/ledger/card-frame.mjs';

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

test('相框的 100% 取景在所有方向都保留整張照片，長寬比和 CSS 相符',()=>{
  for(const ratio of [1/32,9/16,1,aspect,2.1,16]){
    for(const box of [1,aspect,2.4]){
      const w=200*box,h=200,inset=16;
      for(const turn of [0,1,2,3])for(const x of [0,50,100]){
        const look={ratio,x,y:100-x,turn,framed:true,mirror:true};
        const r=dimensions(look,w,h);
        assert.ok(r.left>=inset-1e-7&&r.top>=inset-1e-7);
        assert.ok(r.left+r.width<=w-inset+1e-7&&r.top+r.height<=h-inset+1e-7);
        assert.ok(Math.abs(r.width/r.height-(turn%2?1/ratio:ratio))<1e-7);
        const style=photoStyle(look,box);
        const width=parseFloat(style.width)*w/100,height=parseFloat(style.height)*h/100;
        assert.ok(Math.abs(width/height-ratio)<1e-7);
        assert.ok(Math.abs(parseFloat(style.left)*w/100+(width-r.width)/2-r.left)<1e-7);
        assert.ok(Math.abs(parseFloat(style.top)*h/100+(height-r.height)/2-r.top)<1e-7);
      }
    }
  }
  assert.deepEqual(frame({framed:'true'}),frame());
});

test('相框留白可以拖曳和捏合，縮放與切換排版保留旋轉和鏡像',()=>{
  const original={ratio:2,x:10,y:60,zoom:3,mirror:true,turn:1,finish:'foil'};
  const look=setFramed(original,true);
  assert.deepEqual(look,{...original,framed:true,x:50,y:50,zoom:1});
  const initial=dimensions(look,316,200);
  const after=adjust(look,316,200,24,31);
  assert.equal(after.turn,1);assert.ok(after.mirror&&after.framed);
  assert.deepEqual(dimensions({...look,...after},316,200),{...initial,left:initial.left+24});
  const zoomed=adjust(look,316,200,0,0,1.5,170,100);
  const next=dimensions({...look,...zoomed},316,200);
  assert.equal(Math.round(next.left),170+1.5*(initial.left-170));
  assert.equal(Math.round(next.top),100+1.5*(initial.top-100));
  const straight=adjust(look,316,200,10,0,(316-32)/initial.width);
  assert.equal(straight.x,50);
  assert.deepEqual(setFramed({...look,...zoomed},false),{...look,framed:false});
});
