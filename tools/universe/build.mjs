// node tools/universe/build.mjs --write     Build the portable, phone-readable page.
// node tools/universe/build.mjs             Check that it matches the catalog.
import {readFile,writeFile,access,mkdir} from 'node:fs/promises';
import {createHash} from 'node:crypto';
import {fileURLToPath} from 'node:url';
import {resolve,dirname} from 'node:path';
import assert from 'node:assert/strict';
import {acceptance,prior,engines,modules,moduleScope,versions,groups,oldGroups,countByGroup,countByOldGroup} from './catalog.mjs';
const dir=dirname(fileURLToPath(import.meta.url)),root=resolve(dir,'../..');
const dest=resolve(root,'docs/universe/checklist.html');
const file=name=>readFile(resolve(dir,name),'utf8');
const esc=v=>String(v).replaceAll('&','&amp;').replaceAll('<','&lt;').replaceAll('>','&gt;').replaceAll('"','&quot;');
const pad=n=>String(n).padStart(2,'0');
const total=ns=>ns.reduce((a,b)=>a+b,0);
const url='https://github.com/watermelon0307/watermelon0307.github.io/blob/main/';
const item=(series,n)=>series+pad(n);
const ids=new Set();
const list=(xs,render)=>xs.map(render).join('\n');
const refs=ns=>list(ns,n=>{
  assert.ok(Number.isInteger(n)&&n>=1&&n<=acceptance.length,'unresolved feature');
  return `<a class="ref" aria-label="查看第 ${n} 項　${esc(acceptance[n-1][0])}" href="#U${pad(n)}">${pad(n)}</a>`;
});
assert.deepEqual([groups.length,total(countByGroup),acceptance.length,oldGroups.length,total(countByOldGroup),prior.length,engines.length,modules.length,moduleScope.length,versions.length],[6,41,41,3,23,23,12,30,30,9]);
for(const [title,entry,scenario,scope,path] of acceptance) {
  assert.ok(title&&entry&&scenario&&scope&&path&&/^[a-zA-Z0-9_./-]+$/.test(path)&&!path.includes('..'));
  await access(resolve(root,path));
}
const field=(series,n,title)=> {
  const id=item(series,n);
  assert.ok(!ids.has(id));
  ids.add(id);
  return `<input type="checkbox" id="f${id}" data-id="${id}"><label for="f${id}"><span class="num">${pad(n)}</span>${esc(title)}</label>`;
};
function acceptanceGroup(title,i){
  const start=total(countByGroup.slice(0,i)),n=countByGroup[i];
  return `<section class="group sheet" id="g${i}" data-set="U">
<header class="heading"><div><small>WARMTH　／　${pad(i+1)}　　驗收清單</small><h2>${esc(title)}</h2></div><output class="subtotal">0 / ${n}</output></header>
<div class="checks">${list(acceptance.slice(start,start+n),([feature,entry,scenario,scope,path],j)=>{
    const dev=scope.startsWith('開發中');
    return `<article id="U${pad(start+j+1)}" class="check${dev?' dev':''}" tabindex="-1">
<div class="line">${field('U',start+j+1,feature)}<span class="status">${esc(dev?scope.replace('·',' · '):scope)}</span></div>
<div class="where"><span>${esc(entry)}</span> <a href="${url}${path}" target="_blank" rel="noreferrer" aria-label="${esc(feature)} · 查看參考檔">參考檔 ↗</a></div>
<p>${esc(scenario)}</p></article>`;
  })}</div></section>`;
}
const legacyGroup=(name,i)=>{
  const start=total(countByOldGroup.slice(0,i)),n=countByOldGroup[i];
  return `<section class="group" id="old${i}" data-set="L"><div class="heading"><h3>${esc(name)}</h3><output class="subtotal">0 / ${n}</output></div>
<div class="checks">${list(prior.slice(start,start+n),([feature,...related],j)=>
  `<article id="L${pad(start+j+1)}" class="check short" tabindex="-1"><div class="line">${field('L',start+j+1,feature)}</div><span class="refs">${refs(related)}</span></article>`)}</div></section>`;
};
const script=(await file('progress.js')).trim().replace(/\r\n?/g,'\n');
const slots={
  style:await file('sheet.css'),
  script,
  hash:createHash('sha256').update('\n'+script+'\n').digest('base64'),
  tabs:list(groups,(name,i)=>`<a href="#g${i}">${pad(i+1)}　${esc(name)}</a>`),
  checks:list(groups,acceptanceGroup),
  prior:list(oldGroups,legacyGroup),
  route:list(versions,([version,priority,title,goal,next])=>`<li class="phase"><span>${version}<em>${priority}</em></span><div><h3>${esc(title)}</h3><p>${esc(goal)}</p><p class="next">${esc(next)}</p></div></li>`),
  engines:list(engines,([engine,what,...related])=>`<li><b lang="en">${esc(engine)}</b><span>${esc(what)}</span><span class="refs">${refs(related)}</span></li>`),
  catalog:list(modules,([name,...related],i)=>`<li class="${moduleScope[i].startsWith('開發中')?'dev':''}"><div><b><span class="num">${pad(i+1)}</span>${esc(name)}</b><p>${esc(moduleScope[i])}</p></div><span class="refs">${refs(related)}</span></li>`)
};
assert.equal(ids.size,64);
let html=await file('sheet.html');
for(const [k,v] of Object.entries(slots)){
  const tag='<!--'+k+'-->';
  assert.equal(html.split(tag).length,2,tag);
  html=html.replace(tag,()=>v.trim());
}
if(process.argv.includes('--write')){
  await mkdir(dirname(dest),{recursive:true});
  await writeFile(dest,html);
}else{
  const disk=await readFile(dest,'utf8');
  if(disk!==html)throw Error('請執行 node tools/universe/build.mjs --write');
}
console.log('✓ 41 項驗收，23 個原始項目，30 個模組，12 個引擎，所有對照與參考檔均存在。');
