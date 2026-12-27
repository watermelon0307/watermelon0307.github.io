// 只記本機操作的識別資訊。不可抄寫復原標題，裡面可能有金額、銀行與消費名稱。
import {db} from '../../core/db.mjs';
import {store} from '../../core/store.mjs';
import {areaOf} from '../../core/privacy.mjs';
import {signal} from '../../core/lib.mjs';
import {shortId} from '../../core/id.mjs';

const KEY='ledger.audit.v1',limit=500;
const traceKinds=new Set(areaOf('money').kinds);
export const fields={amount:'金額',currency:'幣別',rate:'匯率',title:'名稱',category:'分類',note:'備註',
  receipt:'收據',date:'日期',account:'帳戶',to:'轉入帳戶',split:'分攤',payer:'付款人',tags:'標籤',
  members:'成員',wishes:'共同願望',access:'成員權限',budget:'預算',cycle:'統計週期',next:'下次日期',every:'週期',start:'期初值',state:'狀態',status:'狀態',cost:'成本',
  periods:'期間對帳',reviewFlag:'核對狀態',paused:'暫停',closed:'封存',processed:'確認狀態',archived:'封存',role:'編輯權限'};
export const history=signal([]),auditError=signal(false);
let running=false,queue=Promise.resolve();
const load=value=>Array.isArray(value)?value:[];
function write(change){
  queue=queue.then(async()=>{
    for(let i=0;i<8;i++){
      const prev=await db.kvGet(KEY);
      const next=change?change(load(prev)).slice(0,limit):load(prev);
      if(!change||await db.kvSwap(KEY,prev,next)){
        history.value=next;
        auditError.value=false;
        return;
      }
    }
    throw Error('稍後再試');
  }).catch(()=>{auditError.value=true;});
  return queue;
}
export const refreshHistory=()=>write();
export const clearHistory=()=>write(()=>[]);
export const pendingHistory=()=>queue;
export function describeEvent({source,at,changes}) {
  const groups=new Map();
  for(const {before,after,id:target} of changes){
    const obj=after||before;
    if(!obj||!traceKinds.has(obj.kind))continue;
    const scope=obj.kind==='lbook'?obj.id:obj.bookId||null;
    const book=scope&&store.peek(scope);
    const action=!before?'create':!after||(!before.deletedAt&&after.deletedAt)?'delete':before.deletedAt&&!after.deletedAt?'restore':'edit';
    const sender=typeof source==='string'&&source.startsWith('ledger:exchange:')?source.slice('ledger:exchange:'.length):null;
    const by=sender||source==='ledger:exchange'?'file':source==='undo'?'undo':source==='ledger:rule'?'rule':
      ['ai','tool','agent'].includes(source)?'ai':source==='user'?'local':'other';
    const member=by==='local'&&book?.kind==='lbook'&&!book.solo?book.me||null:sender&&book?.members?.some(m=>m.id===sender)?sender:null;
    const key=JSON.stringify([scope,obj.kind,action,by]);
    if(!groups.has(key))groups.set(key,{id:shortId(10),at,scope,action,by,member,kind:obj.kind,count:0,target,fields:[]});
    const g=groups.get(key);
    g.count++;
    if(g.count>1)g.target=null;
    if(action==='edit')for(const [k,label] of Object.entries(fields)){
      if(before[k]!==after[k]&&!g.fields.includes(label))g.fields.push(label);
    }
  }
  return [...groups.values()];
}
export function watchHistory(){
  if(running)return;
  running=true;
  // 手機重新載入會結束舊頁面的計時器。讓同一輪帳務變動（含復原、重做）一起開始寫入，
  // 不等一般輸入的防抖計時，也不依賴 pagehide 才開啟 IndexedDB 交易。
  let queued=false;
  const persist=()=>{
    if(queued)return;
    queued=true;
    queueMicrotask(()=>{queued=false;store.flush();});
  };
  store.on(e=>{
    if(e.type==='destroy'){
      const ids=new Set(e.ids);write(prev=>prev.filter(x=>!ids.has(x.target)&&!ids.has(x.scope)));
    }else if(e.type==='change'){
      const entries=describeEvent(e);
      if(entries.length){
        persist();
        write(prev=>entries.concat(prev));
      }
    }
  });
}
