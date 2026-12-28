// 每次拖曳、捏合或拉動滑桿只算一步。歷史只記取景參數與材質，不收照片、檔名及遮蓋前的像素。
import { frame, material } from './card-frame.mjs';

const snapshot = look => ({turn:0,mirror:false,framed:false,...frame(look),finish:material(look.finish)});
const same = (a,b) => Object.keys(a).every(key=>a[key]===b[key]);

export function framing(look) {
  const past=[],next=[];
  let current=snapshot(look),group=null;
  const end=()=>{group=null;};
  function step(from,to){
    end();
    if(!from.length)return null;
    to.push(current);
    current=from.pop();
    return current;
  }
  return {
    get value(){return current;},
    get canUndo(){return past.length>0;},
    get canRedo(){return next.length>0;},
    edit(value,gesture=null){
      const after=snapshot(value);
      if(same(current,after))return null;
      if(!gesture||group!==gesture){
        past.push(current);
        if(past.length>30)past.shift();
      }
      group=gesture;
      next.length=0;
      current=after;
      // 同一次拖動回到原處時，不必再按一次復原。
      if(group&&same(past.at(-1),current)){past.pop();end();}
      return current;
    },
    end,
    undo:()=>step(past,next),
    redo:()=>step(next,past)
  };
}
