// Only transient keys and known application manifests. No network.
import {test} from 'node:test';
import {mkdtemp,writeFile,rm} from 'node:fs/promises';
import {join} from 'node:path';
import {tmpdir} from 'node:os';
import {fileURLToPath} from 'node:url';
import {execFileSync} from 'node:child_process';
import assert from 'node:assert/strict';
import demo from '../../os/developer/example.mjs';
import S from '../../yw-release.js';
import K from '../../yw-sdk.js';
import {release as edge} from '../../supabase/functions/_shared/app-release.mjs';

const H=S.handoff,E=edge.handoff,issuer=await S.issuer('local-publisher');
const a=await S.newKey(),b=await S.newKey(),c=await S.newKey();
const app=demo.sdk.id,version='1.0.0';
const sign=(pair,v=version,id=app,who=issuer)=>S.sign({...demo,sdk:{...demo.sdk,id,version:v}},who,'original',pair);
const first=await sign(a),second=await sign(b,'1.0.1'),last=await sign(c,'1.5.1');
async function form(old,pair,seq=1,v=version,changes={}){
  return {format:H.protocol,issuer,app,version:v,seq,previous:await S.publicKey(old),replacement:await S.publicKey(pair),
    expires:1800000000,nonce:K.random(),...changes};
}
async function proof(old,pair,...args){
  const proposal=await H.endorse(await form(old,pair,...args),'request',pair);
  const approval=await E.endorse(proposal,'approval',old);
  return H.endorse(approval,'activation',pair);
}
const p=await proof(a,b),q=await proof(b,c,2,'1.3.4');
const check=(later,trail,prior=first)=>E.authorize(later.pkg,later.seal,trail,prior);

test('Original seals are unchanged. A different signer needs the complete, co-signed application history',async()=>{
  assert(!a.privateKey.extractable&&!b.privateKey.extractable&&!c.privateKey.extractable);
  await assert.rejects(crypto.subtle.exportKey('jwk',a.privateKey));
  const draft=await form(a,b);
  const offered=await H.endorse(draft,'request',b);
  const accepted=await H.endorse(offered,'approval',a);
  await assert.rejects(H.endorse(draft,'request',a),/publisher_changed/);
  await assert.rejects(H.endorse(offered,'approval',b),/publisher_changed/);
  await assert.rejects(H.endorse(accepted,'activation',a),/publisher_changed/);
  await assert.rejects(check(second,[offered]),/bad_handoff/);
  await assert.rejects(check(second,[accepted]),/bad_handoff/);
  await assert.rejects(check(second,[]),/source_conflict/);
  assert.throws(()=>S.upgrade(first.seal,second.seal),/source_conflict/);
  assert.deepEqual(await E.validate(p),p);
  assert.deepEqual((await check(second,[p])).history,[p]);
  for(const prev of [first,second,null]){
    const result=await check(last,[p,q],prev);
    assert.deepEqual(result.history,[p,q]);
    assert.equal(result.seal.key,last.seal.key);
    assert.equal(result.seal.issuer,issuer);
  }
  assert.deepEqual((await check(await sign(a,'2.0.0'),[])).history,[]);
});

test('Only signed confirmations for the same app, publisher, signers and version interval are accepted',async()=>{
  for(const changed of [{version:'1.0.3'},{seq:3},{nonce:K.random()},{expires:p.expires+10},{issuer:await S.issuer('different')},
      {app:'me.example.another'},{previous:last.seal.key},{replacement:last.seal.key},{request:q.request},{approval:q.approval},
      {activation:q.activation},{format:'2'},{note:'ignore'},{expires:String(p.expires)},{expires:-1},{seq:0},{seq:1.2},
      {seq:H.limit+1},{activation:p.request},{request:p.approval},{approval:p.activation}]){
    await assert.rejects(E.validate({...p,...changed}),/bad_handoff|bad_signature/);
  }
  await assert.rejects(check(second,[p],await sign(a,'1.0.1')),/obsolete/);
  await assert.rejects(check(await sign(b,'1.0.0'),[p]),/bad_handoff/);
  await assert.rejects(check(await sign(b,'2.0.0'),[p],await sign(a,'1.1.0')),/source_conflict/);
  await assert.rejects(check(await sign(b,'1.1.0','me.example.another'),[p]),/bad_handoff/);
  await assert.rejects(check(await sign(b,'1.1.0',app,await S.issuer('different')),[p]),/bad_handoff/);
  await assert.rejects(check(second,[p],await sign(a,version,'me.example.another')),/source_conflict/);
  await assert.rejects(check(last,[p,q],await sign(b,version)),/source_conflict/);
  await assert.rejects(check(second,[p],{...first,pkg:{...first.pkg,author:'X'}}),/release_changed/);
});
test('Gaps, cycles, reused request ids, duplicate stages and key substitution fail closed',async()=>{
  const again=await proof(b,a,2,version);
  await assert.rejects(check(await sign(a,'1.1.0'),[p,again]),/bad_handoff/);
  for(const chain of [[p,q,q],[p,p],[q],[q,p],[p],[p,await proof(b,c,2,'0.0.1')],
      [p,await proof(a,c,2)],[p,await proof(b,c,2,version,{nonce:p.nonce})],
      Array(H.limit+1).fill(p),null,{'0':p},Array(2)]){
    await assert.rejects(check(last,chain),/bad_handoff/);
  }
  // A transfer without a new version in between is a valid history.
  await check(last,[p,await proof(b,c,2,version)]);
});

test('A pinned chain survives key reuse, later updates, and the offline CLI',async()=>{
  const previous={...second,history:[p]};
  const current={...last,history:[p,q]};
  const missing=await sign(b,'1.2.0');
  await assert.rejects(check(missing,[],previous),/source_conflict/);
  const other=await proof(a,b);
  // Another fully signed request between the same two keys must not
  // replace a known public history, even if the final signer is the same.
  await assert.rejects(check(missing,[other],previous),/source_conflict/);
  await assert.rejects(check(last,[other,q],previous),/source_conflict/);
  await assert.rejects(check(last,[p,q],{...previous,history:null}),/bad_handoff/);
  const folder=await mkdtemp(join(tmpdir(),'warmth-verify-'));
  const cli=fileURLToPath(new URL('../warmth-sdk/validate.mjs',import.meta.url));
  try{
    for(const [name,value] of Object.entries({first,previous,current,missing,bad:{...current,history:[q]}})){
      await writeFile(join(folder,name),JSON.stringify(value),{flag:'wx'});
    }
    const verify=(name,after)=>JSON.parse(execFileSync(process.execPath,
      [cli,'verify',name,...after?['--after',after]:[]],{cwd:folder,stdio:'pipe',encoding:'utf8'}));
    for(const prior of [undefined,'first','previous']){
      const report=verify('current',prior);
      assert.equal(report.publisher.transfers,2);assert.equal(report.publisher.marketStatus,'not_checked');
      assert.equal(report.publisher.keySHA256,await S.fingerprint(last.seal.key));
      assert.equal(report.sha256,last.seal.pin);
    }
    assert.throws(()=>verify('bad','previous'),/bad_handoff/);
    assert.throws(()=>verify('missing','previous'),/source_conflict/);
    assert.throws(()=>verify('previous','current'),/obsolete/);
  }finally{await rm(folder,{recursive:true,force:true});}
});
