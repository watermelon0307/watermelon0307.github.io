/* One public signature format for SDK 1. No key import, remote calls,
   user identity, storage access or application execution in this file. */
(function(root,K){
  'use strict';
  const format='warmth.release/1',alg={name:'ECDSA',namedCurve:'P-256'};
  const suite={name:'ECDSA',hash:'SHA-256'};
  const utf8=value=>new TextEncoder().encode(value);
  const hex=/^[0-9a-f]{64}$/,point=/^04[0-9a-f]{128}$/,sig=/^[0-9a-f]{128}$/;
  const text=(x,rx)=>typeof x==='string'&&rx.test(x);
  const asHex=value=>Array.from(new Uint8Array(value),b=>b.toString(16).padStart(2,'0')).join('');
  const bytes=value=>Uint8Array.from(value.match(/../g),v=>Number.parseInt(v,16));
  const need=(ok,reason='bad_release')=>K.check(ok,reason,400);
  function fields(s){
    need(K.record(s,['format','issuer','rights','pin','key','signature'])&&s.format===format&&
      text(s.issuer,hex)&&text(s.key,point)&&text(s.pin,hex)&&text(s.signature,sig)&&
      ['original','licensed'].includes(s.rights));
    return {format,issuer:s.issuer,rights:s.rights,pin:s.pin,key:s.key,signature:s.signature};
  }
  // Sign the displayed license and the account-specific publishing
  // pseudonym as well as the canonical source and capability manifest.
  const encoded=s=>utf8(JSON.stringify([format,s.issuer,s.key,s.pin,s.rights]));
  const stamp=async data=>asHex(await root.crypto.subtle.digest('SHA-256',data));
  const issuer=uid=>stamp(utf8(format+':'+String(uid).toLowerCase()));
  async function fingerprint(raw){
    need(text(raw,point));
    return stamp(bytes(raw));
  }
  async function publicKey(pair){
    return asHex(await root.crypto.subtle.exportKey('raw',pair.publicKey));
  }
  const newKey=()=>root.crypto.subtle.generateKey(alg,false,['sign','verify']);
  async function verify(pkg,raw,issuer){
    const p=K.normalize(pkg),seal=fields(raw);
    need(p.author.length>0,'release_credit');
    if(issuer!==undefined)need(seal.issuer===issuer,'publisher_changed');
    need(await K.digest(p)===seal.pin,'release_changed');
    let ok=false;
    try{
      const key=await root.crypto.subtle.importKey('raw',bytes(seal.key),alg,false,['verify']);
      ok=await root.crypto.subtle.verify(suite,key,bytes(seal.signature),encoded(seal));
    }catch{}
    need(ok,'bad_signature');
    return {pkg:p,seal};
  }
  async function sign(pkg,issuer,rights,pair){
    const p=K.normalize(pkg);
    need(text(issuer,hex)&&['original','licensed'].includes(rights)&&p.author,'release_credit');
    const seal={format,issuer,rights,pin:await K.digest(p),key:await publicKey(pair)};
    seal.signature=asHex(await root.crypto.subtle.sign(suite,pair.privateKey,encoded(seal)));
    return verify(p,seal,issuer);
  }
  function upgrade(old,fresh) {
    if(!old&&!fresh)return;
    need(old&&fresh,'source_conflict');
    const before=fields(old),after=fields(fresh);
    need(before.issuer===after.issuer&&before.key===after.key,'source_conflict');
  }
  // Ownership changes are scoped to one app. Never export the old key,
  // relax v1 verification, or let a request alone authorise an install.
  const protocol='warmth.handoff/1';
  const stages=['request','approval','activation'];
  const header=['format','issuer','app','seq','version','previous','replacement','nonce','expires'];
  const limit=32;
  const transfer=ok=>need(ok,'bad_handoff');
  function handoffRecord(value,depth){
    transfer(Number.isInteger(depth)&&depth>=0&&depth<=3);
    const keys=header.concat(stages.slice(0,depth));
    transfer(K.record(value,keys));
    const body=Object.fromEntries(keys.map(k=>[k,value[k]]));
    transfer(body.format===protocol&&text(body.issuer,hex)&&Number.isSafeInteger(body.seq)&&
      body.seq>=1&&body.seq<=limit&&text(body.previous,point)&&text(body.replacement,point)&&
      body.previous!==body.replacement&&text(body.nonce,/^[a-f0-9]{32}$/)&&
      Number.isSafeInteger(body.expires)&&body.expires>0&&body.expires<10000000000&&
      stages.slice(0,depth).every(name=>text(body[name],sig)));
    K.manifest({api:1,id:body.app,version:body.version,permissions:[]});
    return body;
  }
  // Domain separation and a fixed tuple, including preceding signatures.
  // Wire data never carries executable source, private keys or a URL.
  function statement(body,i){
    return utf8(JSON.stringify([protocol,stages[i],...header.slice(1).map(k=>body[k]),
      ...stages.slice(0,i).map(k=>body[k])]));
  }
  const signingPoint=(body,i)=>i===1?body.previous:body.replacement;
  async function validateHandoff(raw,depth=3){
    const body=handoffRecord(raw,depth);
    for(let i=0;i<depth;i++){
      let ok=false;
      try{
        const key=await root.crypto.subtle.importKey('raw',bytes(signingPoint(body,i)),alg,false,['verify']);
        ok=await root.crypto.subtle.verify(suite,key,bytes(body[stages[i]]),statement(body,i));
      }catch{}
      need(ok,'bad_signature');
    }
    return body;
  }
  async function endorse(raw,stage,pair){
    const i=stages.indexOf(stage);
    transfer(i>=0);
    const body=await validateHandoff(raw,i);
    need(await publicKey(pair)===signingPoint(body,i),'publisher_changed');
    body[stage]=asHex(await root.crypto.subtle.sign(suite,pair.privateKey,statement(body,i)));
    return validateHandoff(body,i+1);
  }
  // Reject gaps, reused keys, cycles, reordering and edits. The expiry
  // bounds online activation. A completed certificate remains verifiable
  // after the device exchange window ends. It is NOT market approval.
  async function lineage(issuer,app,signer,history){
    transfer(text(issuer,hex)&&text(signer,point)&&Array.isArray(history)&&history.length<=limit);
    const list=Array.from(history,x=>handoffRecord(x,3)),seen=new Set(),ids=new Set();
    let prior;
    for(const [n,x] of list.entries()){
      transfer(x.issuer===issuer&&x.app===app&&x.seq===n+1&&!ids.has(x.nonce));
      if(prior)transfer(x.previous===prior.replacement&&K.compare(x.version,prior.version)>=0);
      seen.add(x.previous);
      transfer(!seen.has(x.replacement));
      ids.add(x.nonce);prior=x;
    }
    if(prior)transfer(prior.replacement===signer);
    for(const item of list)await validateHandoff(item);
    return list;
  }
  async function authorize(pkg,seal,history=[],prior=null){
    const next=await verify(pkg,seal);
    const {issuer,key}=next.seal,{id,version}=next.pkg.sdk;
    const list=await lineage(issuer,id,key,history);
    // The old signer can only delegate versions above its existing head.
    if(list.length)transfer(K.compare(version,list.at(-1).version)>0);
    if(prior){
      const before=await verify(prior.pkg,prior.seal);
      need(before.seal.issuer===issuer&&before.pkg.sdk.id===id,'source_conflict');
      need(K.compare(version,before.pkg.sdk.version)>0,'obsolete');
      // A prior signed export may contain a verified prefix. Preserve
      // that lineage even if the new version uses the same public key.
      if(prior.history!==undefined){
        const pinned=await lineage(issuer,id,before.seal.key,prior.history);
        if(pinned.length){
          const checkpoint=pinned.at(-1);
          transfer(K.compare(before.pkg.sdk.version,checkpoint.version)>0);
          need(pinned.length<=list.length&&JSON.stringify(pinned)===JSON.stringify(list.slice(0,pinned.length)),
            'source_conflict');
        }
      }
      const arrival=list.find(x=>x.replacement===before.seal.key);
      if(arrival)need(K.compare(before.pkg.sdk.version,arrival.version)>0,'source_conflict');
      if(before.seal.key!==key){
        const step=list.find(x=>x.previous===before.seal.key);
        need(step&&K.compare(before.pkg.sdk.version,step.version)<=0,'source_conflict');
      }
    }
    return {...next,history:list};
  }
  const handoff=Object.freeze({protocol,limit,validate:validateHandoff,endorse,lineage,authorize});
  const value=Object.freeze({handoff,fields,verify,sign,upgrade,publicKey,newKey,fingerprint,issuer,format});
  if(typeof module==='object'&&module.exports)module.exports=value;
  else Object.defineProperty(root,'YWRelease',{value});
})(globalThis,typeof module==='object'&&module.exports?require('./yw-sdk.js'):globalThis.YWDevKit);
