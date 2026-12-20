import assert from 'node:assert/strict';
export const wk=process.env.CHECK_WEBKIT==='1';
export function screen(page){
  const f=page.frameLocator('iframe[src*="Knowledge.html"]').last(),q=sel=>f.locator(sel);
  const tap=async el=>wk?el.tap():el.click();
  const call=cmd=>page.evaluate(cmd=>api('core/knowledge',cmd),cmd);
  const btn=(act,id,base='')=>q(base+' [data-act="'+act+'"]'+(id==null?'':'[data-id="'+id+'"]')).first();
  const idle=()=>q('#kb[aria-busy=false]').waitFor();
  const act=async(...args)=>{await tap(btn(...args));await idle();};
  const put=async(key,value)=>q('#sheet [name='+key+']').fill(value);
  const send=async op=>{await tap(q('form[data-form="'+op+'"] [type=submit]'));await idle();};
  const cancel=()=>act('cancel',null,'#sheet');
  const shot=async label=>{
    const dir=process.env.KNOWLEDGE_SHOTS;
    if(dir)await page.screenshot({path:dir+'/'+label+(wk?'wk':'')+'.png',scale:'css'});
  };
  const nav=async()=>{
    page.setDefaultTimeout(5500);
    await page.evaluate(()=>WarmthOS.nav('Knowledge.html',{}));
    await q('#page .wrap, #page .desk').first().waitFor();
    await idle();
  };
  const create=async title=>{
    await act('new');await put('name',title);await send('create');
    await q('.desk').waitFor();assert.equal(await q('#top h1').textContent(),title);
    const {items}=await call({op:'list'});
    return items.find(x=>x.title===title).id;
  };
  const write=async(name,text,tags='')=>{
    await act('write');
    await put('name',name);await put('text',text);
    if(tags)await put('tags',tags);
    await send('card');
    await q('#sheet').waitFor({state:'hidden'});
    await idle();
  };
  const search=async question=>{
    await act('tab','search');
    await q('[data-form=query] [name=text]').fill(question);await send('query');
  };
  const report=async err=>{
    console.error('screen:',(await q('#kb').innerText({timeout:1200}).catch(()=>'<not visible>')).slice(-610));
    await shot('error').catch(()=>{});
    throw err;
  };
  return {q,btn,tap,call,idle,act,put,send,cancel,shot,nav,create,write,search,report};
}
