// Start from an unmodified pre-artboard Theme Studio. Only network programs
// should enter Cache Storage, never the project's private document or title.
import {createHash} from 'node:crypto';
import {readFile} from 'node:fs/promises';
import assert from 'node:assert/strict';
const files=['bootstrap.mjs','core.mjs','runtime-bridge.mjs','persistence.mjs','studio.mjs','studio.css','package.mjs',
  'art-editor.mjs','art-panels.mjs','art-strings.mjs','art.css','boards.mjs','scene.mjs','desktop.mjs','home-scenes.mjs'];
const urls=[...files.map(f=>'theme-studio/'+f),'design-system/theme-index.json','os/shared/markup.mjs'];
const studio=async (page,route)=>{
  await page.waitForFunction(()=>!document.querySelector('.wos-moving'));
  await page.evaluate(()=>{if(WarmthOS.depth)WarmthOS.home();});
  await page.waitForFunction(()=>!WarmthOS.depth&&!document.querySelector('.wos-moving'));
  assert.ok(await page.evaluate(route=>WarmthOS.openApp(route),route));
  await page.waitForFunction(()=>!!window.__warmthThemeStudio?.draft,null,{timeout:18000});
};
const exit=async page=>{
  await page.goBack();
  await page.waitForFunction(()=>!window.__warmthThemeStudio&&WarmthOS.visible&&!WarmthOS.depth);
};
export async function prepare(page,old) {
  await studio(page,'#/studio');
  const original=await page.evaluate(async()=>{
    const s=window.__warmthThemeStudio;
    await s.autosaver.flush();
    return {id:s.draft.id,name:s.draft.name,tokens:s.draft.tokens};
  });
  await page.waitForFunction(async release=>{
    for(const prefix of ['yw-shell-','yw-pages-']){
      const c=await caches.open(prefix+release);
      if(await c.match('/theme-studio/studio.mjs'))return true;
    }
    return false;
  },old,{timeout:12000});
  await exit(page);
  return original;
}
export async function verify(page,build,original,restart){
  const hashes=await page.evaluate(async({urls,build})=>{
    const result={},cache=await caches.open('yw-shell-'+build);
    for(const path of urls){
      const file=await cache.match('/'+path);
      if(!file?.ok)throw Error('Missing '+path);
      const digest=await crypto.subtle.digest('SHA-256',await file.arrayBuffer());
      result[path]=[...new Uint8Array(digest)].map(b=>b.toString(16).padStart(2,'0')).join('');
    }
    return result;
  },{urls,build});
  for(const path of urls){
    const bytes=await readFile(new URL('../../'+path,import.meta.url));
    assert.equal(hashes[path],createHash('sha256').update(bytes).digest('hex'),path);
  }
  const open=async()=>{
    await studio(page,'#/studio?art=1');
    await page.locator('dialog.ts-art[open]').waitFor();
    assert.equal(await page.evaluate(()=>navigator.onLine),false);
    assert.deepEqual(await page.evaluate(()=>{
      const d=window.__warmthThemeStudio.draft;
      return {id:d.id,name:d.name,tokens:d.tokens};
    }),original);
  };
  await open();
  await page.locator('[data-act=create][data-id=perigee]').click();
  await page.locator('[data-act=activate]').click();
  await page.locator('.art-prompt [data-yes]').click();
  await page.waitForFunction(()=>!!localStorage.getItem('warmth.home.scenes.v1'));
  const active=await page.evaluate(()=>JSON.parse(localStorage.getItem('warmth.home.scenes.v1')).boards[0].id);
  await page.locator('.ts-art [data-act=close]').click();await exit(page);
  await restart();
  await page.waitForSelector('.wos-artwork');
  await open();
  assert.equal(await page.evaluate(()=>__warmthThemeStudio.draft.artboards.at(-1).id),active);
  await page.locator('.ts-art [data-act=close]').click();await exit(page);
  await restart();
  return {files:urls.length,originalIntact:true,offlineEdit:true};
}
