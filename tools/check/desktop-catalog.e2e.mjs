// Exercise the live launcher against a large local app catalog.
import assert from 'node:assert/strict';
import {withAngel} from './angel-fixture.mjs';

await withAngel(async page=>{
  const home=page.frames().find(f=>f.url().includes('/Home.dc.html'));
  await home.waitForFunction(()=>window.WOS?.instance()?.openDesk);
  const result=await home.evaluate(async()=>{
    const {picker}=await import('./desk/picker.mjs');
    const host=document.createElement('div');
    document.body.appendChild(host);
    // Real PNGs, with a valid data URL of equal length for an icon update.
    const canvas=document.createElement('canvas');
    canvas.width=canvas.height=52;
    const ctx=canvas.getContext('2d'), img=ctx.createImageData(52,52);
    const images=new Map();
    let first,second;
    for(let i=0;i<80;i++) {
      crypto.getRandomValues(img.data);ctx.putImageData(img,0,0);
      const raw=canvas.toDataURL();
      if(images.has(raw.length)){first=images.get(raw.length);second=raw;break;}
      images.set(raw.length,raw);
    }
    if(!second)throw Error('PNG size match');
    const list=Array.from({length:40},(_,i)=>({id:'tool'+i,home:true,name:'Paint '+(20+i),icon:first}));
    const apps='warmth.myapps', labels='warmth.home.labels.v1';
    const put=()=>localStorage.setItem(apps,JSON.stringify({v:1,list}));
    put();
    const view=WOS.instance();
    view.myAppsSync({key:apps});
    await new Promise(resolve=>requestAnimationFrame(resolve));
    const update=()=>{
      list[0].icon=second;put();
      const set=view.setState;
      let rendered=false;
      view.setState=function(...args){rendered=true;return set.apply(this,args);};
      try { view.myAppsSync({key:apps}); } finally { view.setState=set; }
      return rendered && view.A.my_tool0?.img===second;
    };
    const recorded={};
    const original=Storage.prototype.getItem;
    function measure(fn) {
      const stats={calls:0,labels:0,bytes:0};
      Storage.prototype.getItem=function(key) {
        const value=original.apply(this,arguments);
        if(String(key).endsWith(apps)) {stats.calls++;stats.bytes+=value?.length||0;}
        if(String(key).endsWith(labels))stats.labels++;
        return value;
      };
      const start=performance.now();
      try{fn();}finally{Storage.prototype.getItem=original;}
      stats.ms=Math.round((performance.now()-start)*10)/10;
      return stats;
    }
    let changed;
    recorded.mount=measure(()=>picker(host,[],(add,del)=>{changed={add,del};}));
    const input=host.querySelector('input');
    const draw=key=>{
      input.value=key;input.dispatchEvent(new Event('input',{bubbles:true}));
    };
    const rows=()=>host.querySelectorAll('.dk-app[data-id^=my_tool]').length;
    const firstIcon=()=>host.querySelector('[data-id="my_tool0"] img');
    let stable;
    recorded.keys=measure(()=>{
      draw('p');
      stable=firstIcon();
      for(const c of ['pa','pai','pain','paint','paint 2'])draw(c);
    });
    if(!stable || firstIcon()!==stable)throw Error('duplicate PNG');
    input.value='中';
    input.dispatchEvent(new InputEvent('input',{bubbles:true,isComposing:true}));
    if(firstIcon()!==stable)throw Error('intermediate IME search');
    input.value='Paint 20';
    input.dispatchEvent(new Event('compositionend'));
    await Promise.resolve();
    if(rows()!==1)throw Error('no composition result');
    draw('Paint 2');
    const count=rows();
    host.querySelector('[data-id="my_tool0"]').click();
    localStorage.setItem(labels,JSON.stringify({my_tool0:'Favorite 🎨'}));
    draw('Favorite');
    const alias=host.querySelector('[data-id="my_tool0"] b')?.textContent;
    localStorage.removeItem(labels);
    const changedIcon=update();
    draw('Paint 20');
    const refreshed=host.querySelector('[data-id="my_tool0"] img')?.src===second;
    if(firstIcon()===stable)throw Error("old PNG");
    const pressed=host.querySelector('[data-id="my_tool0"]')?.getAttribute('aria-pressed');
    await new Promise(resolve=>requestAnimationFrame(resolve));
    const before=view.state.L;
    const lookup=view.where;
    let visits=0;
    view.where=function(...args){visits++;return lookup.apply(this,args);};
    try {for(let i=0;i<20;i++)view.renderVals0();} finally {view.where=lookup;}
    return {recorded,count,changed,alias,changedIcon,refreshed,pressed,visits,apps:Object.keys(view.A).length,
      pages:before.pages.length};
  });
  console.log(JSON.stringify(result));
  assert.equal(result.count,10);
  assert.deepEqual(result.changed,{add:['my_tool0'],del:[]});
  assert.equal(result.alias,'Favorite 🎨');
  assert.ok(result.refreshed);
  assert.equal(result.pressed,'true');
  assert.ok(result.changedIcon);
  assert.ok(result.recorded.mount.calls<=2);
  assert.ok(result.recorded.keys.calls<=6);
  assert.ok(result.recorded.keys.labels<=6);
  assert.ok(result.visits<=20);
});
