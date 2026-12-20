// Same real controls, storage and download path for v1 and v2 cuts.
import assert from 'node:assert/strict';
import {join} from 'node:path';
const wk=process.env.CHECK_WEBKIT==='1';
export function reel(page,dir){
  page.setDefaultTimeout(30000);
  const calls=[],dialogs=[];
  page.on('request',r=>{if(/warmth_link_|\/rest\/v1|\/api\/(?:llm|ai\/)|PRIVATE_SOURCE/.test(r.url()))calls.push(r.method());});
  const f=page.frameLocator('iframe[src*="Quill.html"]').last(),q=s=>f.locator(s);
  const ready=()=>q('#reel-controls[aria-busy=false]').waitFor();
  const btn=(op,v)=>q('[data-reel="'+op+'"]'+(v==null?'':'[data-value="'+v+'"]'));
  const press=async el=>{if(wk)await el.tap();else await el.click();};
  const ok=async()=>{
    await ready();
    const warning=q('#reel-error');
    if(await warning.isVisible())throw Error(await warning.textContent());
  };
  const go=async(op,v,allowed=false)=>{
    await press(btn(op,v));if(!allowed)await ok();else await ready();
  };
  const form=k=>q('form[data-cut="'+k+'"]');
  const submit=async(k,fields={})=>{
    for(const [name,value] of Object.entries(fields)){
      const el=form(k).locator('[name='+name+']');
      if(await el.evaluate(x=>x.tagName)==='SELECT')await el.selectOption({value});
      else await el.fill(value);
    }
    await press(form(k).locator('[type=submit]'));
    await ok();
  };
  const upload=async(b,payload,err)=>{
    const [chooser]=await Promise.all([page.waitForEvent('filechooser'),press(b)]);
    await chooser.setFiles(payload);
    await ready();
    if(err){
      await q('#reel-error').waitFor();
      assert.match(await q('#reel-error').textContent(),err);
    }else await ok();
  };
  const confirm=(approve=true)=>page.once('dialog',async d=>{
    dialogs.push(d.message());
    if(approve)await d.accept();else await d.dismiss();
  });
  const output=async(k,ext)=>{
    await go('export',k);
    const a=q('.reel-result [download$=".'+ext+'"]');
    const [download]=await Promise.all([page.waitForEvent('download'),press(a)]);
    assert.equal(download.suggestedFilename(),'晚班車.'+ext);
    const path=join(dir,'result.'+ext);
    await download.saveAs(path);
    return path;
  };
  const nav=async()=>{
    await page.evaluate(()=>WarmthOS.nav('Quill.html',{}));
    await press(q('[data-act=reel]'));
    await ok();await form('create').waitFor();
  };
  return {calls,dialogs,f,q,ready,btn,press,ok,go,form,submit,upload,confirm,output,nav};
}
