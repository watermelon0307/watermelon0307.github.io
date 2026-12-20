// No network, private data or hosted signing service.
import {test} from 'node:test';
import assert from 'node:assert/strict';
import {mkdtemp,writeFile,rm} from 'node:fs/promises';
import {execFileSync} from 'node:child_process';
import {tmpdir} from 'node:os';
import {join} from 'node:path';
import {fileURLToPath} from 'node:url';
import demo from '../../os/developer/example.mjs';
import S from '../../yw-release.js';
import K from '../../yw-sdk.js';
import {release as edge} from '../../supabase/functions/_shared/app-release.mjs';

const uid='17cd76c1-f225-445c-8b1c-ac2256a16eab';
const issuer=await S.issuer(uid),other=await S.issuer('other');
const pair=await S.newKey(),fresh=await S.newKey();
const current=await S.sign(demo,issuer,'original',pair);
const next={...demo,sdk:{...demo.sdk,version:'2.1.0'}};
test('the browser, Edge and CLI verify the same version, actor, rights and capabilities',async()=>{
  assert.equal(issuer,await edge.issuer(uid.toUpperCase()));
  assert.equal(false,pair.privateKey.extractable);
  assert.deepEqual(await edge.verify(demo,current.seal,issuer),current);
  const follow=await edge.sign(next,issuer,'licensed',pair);
  assert.deepEqual(await S.verify(next,follow.seal),follow);
  S.upgrade(current.seal,follow.seal);
  assert.equal(current.seal.key,follow.seal.key);
  assert.notEqual(current.seal.pin,follow.seal.pin);
  assert.equal(await K.digest(demo),current.seal.pin);
  await assert.rejects(S.verify(demo,current.seal,other),/publisher_changed/);
  await assert.rejects(S.sign({...demo,author:''},issuer,'original',pair),/release_credit/);
  for(const patch of [{author:'a'},{name:'B'},{html:'<p>x</p>'},{sdk:next.sdk},
    {sdk:{...demo.sdk,permissions:[]}},{description:'y'},{icon:{...demo.icon,color:'#112200'}}]){
    await assert.rejects(edge.verify({...demo,...patch},current.seal),/release_changed/);
  }
  for(const patch of [{key:await S.publicKey(fresh)},{issuer:other},{rights:'licensed'},
    {signature:'00'.repeat(64)},{signature:'bad'},{extra:true},{format:'test'}]){
    await assert.rejects(S.verify(demo,{...current.seal,...patch}),/bad_signature|bad_release/);
  }
  for(const [a,b] of [[current.seal,null],[null,current.seal],[current.seal,{...current.seal,issuer:other}],
    [current.seal,{...current.seal,key:await S.publicKey(fresh)}]]){
    assert.throws(()=>S.upgrade(a,b),/source_conflict/);
  }
});
test('signed archives can be checked and compared offline, without running their source',async t=>{
  const dir=await mkdtemp(join(tmpdir(),'release-'));
  t.after(()=>rm(dir,{recursive:true,force:true}));
  const put=async(name,o)=>{
    const file=join(dir,name+'.json');
    await writeFile(file,JSON.stringify(o));return file;
  };
  const a=await put('one',current),b=await put('two',await S.sign(next,issuer,'licensed',pair));
  const c=await put('elsewhere',await S.sign(next,issuer,'original',fresh));
  const d=await put('changed',{...current,pkg:next});
  const command=fileURLToPath(new URL('../warmth-sdk/validate.mjs',import.meta.url));
  const run=(...args)=>JSON.parse(execFileSync(process.execPath,[command,'verify',...args],
    {stdio:['ignore','pipe','pipe'],encoding:'utf8'}));
  const checked=run(a);
  assert.equal(checked.sha256,await K.digest(demo));
  assert.deepEqual(checked.publisher,{issuer,rights:'original',keySHA256:await S.fingerprint(current.seal.key),
    signature:'verified',marketStatus:'not_checked'});
  assert.equal(run(b,'--after',a).version,'2.1.0');
  assert.throws(()=>run(c,'--after',a),/source_conflict/);
  assert.throws(()=>run(a,'--after',b),/obsolete/);
  assert.throws(()=>run(d),/release_changed/);
});
