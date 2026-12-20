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
  const value=Object.freeze({fields,verify,sign,upgrade,publicKey,newKey,fingerprint,issuer,format});
  if(typeof module==='object'&&module.exports)module.exports=value;
  else Object.defineProperty(root,'YWRelease',{value});
})(globalThis,typeof module==='object'&&module.exports?require('./yw-sdk.js'):globalThis.YWDevKit);
