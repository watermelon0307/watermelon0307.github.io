#!/usr/bin/env node
// Does not evaluate HTML, start a browser, install a dependency or call an API.
import {readFile,stat,writeFile} from 'node:fs/promises';
import {resolve} from 'node:path';
import kit from '../../yw-sdk.js';
import release from '../../yw-release.js';

async function read(path,limit) {
  const info=await stat(path);
  kit.check(info.isFile() && info.size<=limit,'package_limit');
  const bytes=await readFile(path);
  kit.check(bytes.length<=limit,'package_limit');
  return new TextDecoder('utf-8',{fatal:true}).decode(bytes);
}
async function signed(file){
  const doc=JSON.parse(await read(file,450000));
  kit.check(kit.record(doc,['pkg','seal','history'],['pkg','seal']),'bad_release');
  return release.handoff.authorize(doc.pkg,doc.seal,doc.history);
}
async function run(args) {
  let pkg,publisher;
  if(args[0]==='verify'&&(args.length===2||args.length===4&&args[2]==='--after')){
    const current=await signed(args[1]),{seal}=current;
    pkg=current.pkg;
    if(args.length===4){
      const prev=await signed(args[3]);
      kit.check(prev.pkg.sdk.id===pkg.sdk.id,'different_package');
      await release.handoff.authorize(pkg,seal,current.history,prev);
    }
    publisher={issuer:seal.issuer,rights:seal.rights,keySHA256:await release.fingerprint(seal.key),
      signature:'verified',marketStatus:'not_checked',...current.history.length?{transfers:current.history.length}:{}};
  }else if(args[0]==='pack'&&args.length===4) {
    const doc=JSON.parse(await read(args[1],40000));
    kit.check(!Object.hasOwn(doc,'html'),'already_packed');
    pkg=kit.normalize({...doc,html:await read(args[2],150000)});
    const text=JSON.stringify(pkg,null,2)+'\n';
    kit.parse(text);
    // Never replace a published build, the input file or a symlink.
    await writeFile(resolve(args[3]),text,{flag:'wx'});
  }else if(args.length===1||args.length===3&&args[1]==='--after') {
    pkg=kit.parse(await read(args[0],400000));
    if(args.length===3) {
      const old=kit.parse(await read(args[2],400000));
      kit.check(old.sdk.id===pkg.sdk.id,'different_package');
      kit.check(kit.compare(pkg.sdk.version,old.sdk.version)>0,'obsolete');
    }
  }else throw Error('usage: validate.mjs PACKAGE [--after PREVIOUS] | verify RELEASE [--after RELEASE] | pack MANIFEST HTML OUTPUT');
  console.log(JSON.stringify({api:pkg.sdk.api,id:pkg.sdk.id,version:pkg.sdk.version,
    permissions:pkg.sdk.permissions,publisher,sha256:await kit.digest(pkg),htmlBytes:Buffer.byteLength(pkg.html)},null,2));
}
run(process.argv.slice(2)).catch(err=>{
  console.error(err instanceof SyntaxError?'invalid_json':err.message);
  process.exitCode=1;
});
