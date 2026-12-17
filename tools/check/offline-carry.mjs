// Only pin named, public, optional assets. No enumeration of a user's Cache Storage.
// Run from any directory with Node 22+. The default mode checks without writing.
import assert from 'node:assert/strict';
import {createHash} from 'node:crypto';
import {readFile,writeFile} from 'node:fs/promises';
const root=new URL('../../',import.meta.url);
const args=process.argv.slice(2);
assert.ok(!args.length||args.length===1&&args[0]==='--write','usage: node tools/check/offline-carry.mjs [--write]');
const worker=new URL('sw.js',root);
const src=await readFile(worker,'utf8');
const themes=['abyss','amethyst','christmas','gothic','valentine','vapor'];
const graphics=['vendor/three/three.min.js','os/weather-bottle/wb-3d-glsl.js','os/weather-bottle/wb-3d-parts.js','os/weather-bottle/wb-3d.js'];
const paths=[
  'icons/apple-touch-icon.png','icons/icon-96.png',
  ...themes.flatMap(name=>['','-tab','-tab-l'].map(kind=>'os/dream-wall/'+name+kind+'.webp')),
  ...['christmas','gothic','valentine'].map(name=>'os/dream-wall/'+name+'-live.webp'),
  ...graphics
];
assert.equal(new Set(paths).size,paths.length);
const lines=[];
let total=0;
for(const path of paths){
  const body=await readFile(new URL(path,root));
  assert.ok(body.length>0 && body.length<=1024*1024,path);
  total+=body.length;
  const digest=createHash('sha256').update(body).digest('hex');
  const fields=[path,body.length,digest];
  if(graphics.includes(path))fields.push('weather');
  lines.push('  '+JSON.stringify(fields));
}
assert.ok(total<2*1024*1024,'Optional carry-over exceeds 2 MiB');
const prefix='const PUBLIC_COPIES = [\n',suffix='\n]; // public copies';
assert.equal(src.split(prefix).length,2);
assert.equal(src.split(suffix).length,2);
const from=src.indexOf(prefix)+prefix.length;
const to=src.indexOf(suffix);
assert.ok(to>=from);
const next=src.slice(0,from)+lines.join(',\n')+src.slice(to);
if(next!==src&&args[0]==='--write')await writeFile(worker,next);
else assert.ok(next===src,'Optional offline assets changed. Run node tools/check/offline-carry.mjs --write and review sw.js.');
console.log(paths.length+' optional assets, '+total+' bytes');
