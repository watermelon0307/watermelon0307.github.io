// yw-idn scopes this database to the active profile. Do not put key
// material into a draft, the synced app, localStorage, or a JSON backup.
const database='warmth.local.sdk.keys.v1',store='publishers';
const S=window.YWRelease,K=window.YWDevKit;
const check=current=>K.check(current()&&window.top.ywLock?.writable?.()!==false,'profile_changed');
async function read(issuer,current,candidate) {
  check(current);
  const db=await new Promise((resolve,reject)=>{
    const req=indexedDB.open(database,1);
    let blocked=false;
    req.onupgradeneeded=()=>req.result.createObjectStore(store);
    req.onerror=req.onblocked=()=>{blocked=true;reject(new Error('key_storage'));};
    req.onsuccess=()=>blocked?req.result.close():resolve(req.result);
  });
  try{
    check(current);
    return await new Promise((resolve,reject)=>{
      const tx=db.transaction(store,candidate?'readwrite':'readonly');
      const keys=tx.objectStore(store),query=keys.get(issuer);
      let value;
      tx.onabort=()=>reject(new Error('key_storage'));
      tx.oncomplete=()=>resolve(value);
      query.onsuccess=()=>{
        try{
          check(current);
          value=query.result;
          // Re-read inside the write transaction. Two tabs may have both
          // generated a key, but only the first may establish the signer.
          if(candidate&&value===undefined)keys.add(value=candidate,issuer);
        }catch{tx.abort();}
      };
    });
  }finally{db.close();}
}
export async function signingKey(issuer,current) {
  K.check(/^[a-f0-9]{64}$/.test(issuer),'publisher_changed');
  try{
    let pair=await read(issuer,current);
    if(pair===undefined) {
      check(current);
      pair=await read(issuer,current,await S.newKey());
      // Confirm a durable round trip before using a new key.
      const persisted=await read(issuer,current);
      K.check(await S.publicKey(persisted)===await S.publicKey(pair),'key_storage');
      pair=persisted;
    }
    check(current);
    K.check(pair.privateKey.type==='private'&&pair.privateKey.extractable===false&&
      pair.privateKey.algorithm.name==='ECDSA'&&pair.privateKey.algorithm.namedCurve==='P-256'&&
      pair.privateKey.usages.includes('sign'),'key_storage');
    return pair;
  }catch(e){
    check(current);throw new Error('key_storage',{cause:e});
  }
}
