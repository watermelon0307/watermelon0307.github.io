import {test} from 'node:test';
import assert from 'node:assert/strict';
import {countCrossings} from '../../chizu/graph/layered-order.mjs';
import {rng} from '../../chizu/graph/community.mjs';

test('流程圖只計真正交叉的線，同一個出口或入口的重疊線不重複計數',()=>{
  const r=rng(66);
  let expected=0;
  const layers=[];
  for(let t=0;t<90;t++){
    const n=Math.floor(r()*40),list=Array.from({length:n},(_,pos)=>({pos,down:[]}));
    const ends=[];
    for(const node of list){
      const count=Math.floor(r()*7);
      for(let k=0;k<count;k++){
        const b={pos:Math.floor(r()*n)},pa=(1+Math.floor(r()*3))/4,pb=(1+Math.floor(r()*4))/5;
        node.down.push({b,pa,pb});
        const x=node.pos+pa,y=b.pos+pb;
        for(const [x0,y0] of ends)if((x-x0)*(y-y0)<0)expected++;
        ends.push([x,y]);
      }
    }
    layers.push(list.reverse());
  }
  const snapshot=structuredClone(layers);
  assert.equal(countCrossings(layers),expected);
  assert.deepEqual(layers,snapshot);
});
