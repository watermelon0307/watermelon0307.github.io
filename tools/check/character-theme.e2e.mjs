import {strict as assert} from 'node:assert';
import {fileURLToPath} from 'node:url';
const {chromium}=await import(process.env.PLAYWRIGHT_MODULE || 'playwright');
const browser=await chromium.launch({executablePath:process.env.CHROMIUM_PATH});
const THEMES=['letter','velvet','trial','film','campus','y2k','metro'], LOOKS=['character-theme.css',...['base',...THEMES].map(name=>'character-themes/'+name+'.css')];
const asset=name=>fileURLToPath(new URL('../../os/'+name,import.meta.url));
try {
  const page=await browser.newPage({reducedMotion:'reduce'});
  await page.setContent(`<!doctype html><body style="margin:0"><main class="cr-room ct-active">
    <header class="cr-top">聊天</header><section class="cr-list">
    <div class="cr-row cr-their" style="display:flex;max-width:84%;gap:8px">
    <span style="flex:none;width:40px"></span>
    <div class="cr-col" style="display:flex;align-items:start;flex-direction:column;min-width:0">
    <button class="xp-bub">${'很長的文字'.repeat(12)+'X'.repeat(180)}</button>
    <button class="xp-pic"><img width="600" alt="測試圖"></button>
    <span class="xp-vrow"><button class="xp-voice" style="width:260px">播放語音 0:38</button></span>
    <button class="xp-card"><span class="xp-ctx">待辦事項 · 明天一起讀書</span></button>
    </div></div></section></main>`);
  for(const name of ['chat-styles.css','chat-plus.css',...LOOKS]) await page.addStyleTag({path:asset(name)});
  await page.evaluate(async()=>{
    const img=document.querySelector('img');
    img.src=document.createElement('canvas').toDataURL();
    await img.decode();
    const sent=document.querySelector('.cr-row').cloneNode(true);
    sent.classList.replace('cr-their','cr-mine');
    document.querySelector('.cr-list').append(sent);
    await sent.querySelector('img').decode();
  });
  for(const width of [320,390,768]) {
    await page.setViewportSize({width,height:844});
    for(const theme of THEMES) for(const night of [false,true]) {
      const errors=await page.evaluate(([theme,night])=>{
        document.documentElement.classList.toggle('wk-night',night);
        document.querySelector('main').className='cr-room ct-active ct-'+theme;
        const errors=[];
        const lum=rgb=>rgb.match(/\d+/g).slice(0,3).map(n=>n/255).map(n=>n<=.04045?n/12.92:((n+.055)/1.055)**2.4).reduce((a,v,i)=>a+v*[.2126,.7152,.0722][i],0);

        for(const button of document.querySelectorAll('button,img')){
          const edge=button.closest('.cr-row').getBoundingClientRect().right;
          const rect=button.getBoundingClientRect();
          if (!rect.width || !rect.height || rect.right>edge+1 || button.scrollWidth>button.clientWidth+1) errors.push(button.className||'image');
          if(button.matches('.xp-bub,.xp-voice')){
            const style=getComputedStyle(button);
            const a=lum(style.color),b=lum(style.backgroundColor);
            if ((Math.max(a,b)+.05)/(Math.min(a,b)+.05)<4.5) errors.push('contrast');
          }
        }
        if(getComputedStyle(document.querySelector('.cr-top')).animationName!=='none') errors.push('motion');
        return errors;
      },[theme,night]);
      assert.deepEqual(errors,[],theme+(night?' 夜 ':' 日 ')+width+' '+errors.join(','));
      console.log('✓',theme,night?'夜':'日',width);
    }
  }
  /* 紅包、轉帳：預設卡面跟著主題、字看得清楚；使用者自己挑的卡面原封不動 */
  await page.setContent(`<!doctype html><body><main class="cr-room"><section class="cr-list"><div class="in"><span class="sf">雪</span><span><span><span aria-hidden="true"></span>
    <button class="mcard" data-k="rp" style="background: linear-gradient(135deg, rgb(251, 123, 92), rgb(232, 80, 62)); color: #fff"><span></span><b>紅包</b><span>領取</span></button></span></span></div>
    <button class="mcard" data-k="tf" style="background: linear-gradient(135deg, rgb(248, 176, 103), rgb(238, 148, 64)); color: #fff"><span></span><b>轉帳</b><span>領取</span></button>
    <button class="mcard" data-k="own" style="background: rgb(12, 90, 60); color: rgb(250, 240, 200); box-shadow: rgb(1, 2, 3) 0px 0px 4px 0px"><span></span><b>自己挑的</b><span>領取</span></button></section></main>`);
  for (const name of LOOKS) await page.addStyleTag({path:asset(name)});
  for (const theme of THEMES) for (const night of [false,true]) {
    const got=await page.evaluate(([theme,night])=>{
      document.documentElement.classList.toggle('wk-night',night);
      document.querySelector('main').className='cr-room ct-active ct-'+theme;
      const cv=document.createElement('canvas').getContext('2d');
      const lum=c=>{cv.fillStyle=c;cv.fillRect(0,0,1,1);return [...cv.getImageData(0,0,1,1).data].slice(0,3).map(v=>v/255).map(v=>v<=.04045?v/12.92:((v+.055)/1.055)**2.4).reduce((a,v,i)=>a+v*[.2126,.7152,.0722][i],0)};
      return Object.fromEntries([...document.querySelectorAll('.mcard')].map(e=>{const c=getComputedStyle(e),a=lum(c.color),b=lum(c.backgroundColor);return [e.dataset.k,{k:(Math.max(a,b)+.05)/(Math.min(a,b)+.05),bg:c.backgroundColor,ink:c.color,sh:c.boxShadow}]}));
    },[theme,night]);
    for (const k of ['rp','tf']) assert.ok(got[k].bg!=='rgba(0, 0, 0, 0)' && got[k].k>=4.5,theme+(night?' 夜 ':' 日 ')+k+' '+JSON.stringify(got[k]));
    assert.notEqual(got.rp.bg,got.tf.bg,theme+' 紅包和轉帳要分得出來');
    assert.deepEqual([got.own.bg,got.own.ink,got.own.sh],['rgb(12, 90, 60)','rgb(250, 240, 200)','rgb(1, 2, 3) 0px 0px 4px 0px'],theme+' 使用者挑的卡面被蓋掉');
    console.log('✓ 紅包轉帳',theme,night?'夜':'日');
  }
  await page.setContent('<!doctype html><main class="call"><div class="top"><h2>來電</h2></div><div class="ctrls"><div class="typebox"><input></div><div class="row3"><button class="cbtn"><span class="c red"></span>掛斷</button><button class="cbtn"><span class="c green"></span>接聽</button></div></div></main>');
  for (const name of LOOKS) await page.addStyleTag({path:asset(name)});
  await page.addStyleTag({path:asset('../index.app.css')});
  await page.setViewportSize({width:320,height:680});
  for (const theme of THEMES) for(const night of [false,true]) {
    const state=await page.evaluate(([theme,night])=>{
      document.documentElement.classList.toggle('wk-night',night);
      const call=document.querySelector('.call');
      call.className='call ct-active ct-'+theme;
      const style=q=>getComputedStyle(call.querySelector(q));
      return [style('.red').backgroundColor,style('.green').backgroundColor,
        style('input').color===style('.top').color,call.querySelector('.ctrls').scrollWidth<=320];
    },[theme,night]);
    assert.deepEqual(state,['rgb(229, 72, 77)','rgb(48, 164, 108)',true,true],theme);
    console.log('✓ 通話控制',theme,night?'夜':'日');
  }
} finally { await browser.close(); }
