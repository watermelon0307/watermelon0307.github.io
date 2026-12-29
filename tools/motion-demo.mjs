// Build a local, single-file copy of the motion center. The standalone host
// only supplies feedback and settings. No shell, account or chat is loaded.
import {readFile,writeFile} from 'node:fs/promises';
import {resolve} from 'node:path';

const output=resolve(process.argv[2] || 'WARMTH-Motion.html');
const asset=(name,format='utf8')=>readFile(new URL('../os/'+name,import.meta.url),format);
const [page,styles,font,license,latin,latinLicense,kit,blue,fluid,engine,center]=await Promise.all([
  asset('Motion.html'),asset('motion-center.css'),asset('fonts/jost-500.woff2','base64'),
  asset('fonts/OFL-Jost.txt'),asset('fonts/cormorant-garamond-400.woff2','base64'),
  asset('fonts/OFL-CormorantGaramond.txt'),asset('skin/kit.css'),asset('skin/dream-abyss.css'),
  asset('fluid.js'),asset('motion-engine.js'),asset('motion-center.js')
]);
// Take only the shell's base and default blue palettes for day/night.
// Keep the desktop styling, account data and other app rules out of the demo.
const tokens=[
  [kit,'html.wk'],[kit,'html.wk.wk-night'],
  [blue,'html.wk[data-dmat="abyss"]:not(.wk-night)'],[blue,'html.wk[data-dmat="abyss"].wk-night']
].map(([sheet,selector])=>{
  const rule=Array.from(sheet.matchAll(/^([^{}\n]+)\{([^{}]*)\}/gm))
    .find(([,name])=>name.trim()===selector)?.[2];
  if (!rule?.includes('--wk-acc:')) throw Error('Missing palette for '+selector);
  return selector+' {'+rule+'\n}';
}).join('\n');
const inline=styles.replace('url(fonts/jost-500.woff2)','url(data:font/woff2;base64,'+font+')');
const host=`
  const prefix='warmth.demo.v1.', memory=new Map();
  let store;
  try {
    store=window.localStorage;
    store.setItem(prefix+'check','1');
    store.removeItem(prefix+'check');
  } catch { store=null; }
  const localStorage={
    getItem:k=>store?store.getItem(prefix+k):memory.get(k)??null,
    setItem:(k,v)=>store?store.setItem(prefix+k,v):memory.set(k,String(v)),
    removeItem:k=>store?store.removeItem(prefix+k):memory.delete(k)
  };
  const key='warmth.settings';
  window.YWPreferences={
    read(){try {return JSON.parse(localStorage.getItem(key)) || {};} catch {return {};}},
    low(){return false;},
    save(patch){try {localStorage.setItem(key,JSON.stringify({...this.read(),...patch}));return true;}catch{return false;}}
  };
  const dark=matchMedia('(prefers-color-scheme:dark)');
  function theme(){document.documentElement.classList.toggle('wk-night',dark.matches);}
  theme();
  dark.addEventListener?.('change',theme);
  let flash;
  window.WOS={
    back(){history.back();},
    toast(message){
      const toast=document.querySelector('#demo-toast');
      toast.textContent=message;toast.hidden=false;
      clearTimeout(flash);
      flash=setTimeout(()=>toast.hidden=true,2500);
    }
  };
  if (!store) {
    document.documentElement.classList.add('temporary');
    WOS.toast('設定只會保留到關閉這個頁面');
  }
`;
const html=page
  .replace('<html lang="zh-Hant">','<html lang="zh-Hant" class="wk" data-dmat="abyss">')
  .replace(/<script src="[^"]+"[^>]*><\/script>\n/g,'')
  .replace('<link rel="stylesheet" href="bridge.css">',`<meta http-equiv="Content-Security-Policy" content="default-src 'none'; font-src data:; style-src 'unsafe-inline'; script-src 'unsafe-inline'; img-src data:">`)
  .replace('<link rel="stylesheet" href="motion-center.css">',`<style>
    @font-face{font-family:WarmthLatin;src:url(data:font/woff2;base64,${latin});font-display:swap}
    ${tokens}
    html,body{height:100%;margin:0;overflow:hidden}
    #motion #back,.temporary #motion .status{display:none}
    /* As in bridge.js, drag surfaces own their transform during a gesture. */
    #motion button:not([data-no-press],[data-no-press] *){transition:scale var(--wm-press) var(--wm-ease)}
    html:not([data-motion-still]) #motion button:not([data-no-press],[data-no-press] *):active{scale:.965}
    #demo-toast{position:fixed;bottom:24px;left:50%;translate:-50% 0;width:max-content;max-width:82%;background:var(--wk-ink);color:var(--wk-bg1);padding:12px 18px;border-radius:16px;font:14px/1.5 system-ui;z-index:10}
    ${inline}
  </style>`)
  .replace('</body>',()=>`<div role="status" id="demo-toast" hidden></div>
<script type="text/plain" id="cormorant-license">${latinLicense}</script>
<script type="text/plain" id="jost-license">${license}</script>
<script>
(() => {
${host}
${fluid}
${engine}
${center}
})();
</script>
</body>`);
if (/<(?:script|link) [^>]*(?:src|href)=/.test(html)) throw Error('Offline build contains an external resource');
await writeFile(output,html);
console.log('Wrote',output,Buffer.byteLength(html),'bytes');
