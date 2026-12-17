// In-memory save service for loopback tests. A fresh object owns all uploaded
// bytes and versions for one scenario. No request may leave the fixture origin.
export const cloud=()=>({meta:null,blobs:new Map(),commits:0,deletes:0,uploads:0,checked:0,guarded:true});

export async function mockCloud(c,base,db,options={}){
  let hold;
  async function respond(route,action,body,code=200){
    const snapshot=Buffer.isBuffer(body)?body:Buffer.from(JSON.stringify(body));
    if(hold?.action===action){
      const h=hold;hold=null;h.entered.resolve();
      await h.release.promise;
    }
    return route.fulfill({body:snapshot,status:code,contentType:Buffer.isBuffer(body)?'application/octet-stream':'application/json'});
  }
  const pause=action=>{
    const h=hold={action,entered:Promise.withResolvers(),release:Promise.withResolvers()};
    return {entered:async()=>{
      let timer;
      try{
        await Promise.race([h.entered.promise,new Promise((_,reject)=>{
          timer=setTimeout(()=>reject(Error('No pending '+action)),4000);
        })]);
      } finally {clearTimeout(timer);}
    },resume:()=>h.release.resolve()};
  };
  await c.route('**/*',async r=>{
    const req=r.request(),u=new URL(req.url()),path=u.pathname;
    if(u.origin!==base)return r.abort();
    const remote=path.startsWith('/rest/v1/rpc/') || path.startsWith('/storage/v1/object/');
    if(remote&&options.offline)return r.abort('internetdisconnected');
    if(options.app&&!remote)return r.continue();
    if(path==='/yw-cloud-save.js')return r.continue();
    if(path==='/sync-test')return r.fulfill({contentType:'text/html',body:'<!doctype html><meta charset=utf-8><body></body>'});
    if(path==='/api/home/summary')return respond(r,'summary',{chars:1,convs:1,last:1,fresh:false});
    const method=req.method(),name=path.split('/').at(-1);
    const send=(obj,code)=>respond(r,name,obj,code);
    const scopes=()=>db.meta?[{...db.meta,manifest:undefined}]:[];
    if(path.startsWith('/rest/v1/rpc/')){
      const params=req.postDataJSON();
      if(name==='warmth_save_list'){
        db.lists=(db.lists||0)+1;
        if(db.limited){
          db.limited=false;
          return r.fulfill({status:429,headers:{'Retry-After':'6'},body:'{}'});
        }
        return send(db.badList||scopes());
      }
      if(name==='warmth_save_get')return send(db.meta);
      if(name==='warmth_save_history_list')return send(scopes());
      if(name.endsWith('_version')){
        db.checked++;
        if(db.failGuard)return send({message:'Version service offline'},503);
        if(!db.meta || params.p_expect!==db.meta.rev || params.p_updated_at!==db.meta.updated_at)
          return send({message:'SAVE_CONFLICT: changed revision'},409);
      }
      if(name==='warmth_save_commit'||name==='warmth_save_commit_version'){
        db.commits++;
        if(db.conflicts>0||params.p_expect!==(db.meta?.rev??0)){
          db.conflicts--;
          return send({message:'SAVE_CONFLICT: concurrent change'},409);
        }
        const m=params.p_manifest;
        const size=m.files.reduce((n,f)=>n+f.n,m.ls?.n||0);
        db.meta={revision_guard:db.guarded?1:undefined,scope:params.p_scope,rev:params.p_expect+1,device_name:params.p_device_name,
          updated_at:new Date().toISOString(),manifest:m,summary:params.p_summary,size};
        if(db.loseReceipt){db.loseReceipt=false;return r.abort('failed');}
        return send(scopes()[0]);
      }
      if(name==='warmth_save_delete'||name==='warmth_save_delete_version'){
        db.deletes++;
        db.meta=null;
        return send({deleted:1});
      }
      return send([],200);
    }
    if(path.startsWith('/storage/v1/object/list/'))return send([...db.blobs.keys()].map(name=>({name,id:1})));
    if(path.startsWith('/storage/v1/object/')){
      if(method==='GET')return db.blobs.has(name)?respond(r,'download',db.blobs.get(name)):send({},404);
      if(method==='POST'){
        db.blobs.set(name,req.postDataBuffer()||Buffer.alloc(0));
        db.uploads++;
      }
      return send({ok:true});
    }
    return r.fulfill({status:404});
  });
  return pause;
}
