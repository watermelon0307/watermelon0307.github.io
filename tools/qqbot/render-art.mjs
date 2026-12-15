// Build-time HTML → PNG. Render only public artwork here; no QQ identifiers in CDN assets.
import {createRequire} from 'node:module';
import {existsSync,readFileSync,mkdirSync} from 'node:fs';
import {fileURLToPath} from 'node:url';
import {angelThemes} from './panels.mjs';
const {chromium}=createRequire(import.meta.url)(process.env.PLAYWRIGHT_MODULE||'playwright');
const root=fileURLToPath(new URL('../../qqbot/angel/',import.meta.url));
mkdirSync(root,{recursive:true});
const browser=await chromium.launch({executablePath:process.env.CHROMIUM_PATH||(existsSync('/usr/bin/chromium')?'/usr/bin/chromium':undefined)});
const page=await browser.newPage({viewport:{width:1200,height:480},deviceScaleFactor:1});
const emblem='<svg width="84" height="60" viewBox="0 0 84 60"><path fill="currentColor" d="M42 2Q46 26 61 28Q46 30 42 55Q38 30 23 28Q38 26 42 2ZM33 18Q17 16 1 5Q3 18 24 23ZM51 18Q67 16 83 5Q81 18 60 23ZM27 34L9 25Q12 37 33 40ZM57 34L75 25Q72 37 51 40Z"/></svg>';
try{
for(const [id,label,accent,bg,ink,serial] of angelThemes){
  const dark=['stars','gothic'].includes(id);
  const sheet={rabbit:'left top',gothic:'right top',stars:'left bottom',sakura:'right bottom',paper:'right bottom'}[id];
  const file=fileURLToPath(new URL('./art/'+(sheet?'season':'angel')+'.png',import.meta.url));
  for(const kind of ['welcome','hub']){
    const welcome=kind==='welcome';
    const css=`
    *{box-sizing:border-box}body{margin:0;color:${ink};font-family:"Noto Sans CJK TC",sans-serif;background:${bg};overflow:hidden}
    .art,.mist{position:absolute;inset:0}
    .art{background:url("data:image/png;base64,${readFileSync(file).toString("base64")}") ${sheet||'center'} / ${sheet?'200% auto':'cover'} no-repeat;transform:scale(1.012);filter:${id==='silver'?'grayscale(88%) contrast(1.18)':id==='paper'?'sepia(62%) saturate(.8)':'none'}}
    .mist{background:linear-gradient(90deg,${bg}f8,${bg}d9 26%,${bg}00 54%)}
    .frame{position:absolute;inset:14px;border:2px solid #ffffff8a;border-radius:23px}
    main{position:absolute;left:65px;top:53px}
    header,footer{display:flex;align-items:center;gap:18px}header{font:700 25px Arial;letter-spacing:5px}
    header svg{width:62px;height:48px;color:${dark?accent:ink}}
    header i{width:3px;height:23px;background:currentColor;opacity:.3}
    h1{margin:43px 0 16px;font-weight:900;font-size:${welcome?'78px':'85px'};letter-spacing:3px;line-height:1.2}
    h2{font:700 24px Arial;letter-spacing:5.5px;margin:0;opacity:.86}
    footer{margin-top:71px;font:700 18px Arial;letter-spacing:4px}
    footer i{display:inline-block;width:104px;height:2px;background:currentColor;opacity:.42}
    .sig{position:absolute;bottom:38px;right:43px;display:flex;gap:7px}
    .sig i{width:8px;height:24px;transform:skew(-25deg);background:white;box-shadow:0 0 8px ${accent}}
    .sig i:first-child{opacity:.5}.sig i:last-child{opacity:.75}
    .ring{position:absolute;left:-120px;top:-220px;width:780px;height:780px;border:2px solid #fff6;border-radius:50%;box-shadow:0 0 0 28px #fff1}
    .star{width:39px;height:51px;position:absolute;top:84px;left:513px;background:${dark?accent:'#fff'};clip-path:polygon(50% 0,62% 40%,100% 50%,62% 60%,50% 100%,38% 60%,0 50%,38% 40%)}
    `;
    await page.setContent(`<!doctype html><meta charset="utf-8"><style>${css}</style><div class="art"></div><div class="mist"></div><div class="ring"></div><div class="frame"></div><span class="star"></span><main><header>${emblem} ANGEL.NET <i></i> 餘溫</header><h1>${welcome?'初次見面':'餘溫時光'}</h1><h2>${welcome?'WELCOME TO ANGEL.NET':'ANGEL TERMINAL'}</h2><footer>WARMTH <i></i> ${serial}</footer></main><div class="sig"><i></i><i></i><i></i></div>`);
    await page.evaluate(async()=>{const image=new Image();image.src=getComputedStyle(document.querySelector(".art")).backgroundImage.slice(5,-2);await image.decode();await document.fonts.ready});
    await page.screenshot({path:root+id+'-'+kind+'.png'});
  }
}
}finally{await browser.close()}
