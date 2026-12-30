import {signal,effect} from '../../core/lib.mjs';
import {me} from '../../core/account.mjs';
import {openTabFilter} from '../../core/workspace.mjs';
import {isOn} from '../../core/registry.mjs';

// 音檔和原文只留在分頁記憶體。短暫切去翻譯或模型設定，回來仍可繼續編輯。
const rooms=new Map(), ttl=15*60*1000;
export const blank=()=>({title:'',file:null,recorded:false,seconds:0,marks:[],rows:[],outline:null,review:null,audioPending:false,textPending:false,marksPending:false});
// 離開工作室會暫存 15 分鐘，離開分頁則會失去記憶體內的成果。
// 只在錄音或使用者有尚未存出的內容時請瀏覽器提醒。匯入的原檔不必重存。
function protect(room){
  const warn=e=>{e.preventDefault();e.returnValue='';};
  return effect(()=>{
    const data=room.data.value,phase=room.state.value?.phase;
    if(phase&&phase!=='waiting'||data.audioPending||data.textPending||data.marksPending){
      window.addEventListener('beforeunload',warn);
      return ()=>window.removeEventListener('beforeunload',warn);
    }
  });
}
function forget(room){
  if(rooms.get(room.id)!==room)return;
  rooms.delete(room.id);
  room.unprotect();
  clearTimeout(room.timer);
  room.recording?.discard();
  room.controller?.abort();
  room.data.value=blank();
}
export function roomFor(id,owner){
  let room=rooms.get(id);
  if(room&&(room.owner!==owner||room.until&&Date.now()>=room.until)){
    forget(room);room=null;
  }
  if(!room){
    const data=signal(blank());
    const live=()=>rooms.get(id)===room&&owner===me.peek().id;
    const change=patch=>{
      if(!live())return;
      const last=data.peek();
      data.value={...last,
        ...(patch.rows&&patch.rows!==last.rows&&{review:null,textPending:!!patch.rows.length}),
        ...(patch.marks&&patch.marks!==last.marks&&{marksPending:!!patch.marks.length}),
        ...patch};
    };
    room={id,owner,data,change,live,state:signal(null),serial:0,version:0};
    room.unprotect=protect(room);
    rooms.set(id,room);
  }
  clearTimeout(room.timer);
  room.until=0;
  return room;
}
export function leave(room){
  if(!room.live())return;
  room.controller?.abort();
  room.recording?.stop();
  room.until=Date.now()+ttl;
  room.timer=setTimeout(()=>forget(room),ttl);
}
effect(()=>{
  const owner=me.value.id, on=isOn('voice'),visible=openTabFilter();
  for(const room of rooms.values())if(room.owner!==owner||!on||!visible(room.id))forget(room);
});
