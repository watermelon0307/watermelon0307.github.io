// Pure album format and conflict rules. No network or device access.
// Rows in the caller's IndexedDB snapshot must never be mutated.
const SHA=/^[0-9a-f]{64}$/;
const dict=x=>x!==null&&typeof x==='object'&&!Array.isArray(x);
const safeId=id=>typeof id==='string'&&/^[A-Za-z0-9_-]{1,120}$/.test(id)&&
  !['__proto__','constructor','prototype'].includes(id);
const time=x=>Number.isSafeInteger(x)&&x>=0;
function requireValue(ok){
  if(!ok)throw Object.assign(Error('相簿清單不完整或格式不符。原有內容已保留。'),{code:'ALBUM_FORMAT'});
}
function rows(items){
  requireValue(Array.isArray(items)&&items.length<=10000);
  const list=new Map();
  for(const item of items){
    requireValue(dict(item)&&safeId(item.id)&&!list.has(item.id)&&!Object.hasOwn(item,'__proto__'));
    list.set(item.id,item);
  }
  return list;
}
function tombstones(obj={}){
  requireValue(dict(obj)&&Object.entries(obj).every(([k,v])=>safeId(k)&&time(v)));
  return Object.assign(Object.create(null),obj);
}
function checkMedia(p,remote){
  requireValue(time(p.mt||0)&&time(p.del||0)&&time(p.added||0)&&time(p.at||0));
  requireValue(!p.priv||p.priv===true);
  requireValue((p.osha==null&&!remote)||typeof p.osha==='string'&&SHA.test(p.osha));
  requireValue(!p.esha||typeof p.esha==='string'&&SHA.test(p.esha));
  requireValue((!p.ev||p.ev===2)&&(!p.ov||p.ov===2));
  if(remote)requireValue(!!p.edited===!!p.esha);
  for(const key of ['albums','tags','kind','comments','chars'])
    requireValue(p[key]==null||Array.isArray(p[key]));
  requireValue(!p.albums||p.albums.every(safeId));
  requireValue(!p.type||/^(?:image|video)\/[\w.+-]{1,65}$/i.test(p.type));
}
export function parseManifest(text){
  let m;
  try{m=JSON.parse(text);}catch{requireValue(false);}
  requireValue(dict(m)&&[1,2].includes(m.v)&&time(m.albumsAt||0));
  rows(m.albums);
  const deleted=tombstones(m.gone);
  for(const p of rows(m.photos).values()){
    checkMedia(p,true);
    if(m.v===2)requireValue(!deleted[p.id]);
    else delete deleted[p.id]; // A v1 restore could leave its old marker.
  }
  return {v:m.v,photos:m.photos,albums:m.albums,albumsAt:m.albumsAt||0,gone:deleted,goneA:tombstones(m.goneA)};
}
export function media(p,k){
  const h=p[k+'sha'];
  if(!h)return '';
  requireValue(typeof h==='string'&&SHA.test(h)&&['o','e'].includes(k));
  return (p[k+'v']===2?'v2/':'')+k+'/'+h;
}
export function references(manifest){
  const list=new Set();
  for(const p of manifest.photos){
    checkMedia(p,true);
    list.add(media(p,'o'));
    if(p.esha)list.add(media(p,'e'));
  }
  requireValue(list.size<=10000);
  return [...list].sort();
}
function order(a,b){return a.id<b.id?-1:a.id>b.id?1:0;}
function serializable(p){
  const {viewed,origin,...copy}=p;
  return copy;
}
function mark(p) {
  return p?JSON.stringify([p.mt||0,!!p.priv,p.del||0,p.edited||0,p.osha||'',p.esha||'']):'';
}
function same(a,b){
  if(!a||!b||mark(a)!==mark(b))return false;
  // Metadata may have passed through a previous version of the app.
  // Keep the byte proof and compare user-editable fields explicitly.
  const keys=['name','note','diary','place','albums','tags','comments','chars','fav','stars','kind','noMem','at','added'];
  return keys.every(k=>JSON.stringify(a[k]??null)===JSON.stringify(b[k]??null));
}
function privateVersion(p,at){return p.priv?p:{...p,priv:true,mt:Math.max(at,1+(p.mt||0))};}
function combineTombstones(a,b){
  const out=tombstones(a);
  for(const [key,val] of Object.entries(tombstones(b)))out[key]=Math.max(val,out[key]||0);
  return out;
}
export function copyOf(photo,id,at,suffix){
  requireValue(safeId(id));
  const name=(String(photo.name||'照片').slice(0,95)+'（'+suffix+'）').slice(0,120);
  const copy={...serializable(photo),id,mt:at,added:at,name};
  delete copy.del;
  return copy;
}
function catalog(local,remote,base,plan){
  const left=rows(local.albums),right=rows(remote.albums);
  const gone=combineTombstones(local.goneA,remote.goneA);
  const out=new Map(right);
  for(const [id,a] of left){
    const b=right.get(id);
    if(!b){out.set(id,a);continue;}
    const x=JSON.stringify(a),y=JSON.stringify(b),last=base?.albums?.[id];
    if(x===y||last===x)continue;
    if(last!==y)plan.catalogConflicts++;
    out.set(id,a);
  }
  for(const id of Object.keys(gone)){
    const a=out.get(id);
    if(!a)continue;
    if(base?.albums?.[id]===JSON.stringify(a))out.delete(id);
    else delete gone[id]; // preserve independent work on another device
  }
  plan.goneA=gone;
  plan.albums=[...out.values()];
  plan.albumsAt=Math.max(local.albumsAt||0,remote.albumsAt||0);
}
export function mergeAlbum(local,remote,{privateBackup,now,uid}){
  const left=rows(local.photos),right=rows(remote.photos),base=local.base;
  const output=new Map(),device=new Map(left),deferred=new Map();
  const tomb=tombstones(remote.gone),dropped=tombstones(local.gone);
  const plan={changes:[],uploads:[],conflicts:0,catalogConflicts:0,del:0,restoreConflicts:0};
  catalog(local,remote,base,plan);
  const change=(p,staged)=>{
    device.set(p.id,p);
    plan.changes.push({photo:p,staged});
  };
  function publish(p){
    const row={...p};
    output.set(p.id,row);
    plan.uploads.push(row);
    change(row,false);
    delete tomb[p.id];
  }
  function download(p){
    const item=serializable(p);
    output.set(p.id,item);
    const prev=left.get(p.id);
    const need=!prev||prev.osha!==p.osha||!!prev.edited!==!!p.edited||
      (prev.esha||'')!==(p.esha||'');
    if(prev?.origin&&prev.osha===p.osha)item.origin=prev.origin;
    change(item,need);
  }
  function duplicate(p){
    const id=uid();
    requireValue(!left.has(id)&&!right.has(id)&&!output.has(id)&&!tomb[id]&&!dropped[id]);
    download(copyOf(p,id,now,'雲端副本'));
    plan.conflicts++;
  }
  for(const id of new Set([...left.keys(),...right.keys()])){
    let a=left.get(id),b=right.get(id);
    const old=base?.rows?.[id];
    if(a)checkMedia(a,false);
    if(b)checkMedia(b,true);
    // The more restrictive label wins. With private backup off we may
    // conceal an existing backup, never upload a new private byte/note.
    if((a?.priv||b?.priv)&&!privateBackup){
      const hiddenLocal=a&&privateVersion(a,now);
      const hiddenRemote=b&&privateVersion(b,now);
      if(b)output.set(id,hiddenRemote);
      if(a!==hiddenLocal)change(hiddenLocal,false);
      // A privacy-only scan cannot acknowledge skipped edits. Advance
      // only label changes made here on a previously unchanged side.
      // When permission returns, merge from the last shared contents.
      const pending=(previous,record,hidden)=>{
        const stamp=previous||'';
        return stamp===mark(record)?mark(hidden):stamp;
      };
      deferred.set(id,[
        pending(old?.[0],a,hiddenLocal),pending(old?.[1],b,hiddenRemote)
      ]);
      continue;
    }
    if(a&&b){
      const localChange=mark(a)!==old?.[0],remoteChange=mark(b)!==old?.[1];
      if(a.priv||b.priv){a=privateVersion(a,now);b=privateVersion(b,now);}
      if(same(a,b)){
        output.set(id,a);
        if(a!==left.get(id))change(a,false);
      }else if(!localChange&&remoteChange)download(b);
      else if(!remoteChange&&localChange)publish(a);
      else if(!localChange&&!remoteChange)output.set(id,b);
      else {publish(a);duplicate(b);}
      continue;
    }
    if(a){
      if(!tomb[id]){publish(a);continue;}
      // Never permanently remove bytes on another device. Keep the
      // local trash restorable for the normal retention period.
      if(a.del)continue;
      if(old&&old[1]&&old[0]===mark(a)){
        change({...a,del:now,mt:Math.max(now,(a.mt||0)+1)},false);
        plan.del++;
      }else{
        if(!old||old[1]){plan.conflicts++;plan.restoreConflicts++;}
        publish(a);
      }
    }else if(!dropped[id])download(b);
    else{
      if(!old||old[1]!==mark(b))duplicate(b);
      tomb[id]=dropped[id];
    }
  }
  plan.gone=dropped;
  plan.finish=()=>{
    const photos=[...output.values()].sort(order).map(serializable);
    const manifest={v:2,photos,albums:plan.albums,albumsAt:plan.albumsAt,gone:tomb,goneA:plan.goneA};
    const saved=Object.fromEntries([...new Set([...device.keys(),...output.keys()])]
      .map(id=>[id,deferred.get(id)??[mark(device.get(id)),mark(output.get(id))]]));
    plan.base={rows:saved,albums:Object.fromEntries(plan.albums.map(a=>[a.id,JSON.stringify(a)]))};
    return manifest;
  };
  return plan;
}
