import {withAngel} from './angel-fixture.mjs';
import {readFile} from 'node:fs/promises';
import assert from 'node:assert/strict';
import sdk from '../../yw-sdk.js';

const demo=sdk.parse(await readFile('tools/warmth-sdk/ink.warmth-app.json','utf8'));
const expected=await sdk.digest(demo);
await withAngel(async page=>{
  await page.evaluate(()=>WarmthOS.nav('AppLab.html#mine'));
  const lab=page.frameLocator('iframe[src*="AppLab.html"]').last();
  const marker=lab.locator('#al-developer');
  await marker.waitFor({timeout:12000});
  const id=await marker.evaluate(async(_,pkg)=>{
    const sdk=window.YWDevKit,A=window.YWApps, pin=await sdk.digest(pkg);
    return A.installSDK(pkg,pin,'');
  },demo);
  const info=await page.evaluate(async aid=>{
    const act=(op,body)=>api('core/extensions/'+op,body);
    const get=()=>act('inspect/'+aid);
    const base=await get();
    if(base.enabled)throw Error('no auto-run');
    const {pin,generation}=await act('enable',{aid,pin:base.pin,generation:base.generation,enabled:true});
    const {key}=await act('launch',{aid,pin,generation,permissions:base.sdk.permissions});
    const stage=await act('review',{key,cap:'notes.propose',data:{title:'首行',text:'預覽不可寫入 SECRET_LINE'}});
    const approve={key,ticket:stage.ticket,allow:true};
    const saved=await act('decide',approve);
    const duplicate=await act('decide',approve);
    const due=Date.now()+600000;
    const second=await act('review',{key,cap:'agenda.propose',data:{title:'開窗',due}});
    const added=await act('decide',{key,ticket:second.ticket,allow:true});
    const db=YWVecMemApp.db;
    const log=await act('log');
    await act('close',{key});
    return {pin,saved,duplicate,added,leaked:JSON.stringify(log).includes('SECRET_LINE'),
      files:db.all("SELECT title FROM os_documents WHERE title='首行'").length,
      todo:db.all("SELECT created_by FROM todos WHERE title='開窗' AND due_at=?",due),models:sim.calls};
  },id);
  assert.deepEqual(info,{pin:expected,saved:{saved:true},duplicate:{saved:true,duplicate:true},added:{saved:true},
    files:1,todo:[{created_by:'user'}],leaked:false,models:0});
  console.log('SDK and CLI agree on integrity, atomic SQLite note and reminder, replay, redacted audit, no models');
},{width:390,height:844});
