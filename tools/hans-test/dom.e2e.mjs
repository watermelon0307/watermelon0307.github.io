// Measure language switches against the real public desktop and chat
// templates. Only inert content is copied. No user database, network
// provider, session, font download or application bootstrap is needed.
import assert from 'node:assert/strict';
import {localBrowser} from '../check/browser-fixture.mjs';

const {page,browser,base,srv}=await localBrowser();
const errors=[];
page.on('pageerror',error=>errors.push(error.message));
try {
  await page.goto(base+'/offline.html');
  await page.evaluate(()=>{
    localStorage.setItem('warmth.lang','zh-Hant');
    document.body.replaceChildren();
  });
  await page.addScriptTag({url:base+'/os/i18n.js'});
  await page.addScriptTag({url:base+'/yw-hans.js'});
  const result=await page.evaluate(async()=>{
    const count={nodes:0,units:0,reads:0};
    const descriptor=Object.getOwnPropertyDescriptor(Node.prototype,'nodeValue');
    function protect(node){
      count.nodes++;count.units+=node.length;
      Object.defineProperty(node,'nodeValue',{
        configurable:true,
        get(){count.reads++;return descriptor.get.call(this);},
        set(value){throw Error('overwrote a protected text node');}
      });
    }
    function add(tag,text,attrs={},parent=document.body){
      const el=document.createElement(tag);
      for(const [k,v]of Object.entries(attrs))el.setAttribute(k,v);
      el.textContent=text;
      parent.append(el);
      return el;
    }
    for(const path of ['/os/Home.dc.html','/os/Main.dc.html']){
      const src=await (await fetch(path)).text();
      const template=document.createElement('template');
      template.innerHTML=src;
      for(const script of template.content.querySelectorAll('script:not([src])')){
        if(script.textContent)protect(add('script',script.textContent,{type:'text/plain'}).firstChild);
      }
    }
    const raw='語音訊息';
    const protectedLabel=add('div','',{'data-no-hans':''});
    const protectedField=add('input','',{placeholder:raw,title:raw,'aria-label':raw},protectedLabel);
    const editable=add('div','',{contenteditable:'true'});
    const input=add('textarea',raw,{placeholder:raw});
    const excluded=[input,add('style','/* '+raw+' */'),add('noscript',raw),
      add('span',raw,{},editable),add('b',raw,{},protectedLabel)];
    for(const el of excluded)protect(el.firstChild);
    const title=add('button',raw,{title:raw,'aria-label':raw});
    const list=add('section','');
    for(let i=0;i<120;i++){
      add('span',i%3===0?'Use App '+i:'第 '+i+' 則語音訊息',{},list);
    }
    const timing=[];
    for(let i=0;i<6;i++){
      const start=performance.now();
      WarmthI18n.setLang('zh-Hans');
      timing.push(Math.round((performance.now()-start)*100)/100);
      if(protectedField.placeholder!==raw||protectedField.title!==raw||protectedField.getAttribute('aria-label')!==raw)
        throw Error('translated a label excluded by the app');
      if(title.textContent!=='语音消息'||title.title!=='语音消息'||
         title.getAttribute('aria-label')!=='语音消息'||input.placeholder!=='语音消息')
        throw Error('visible label was not localized');
      if(i<5){
        WarmthI18n.setLang('zh-Hant');
        if(title.textContent!==raw||title.title!==raw||input.placeholder!==raw)throw Error('switch back lost the source');
      }
      await new Promise(resolve=>requestAnimationFrame(resolve));
    }
    // Cached traversal decisions must not outlive a single walk.
    const moved=list.firstElementChild;
    protectedLabel.append(moved);
    moved.textContent=raw;
    protect(moved.firstChild);
    const excludedButton=add('button','',{title:raw},protectedLabel);
    await new Promise(resolve=>setTimeout(resolve,0));
    if(excludedButton.title!==raw)throw Error('translated an inserted excluded title');
    protectedField.title='測試標題';
    await new Promise(resolve=>setTimeout(resolve,0));
    if(protectedField.title!=='測試標題')throw Error('translated an edited excluded title');
    const next=add('strong',raw);
    const privateRow=add('span',raw,{},protectedLabel);
    protect(privateRow.firstChild);
    const chunk=document.createTextNode(raw);
    protect(chunk);
    editable.append(chunk);
    await new Promise(resolve=>setTimeout(resolve,0));
    if(next.textContent!=='语音消息')throw Error('inserted label was skipped');
    next.textContent='替換為其他文字';
    await new Promise(resolve=>setTimeout(resolve,0));
    WarmthI18n.setLang('zh-Hant');
    if(next.textContent!=='替換為其他文字'||input.value!==raw||
       privateRow.textContent!==raw||chunk.textContent!==raw)throw Error('lost user edit');
    return {...count,timing};
  });
  console.log('Language switches',JSON.stringify(result));
  assert.ok(result.units>200000&&result.nodes>6,'expected desktop and chat templates');
  assert.equal(result.reads,0,'localized a script, style, editable or excluded subtree');
  assert.deepEqual(errors,[]);
}finally{await browser.close();srv.close();}
