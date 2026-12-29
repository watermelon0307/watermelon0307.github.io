// 模擬不接受 Blob 的網頁儲存環境，核對私密附件、交易完整性與跨卡圖片載入。
import assert from 'node:assert/strict';
import {withBrowser} from './browser.mjs';

await withBrowser(async({open})=>{
  const p=await open({path:'/chizu/money.html#/ledger',size:'small'});
  p.setDefaultTimeout(30000);
  await p.waitForSelector('.le-wallet');
  const result=await p.evaluate(async()=>{
    const [{db},{blobs,useBlobUrl},{mayUseFile},{render,html},{newId}]=
      await Promise.all(['db','blobs','file-access','lib','id'].map(k=>import('/chizu/core/'+k+'.mjs')));
    const file=t=>new Blob([t],{type:'image/jpeg'});
    const err=async fn=>{try{await fn();return '沒有錯誤';}catch(e){return e.name;}};
    const orig=IDBObjectStore.prototype.put;
    const calls=[];
    const bad=newId('blob'),one=newId('blob'),two=newId('blob'),third=newId('blob');
    const result={};
    try{
      IDBObjectStore.prototype.put=function(row,...rest){
        if(this.name==='blobs'){
          calls.push(row.blob instanceof Blob?'blob':'buffer');
          if(row.id===bad)throw new DOMException('滿了','QuotaExceededError');
          if(row.blob instanceof Blob)throw new DOMException('無法儲存 Blob','DataCloneError');
        }
        return orig.call(this,row,...rest);
      };
      result.quota=await err(()=>blobs.put(file('過大'),{id:bad}));
      await blobs.put(file('封面'),{id:one,private:true,name:'卡片.jpg'});
      await blobs.put(file('收據'),{id:two,private:true,name:'收據.jpg'});
      result.calls=calls.slice();
    }finally{IDBObjectStore.prototype.put=orig;}
    const rows=await db.getMany('blobs',[one,two,bad]);
    result.rows=await Promise.all(rows.map(async r=>r?[r.private,mayUseFile(r),r.blob.type,await r.blob.text()]:null));
    result.clash=await err(()=>blobs.addPrivate([{id:third,blob:file('未存')},{id:two,blob:file('衝突')}],'附件'));
    result.rolledBack=!(await blobs.get(third))&&(await (await blobs.get(two)).blob.text())==='收據';
    result.incomplete=await err(()=>db.write('blobs',[
      {id:third,blob:file('未存')},{id:bad,blob:file('未存'),wrong:()=>true}
    ]));
    result.partial=(await blobs.keys()).includes(third);
    result.all=(await blobs.all()).filter(x=>[one,two].includes(x.id)).every(x=>x.blob instanceof Blob);
    const div=document.createElement('div');
    const Probe=({id})=>html`<span>${useBlobUrl(id)||'空白'}</span>`;
    const show=id=>{render(html`<${Probe} id=${id}/>`,div);return div.textContent;};
    const a=await blobs.url(one);
    result.start=show(one)===a;
    result.other=show(third);
    result.next=show(two);
    const b=await blobs.url(two);
    if(div.textContent!==b)await new Promise((ok,no)=>{
      const watcher=new MutationObserver(()=>{
        if(div.textContent===b){watcher.disconnect();clearTimeout(timer);ok();}
      });
      const timer=setTimeout(()=>{watcher.disconnect();no(Error('卡面沒有更新'));},5000);
      watcher.observe(div,{characterData:true,childList:true,subtree:true});
    });
    result.correct=div.textContent===b&&b!==a;
    render(null,div);
    await blobs.remove(one);
    result.gone=(await blobs.url(one))===null;
    const C=await import('/chizu/core/checkpoint.mjs');
    // WebKit 換頁時可能已不能再打開臨時 Blob 的串流。新快照直接壓縮及解壓縮位元組。
    const stream=Blob.prototype.stream;
    let it,saved;
    try{
      Blob.prototype.stream=()=>{throw new DOMException('臨時 Blob 無法開啟','NotReadableError');};
      it=await C.checkpoint('儲存測試',{keep:true});
      saved=await db.kvGet('cp:'+it.id);
      result.checkpoint=saved instanceof ArrayBuffer&&it.size===saved.byteLength&&Array.isArray(await C.readCheckpoint(it.id));
    }finally{Blob.prototype.stream=stream;}
    const original=db.kvGet;
    db.kvGet=k=>k==='cp:'+it.id?new Blob([saved]):original(k);
    try{result.legacy=Array.isArray(await C.readCheckpoint(it.id));}finally{db.kvGet=original;}
    return result;
  });
  assert.deepEqual(result,{
    quota:'QuotaExceededError',calls:['blob','blob','buffer','buffer'],
    rows:[[true,false,'image/jpeg','封面'],[true,false,'image/jpeg','收據'],null],
    clash:'ConstraintError',rolledBack:true,incomplete:'DataCloneError',partial:false,all:true,
    start:true,other:'空白',next:'空白',correct:true,gone:true,checkpoint:true,legacy:true
  });
  assert.deepEqual(p.errors,[]);
});
