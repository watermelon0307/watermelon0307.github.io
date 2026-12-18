// Local profiles, real SQLite, the actual network client and its local cloud
// fixture. Never reads/writes a live account or imports a real backup.
import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
import {localBrowser} from '../check/browser-fixture.mjs';
import originals from '../../os/trpg-modules.js';
import {cloud} from '../cloud-save-test/local-cloud.mjs';
import {chooseCloud,device,sync} from '../cloud-save-test/local-app.mjs';
const world=await localBrowser(),server=cloud(),errors=[];
const open=name=>device(world,errors,server,name);
const history=async p=>p.evaluate(async()=>{
  const raw=await (await fetch('/api/export')).json();
  const res=await (await fetch('/api/core/files')).json();
  const row=res.items.find(r=>r.kind==='text');
  const doc=await (await fetch('/api/core/files/'+row.id)).json();
  const prior=await (await fetch('/api/core/files/'+row.id+'?at=1')).json();
  const table=res.items.find(r=>r.kind==='table');
  return {current:doc.body,prior:prior.body,books:JSON.parse(localStorage.getItem('warmth.trpg.mods')||'[]').map(m=>m.title),
    copy:(await (await fetch('/api/core/files/'+table.id)).json()).body,
    exported:raw.os_documents.map(doc=>doc.kind).sort(),history:raw.os_revisions.length};
});
try {
  const a=await open('A'),b=await open('B');
  const book={...originals.clean(originals.LIST[0],'custom').mod,id:'port',title:'港口'};
  await a.page.evaluate(async book=>{
    const write=async body=>{
      const r=await fetch('/api/core/files',{method:'POST',headers:{'content-type':'application/json'},body:JSON.stringify(body)});
      if (!r.ok) throw Error('files '+r.status);
      return r.json();
    };
    const doc=await write({op:'create',id:crypto.randomUUID(),kind:'text',title:'手記',text:'第一幕'});
    await write({op:'edit',id:doc.id,rev:doc.rev,text:'第二幕'});
    await write({op:'create',id:crypto.randomUUID(),kind:'table',title:'場景',text:'窗外的光'});
    localStorage.setItem('warmth.trpg.mods',JSON.stringify([book]));
    await __yuwenLocal.flush();
  },book);
  await b.page.evaluate(async()=>{
    YWVecMemApp.db.setSetting('portable-test-b','原存檔');
    await __yuwenLocal.flush();
  });
  const original={current:'第二幕',prior:'第一幕',books:['港口'],copy:'窗外的光',exported:['table','text'],history:1};
  assert.deepEqual(await history(a.page),original);
  const [dl]=await Promise.all([a.page.waitForEvent('download'),a.page.evaluate(()=>__yuwenLocal.backup())]);
  const bundle=await readFile(await dl.path());
  assert.ok(JSON.parse(bundle.toString()).files);
  assert.equal(await sync(a.page),'idle');
  assert.equal(await sync(b.page),'wait');
  assert.equal(await b.page.evaluate(()=>YWVecMemApp.db.getSetting('portable-test-b')),'原存檔');
  await chooseCloud(b);
  assert.deepEqual(await history(b.page),original);
  // Restore a downloaded file onto another local shelf with a colliding
  // ID. Keep the existing module and ignore unrelated localStorage fields.
  const c=await open('C'),p=c.page;
  const payload=JSON.parse(bundle.toString());
  assert.equal(payload.tableShelf.format,'warmth.table.library/1');
  payload.tableShelf.key='warmth.connect.servers';
  await p.evaluate(book=>{
    localStorage.setItem('warmth.trpg.mods',JSON.stringify([{...book,title:'原有港口'}]));
    localStorage.setItem('warmth.trpg.cards','[]');
  },book);
  const picker=p.waitForEvent('filechooser');
  await p.evaluate(()=>{void __yuwenLocal.restore();});
  p.once('dialog',d=>d.type()==='confirm'?d.accept():d.dismiss());
  await Promise.all([p.waitForEvent('domcontentloaded'),(await picker).setFiles({
    name:'table.json',mimeType:'application/json',buffer:Buffer.from(JSON.stringify(payload))
  })]);
  await c.attach();
  assert.deepEqual(await history(p),{...original,books:['原有港口','港口']});
  assert.deepEqual(await p.evaluate(()=>JSON.parse(localStorage.getItem('warmth.trpg.mods')).map(m=>m.id)),['port','port-restored-1']);
  assert.doesNotMatch(await p.evaluate(()=>localStorage.getItem('warmth.connect.servers')||''),/港口/);
  assert.equal(server.commits,1);
  assert.deepEqual(errors,[]);
  console.log('PASS portable virtual files, history, read-only archive, cloud shelf and explicit device conflict choice');
} finally {
  await world.browser.close();
  world.srv.close();
}
