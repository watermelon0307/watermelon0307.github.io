// 工作室暫存只使用記憶體，沒有 IndexedDB、同步或序列化。分頁、並排與浮窗各自獨立。
import {signal,effect} from './lib.mjs';
import {me} from './account.mjs';
import {isOn} from './registry.mjs';
import {tabs,activeTab} from './router.mjs';

const TTL=15*60*1000;
export const draftKey=pane=>pane.id==='main'?'tab/'+activeTab.value:pane.id;

export function openTabFilter(){
  const list=tabs.value;
  return id=>typeof id!=='string'||!id.startsWith('tab/')||list.some(t=>'tab/'+t.id===id);
}

// 有待保存的修改才提醒離頁；關閉分頁、停用工具或切換帳號立即清除。
export function workspace(module,blank,revise=(before,patch)=>({...before,...patch})){
  const rooms=new Map();
  function sessionFor(id,owner){
    let room=rooms.get(id);
    if(room&&(room.owner!==owner||room.until&&Date.now()>=room.until)){
      clear(room);room=null;
    }
    if(!room){
      const data=signal(blank());
      const live=()=>rooms.get(id)===room&&owner===me.peek().id;
      const update=patch=>{if(live())data.value=revise(data.peek(),patch);};
      const protect=e=>{e.preventDefault();e.returnValue='';};
      const unwatch=effect(()=>{
        if(!data.value.dirty)return;
        window.addEventListener('beforeunload',protect);
        return ()=>window.removeEventListener('beforeunload',protect);
      });
      room={id,owner,data,live,update,unwatch};
      rooms.set(id,room);
    }
    clearTimeout(room.timer);
    room.until=0;
    return room;
  }
  function clear(room){
    if(rooms.get(room.id)!==room)return;
    rooms.delete(room.id);
    clearTimeout(room.timer);
    room.unwatch();
    room.controller?.abort();
    room.data.value=blank();
  }
  function leave(room,immediate=false){
    if(!room.live())return;
    room.controller?.abort();
    room.controller=null;
    if(immediate)return clear(room);
    room.until=Date.now()+TTL;
    room.timer=setTimeout(()=>clear(room),TTL);
  }
  effect(()=>{
    const owner=me.value.id,on=isOn(module),visible=openTabFilter();
    for(const room of rooms.values())if(room.owner!==owner||!on||!visible(room.id))clear(room);
  });
  return {sessionFor,leave};
}
