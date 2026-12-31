// Run on a trusted WARMTH checkout. Package only a committed tree, never the
// user's working directory, credentials, test data or existing site folder.
// Build for a staging origin. This script has no deployment or network step.
import assert from 'node:assert/strict';
import {execFileSync,spawn} from 'node:child_process';
import {pipeline} from 'node:stream/promises';
import {createHash} from 'node:crypto';
import {readFile,writeFile,mkdtemp,rm,realpath,lstat} from 'node:fs/promises';
import {join,isAbsolute,relative,sep} from 'node:path';
import {gzipSync} from 'node:zlib';
import {once} from 'node:events';
import {minify} from 'terser';

const args=process.argv.slice(2);
assert.ok([2,3].includes(args.length),'node build.mjs REPOSITORY OUTPUT_PARENT [COMMIT]');
const [repo,parent]=await Promise.all(args.slice(0,2).map(p=>realpath(p)));
const git=(...a)=>execFileSync('git',['-C',repo,...a],{encoding:'utf8',maxBuffer:16*1024*1024});
const rev=args[2]||'HEAD';
assert.match(rev,/^(HEAD|[0-9a-f]{40})$/);
const sha=git('rev-parse','--verify',rev+'^{commit}').trim();
assert.match(sha,/^[0-9a-f]{40}$/);
const root=await realpath(git('rev-parse','--show-toplevel').trim());
const target=relative(root,parent);
assert.ok(isAbsolute(target)||target==='..'||target.startsWith('..'+sep),'Use an output parent outside the source checkout.');
const tree=new Set();
for (const row of git('ls-tree','-rz',sha).split('\0').filter(Boolean)) {
  assert.match(row,/^100(?:644|755) blob [a-f0-9]{40}\t/,'Refuse links and submodules in static tree');
  const path=row.slice(row.indexOf('\t')+1);
  assert.ok(!path.includes('\\') && path.split('/').every(part=>part && !['..','.','.git','node_modules'].includes(part)));
  tree.add(path);
}
const scripts=JSON.parse(await readFile(new URL('./shell.json',import.meta.url),'utf8'));
assert.equal(scripts.length,new Set(scripts).size);
for (const file of ['index.html','sw.js','tools/check/offline-carry.mjs','tools/app-bundle/split.mjs',...scripts]) {
  assert.ok(tree.has(file),'Missing file '+file);
}
const out=await mkdtemp(join(parent,'warmth-'+sha.slice(0,10)+'-'));
const read=file=>readFile(join(out,file),'utf8');
const write=(file,text)=>writeFile(join(out,file),text);
const run=(...cmd)=>execFileSync(process.execPath,cmd,{cwd:out,stdio:'inherit'});
const digest=bytes=>createHash('sha256').update(bytes).digest('hex');
async function unpack(){
  const src=spawn('git',['-C',repo,'archive','--format=tar',sha],{stdio:['ignore','pipe','inherit']});
  // Read the trailing zero blocks too, so tar cannot close the pipe early.
  const dst=spawn('tar',['-ix','--no-same-owner','-C',out],{stdio:['pipe','ignore','inherit']});
  try {
    const [left,right]=await Promise.all([once(src,'close'),once(dst,'close'),pipeline(src.stdout,dst.stdin)]);
    assert.equal(left[0],0);
    assert.equal(right[0],0);
  } catch(error) {
    src.kill();dst.kill();
    await Promise.allSettled([src,dst].filter(p=>p.exitCode===null && !p.signalCode && p.pid).map(p=>once(p,'close')));
    throw error;
  }
  for (const file of tree) assert.ok((await lstat(join(out,file))).isFile(),'Archive omitted '+file);
}
function preserveBindings(code,source) {
  // offline-carry verifies the classic modules against the public
  // manifest in this object. Keep it byte for byte, and keep the module
  // path markers readable. A changed loader must fail the build.
  const binding=/const classicBindings=\{([^}]+)\};/g;
  const a=source.match(binding), b=code.match(binding);
  assert.equal(a?.length,1);
  assert.deepEqual(b,[a[0].replaceAll(', ',',')]);
  code=code.replace(binding,()=>a[0]);
  for(const path of ['renderer','shell']){
    const marker='new URL("./os/classic/'+path+'.mjs", import.meta.url)';
    assert.ok(source.includes(marker));
    const min=marker.replace(', ',',');
    assert.equal(code.split(min).length,2);
    code=code.replace(min,marker);
  }
  // Preserve the loader's public profiling points for the same data,
  // route and account-lifetime probes in both representations.
  for (const marker of ['function Bn(e) {','function lKA(e, A, raw) {','function BKA(officials,prepared) {']) {
    const compact=marker.replaceAll(', ',',').replace(') {','){');
    assert.equal(source.split(marker).length,2,marker);
    assert.equal(code.split(compact).length,2,marker);
    code=code.replace(compact,marker);
  }
  return code;
}
try {
  await unpack();
  run('tools/check/offline-carry.mjs');
  run('tools/app-bundle/split.mjs','--check');
  const worker=await read('sw.js'),entry=await read('index.html');
  const version=worker.match(/^const VERSION = "([a-zA-Z0-9._-]+)"/m)?.[1];
  assert.ok(version && version.length<=70 && !version.includes('-compact-'));
  const tag=entry.match(/name="yw-build" content="([^"]+)"/)?.[1];
  assert.equal(tag,version);
  let before=0,after=0;
  const manifest=[];
  for (const file of scripts) {
    assert.match(file,/^(?:os\/)?[a-z0-9.-]+\.js$/);
    assert.ok(entry.includes('src="./'+file+'"')||entry.includes('src="./'+file+'?v='),file);
    const source=await read(file);
    const esm=file==='index.app.js';
    let {code}=await minify(source,{module:esm,ecma:2022,compress:false,mangle:false,
      keep_fnames:true,format:{comments:'some'}});
    if(esm) code=preserveBindings(code,source);
    code+='\n';
    const a=gzipSync(source).length,b=gzipSync(code).length;
    before+=a;after+=b;
    manifest.push([file,digest(code)]);
    await write(file,code);
  }
  assert.ok(before>after);
  // Different bytes get a separate release cache, even when based on the
  // same tree. Recompute pins, aliases and loader URLs only in the copy.
  const build=version+'-compact-'+digest(JSON.stringify([sha,manifest])).slice(0,12);
  await write('sw.js',worker.replace('const VERSION = "'+version+'"','const VERSION = "'+build+'"'));
  await write('index.html',entry.replace('name="yw-build" content="'+version+'"','name="yw-build" content="'+build+'"'));
  run('tools/check/offline-carry.mjs','--write');
  run('tools/check/offline-carry.mjs');
  run('tools/app-bundle/split.mjs','--check');
  console.log(JSON.stringify({out,sha,build,files:scripts.length,jsGzipBytes:{before,after}}));
} catch(error) {
  await rm(out,{recursive:true,force:true});
  throw error;
}
