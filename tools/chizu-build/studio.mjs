// 產生可直接用瀏覽器開啟的單檔工坊。與起司錢包共用取景、材質、模型及輸出。
// 白名單只有組裝立體卡面必用的純模組，完全不引入帳本與連線程式。
import {createHash} from 'node:crypto';
import {offlineTC} from './offline-fonts.mjs';
import {fileURLToPath} from 'node:url';
import {dirname,join,relative,resolve,sep,isAbsolute} from 'node:path';
import {readFileSync,realpathSync,writeFileSync} from 'node:fs';

const here=dirname(fileURLToPath(import.meta.url)),root=realpathSync(resolve(here,'../..'));
const target=process.argv[2]&&resolve(process.argv[2]);
const dest=target&&relative(root,realpathSync(dirname(target)));
if(!target?.endsWith('.html')||!dest||isAbsolute(dest)||!(dest==='..'||dest.startsWith('..'+sep))){
  throw Error('請指定儲存庫外尚未使用的 .html 路徑。');
}
const ledger=join(root,'chizu/modules/ledger');
const studio=join(here,'studio');
const text=(dir,path)=>readFileSync(join(dir,path),'utf8').replaceAll('\r\n','\n');
const tiles=['covers','chizu-cards'].map(name=>'data:image/webp;base64,'+
  readFileSync(join(ledger,name+'.webp')).toString('base64'));
const deps=['frame','history','image','solid','print','glb','mesh','stage'].map(name=>'./card-'+name+'.mjs');
const sources=[
  ['../../../vendor/three/three.min.js',text(root,'vendor/three/three.min.js')],
  ['../../core/ui.mjs','export const reduced={peek:()=>matchMedia("(prefers-reduced-motion: reduce)").matches};']
];
for(const path of deps){
  let code=text(ledger,path);
  if(path==='./card-print.mjs'){
    const url="new URL(look.art>=4?'./chizu-cards.webp':'./covers.webp',import.meta.url).href";
    if(!code.includes(url))throw Error('請更新單檔工坊的插畫路徑。');
    code=code.replace(url,'artFiles[look.art>=4?1:0]')+'\nexport const artFiles='+JSON.stringify(tiles)+';';
  }
  const imports=[...code.matchAll(/(?:\bfrom\s*|import\(\s*)['"](.+?)['"]/g)].map(r=>r[1]);
  if(imports.some(dep=>!sources.some(([prior])=>dep===prior)))throw Error('單檔工坊缺少 '+path+' 的依賴');
  sources.push([path,code,imports]);
}
const data=JSON.stringify({sources,notice:text(root,'vendor/three/LICENSE')}).replaceAll('<','\\u003c');
const js=text(studio,'main.mjs');
const template=text(studio,'index.html');
const font=offlineTC([template,js,...sources.slice(2).map(([,code])=>code)].join('\n'));
const css=font+text(ledger,'card-model.css')+'\n'+text(studio,'style.css');
const sha=s=>createHash('sha256').update(s);
const html=template.replaceAll('__SCRIPT_HASH__',sha(js).digest('base64'))
  .replace('/*STYLES*/',()=>css).replace('/*MATERIALS*/',()=>data).replace('/*SCRIPT*/',()=>js);
if(html.includes('/*MATERIALS*/')||html.includes('/*SCRIPT*/')||/<\/script/i.test(js))throw Error('單檔工坊合併失敗。');
writeFileSync(target,html,{flag:'wx'});
console.log('起司卡片工坊 ·',Buffer.byteLength(html),'位元組 · SHA-256',sha(html).digest('hex'));
