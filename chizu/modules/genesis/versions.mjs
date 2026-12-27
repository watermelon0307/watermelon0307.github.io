// 版本只記設計。不複製正式資料，也不把當年的工具權限套回來。
import { store } from '../../core/store.mjs';
import { nowISO } from '../../core/time.mjs';
import { shortId } from '../../core/id.mjs';

const appKeys=['title','icon','color','note','tables','cards'];
const tableKeys=['title','icon','color','fields','views'];
const fields=(o,keys)=>Object.fromEntries(keys.map(k=>[k,o[k]??null]));
function snapshot(app,get){
  if(app?.kind!=='capp'||app.deletedAt||!app.tables?.length)return;
  const tables=[];
  for(const id of app.tables){
    const c=get(id);
    if(c?.kind!=='collection'||c.deletedAt||c.appId!==app.id)return;
    tables.push({id,...fields(c,tableKeys)});
  }
  return {app:fields(app,appKeys),tables};
}
function save(app,design,label,manual=false){
  if(!design)throw Error('目前的設計無法建立版本。');
  const history=app.designHistory||[];
  const size=JSON.stringify(design);
  if(!manual&&history.length&&JSON.stringify(history[0].design)===size)return;
  if(size.length>600000)throw Error('設計過大，請先匯出設計檔。');
  const record={id:shortId(12),label:String(label||'保存設計').slice(0,64),at:nowISO(),manual,design:structuredClone(design)};
  const items=[record,...history];
  let total=0;
  const newest=items.slice(0,15).filter(v=>(total+=JSON.stringify(v).length)<=1800000);
  store.update(app.id,{designHistory:newest},{undo:false,label:'保存設計版本',source:'genesis.version'});
  return record;
}
export function checkpoint(id,label){
  const app=store.peek(id);
  return save(app,snapshot(app,store.peek),label||'手動保存',true);
}
export function watchChanges(e){
  if(e.type!=='change'||['genesis.version','undo','sync'].includes(e.source))return;
  const prev=new Map(),ids=new Set();
  for(const {id,before,after} of e.changes){
    const kind=before?.kind||after?.kind;
    if(kind!=='capp'&&kind!=='collection')continue;
    prev.set(id,before);
    if(!before)continue;
    const parent=kind==='capp'?id:before.appId;
    if(!parent)continue;
    const keys=kind==='capp'?appKeys:tableKeys;
    if(!after||keys.some(k=>JSON.stringify(before[k])!==JSON.stringify(after[k])))ids.add(parent);
  }
  for(const id of ids){
    const app=store.peek(id);
    if(app?.kind!=='capp'||app.deletedAt)continue;
    const old=id=>prev.has(id)?prev.get(id):store.peek(id);
    const design=snapshot(old(id),old);
    if(design&&JSON.stringify(design).length<=600000)save(app,design,'變更前 · '+(e.label||'調整設計'));
  }
}
export function restorePlan(id,version){
  const app=store.peek(id);
  const v=app?.designHistory?.find(x=>x.id===version);
  if(!v||app.deletedAt||app.kind!=='capp')throw Error('版本已變更，請重新打開。');
  const d=v.design;
  const patch=fields(d.app,appKeys),more=[],tables=[];
  if(!Array.isArray(d.tables)||!d.tables.length||d.tables.some(t=>!app.tables.includes(t.id)))
    throw Error('部分原始資料表已移除，請先從回收站恢復。');
  const keep=app.tables.filter(k=>!d.tables.some(t=>t.id===k));
  const allowed=new Set(d.tables.map(t=>t.id));
  if(!Array.isArray(patch.cards)||patch.cards.some(c=>!allowed.has(c.of)))throw Error('版本的卡片已失去資料來源。');
  for(const old of d.tables){
    const c=store.peek(old.id);
    if(c?.kind!=='collection'||c.appId!==id||c.deletedAt||c.locked)throw Error('原始資料表已鎖定或不可用。');
    if(!Array.isArray(old.fields)||!old.fields.some(f=>f.id==='title'))throw Error('缺少標題欄位。');
    for(const f of old.fields){
      const current=c.fields.find(x=>x.id===f.id);
      if(current&&current.type!==f.type)throw Error('「'+f.name+'」的欄位類型已改變。為保留內容，請先核對類型。');
      const ref=f.relation?.collectionId;
      if(ref&&!allowed.has(ref)&&ref!==current?.relation?.collectionId)throw Error('請先核對這個版本的外部關聯。');
    }
    const extra=c.fields.filter(f=>!old.fields.some(k=>k.id===f.id));
    if(extra.some(f=>old.fields.some(k=>k.name===f.name)))throw Error('新增欄位與舊版同名，請先更名。');
    const data=fields(old,tableKeys);
    const addons=[];
    data.fields=data.fields.map(f=>{
      const newer=c.fields.find(x=>x.id===f.id);
      if(!Array.isArray(f.options)||!newer?.options?.length)return f;
      const added=newer.options.filter(o=>!f.options.some(k=>k.id===o.id));
      if(added.length)addons.push(...added.map(o=>o.name));
      return {...f,options:[...f.options,...added]};
    });
    data.fields.push(...extra);
    if(extra.length||addons.length)more.push(...extra.map(f=>f.name),...addons);
    tables.push({id:c.id,data});
  }
  patch.tables=[...d.tables.map(t=>t.id),...keep];
  return {tables,patch,extra:more,keep};
}
export function restore(id,version,expected){
  const plan=restorePlan(id,version);
  if(expected&&JSON.stringify(plan)!==JSON.stringify(expected))throw Error('預覽後設計有改變，請重新確認。');
  store.tx('回復應用設計',()=>{
    for(const t of plan.tables)store.update(t.id,t.data);
    store.update(id,plan.patch);
  });
}
