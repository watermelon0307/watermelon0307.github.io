import assert from 'node:assert/strict';
import {test} from 'node:test';
import {copyFileSync,existsSync,mkdirSync,mkdtempSync,readFileSync,rmSync,writeFileSync} from 'node:fs';
import {tmpdir} from 'node:os';
import {dirname,join} from 'node:path';
import {gzipSync,gunzipSync} from 'node:zlib';
import {prepareAndroidAssets} from './android-assets.mjs';

function fixture(t) {
  const root=mkdtempSync(join(tmpdir(),'warmth-assets-'));
  t.after(()=>rmSync(root,{recursive:true,force:true}));
  const files=['assets/live2d/test/test.moc3.gz','vendor/tesseract/lang/chi_tra.traineddata.gz','sw.js'];
  const paths=files.map(file=>{
    const source=join(root,'www',file);
    const target=join(root,'android/app/src/main/assets/public',file);
    mkdirSync(dirname(source),{recursive:true});
    mkdirSync(dirname(target),{recursive:true});
    const content=Buffer.from(file.repeat(32));
    const data=file.endsWith('.gz')?gzipSync(content):content;
    writeFileSync(source,data);
    copyFileSync(source,target);
    return {source,target,content,data};
  });
  return {root,paths,run:()=>prepareAndroidAssets('android',root)};
}

test('Android merge receives the same gzip name and bytes, including on repeated sync',t=>{
  const {run,paths}=fixture(t);
  assert.equal(run(),2);
  assert.equal(run(),2);
  for(const {source,target,content,data} of paths){
    assert.deepEqual(readFileSync(source),data);
    if(!source.endsWith('.gz')){
      assert.deepEqual(readFileSync(target),content);
      continue;
    }
    assert.equal(existsSync(target),false);
    assert.equal(existsSync(target+'.gz.gz'),false);
    const merged=gunzipSync(readFileSync(target+'.gz'));
    assert.deepEqual(merged,data);
    assert.deepEqual(gunzipSync(merged),content);
  }
});

test('iOS and web never change the source or Android assets',t=>{
  const {root,paths}=fixture(t);
  for(const platform of ['ios','web',undefined])assert.equal(prepareAndroidAssets(platform,root),0);
  for(const {source,target,data} of paths){
    assert.deepEqual(readFileSync(source),data);
    assert.deepEqual(readFileSync(target),data);
    assert.equal(existsSync(target+'.gz'),false);
  }
});

test('resumes if interrupted after writing the outer layer',t=>{
  const {run,paths}=fixture(t);
  const {target,data}=paths[0];
  writeFileSync(target+'.gz',gzipSync(data));
  assert.equal(run(),2);
  assert.equal(existsSync(target),false);
  assert.deepEqual(gunzipSync(readFileSync(target+'.gz')),data);
});

for(const [name,change] of [
  ['missing',x=>rmSync(x.target)],
  ['changed',x=>writeFileSync(x.target,'wrong')],
  ['damaged gzip',x=>writeFileSync(x.source,'wrong')],
  ['existing mismatched wrapper',x=>writeFileSync(x.target+'.gz',gzipSync('wrong'))],
  ['reserved extension',x=>copyFileSync(x.source,x.source+'.gz')]
]){
  test('stops before replacing files on '+name,t=>{
    const {run,paths}=fixture(t);
    const first=paths[0];
    change(paths[1]);
    assert.throws(run);
    assert.deepEqual(readFileSync(first.target),first.data);
    assert.equal(existsSync(first.target+'.gz'),false);
  });
}
