// 首次安裝時合併會分成上千個請求的小檔。除小型共用腳本外皆為標準 gzip，
// 邊界用清單的索引和原始位元組數表示，網址、內容、個別檔案的版本都沿用原本的清單。
import {createHash} from 'node:crypto';
import {existsSync, mkdirSync, readFileSync, writeFileSync} from 'node:fs';
import {createRequire} from 'node:module';
import {join} from 'node:path';
const {gzipSync}=createRequire(import.meta.url)('../../vendor/fflate/fflate.umd.js');

function group(file) {
  if (file === '../yw-idn.js' || file === '../yw-hans.js') return 'shared-js';
  if (/^icons\/[\w-]+\.png$/.test(file)) return 'app-icons';
  if (/^\.\.\/vendor\/pdfjs\/cmaps\/[\w.-]+\.bcmap$/.test(file)) return 'pdf-maps';
  if (file.startsWith('../') || !/\.(?:mjs|css)$/.test(file)) return null;
  const [base,section]=file.split('/');
  if (base==='modules') {
    if (section==='ledger') return 'wallet';
    if (section==='index.mjs') return 'shell';
    return section<'g'?'apps-a':section<'p'?'apps-g':'apps-p';
  }
  if (['core','shell','vendor','css','fonts','ai'].includes(base)) return 'shell';
  if (base==='lang') return 'languages';
  return base<'f'?'editors':'tools';
}

export function makePacks(dir,list,check,extraFonts) {
  const output=join(dir,'../deploy/chizu');
  const entries=new Map();
  Object.keys(list).forEach((file,index)=>{
    const name=extraFonts.has(file)?'wallet-fonts':group(file);
    if (!name) return;
    if (!entries.has(name)) entries.set(name,[]);
    entries.get(name).push({ index, data:readFileSync(join(dir,file)) });
  });
  const order=['shell','wallet',...Array.from(entries.keys()).filter(name=>!['shell','wallet'].includes(name)).sort()];
  if (!check) mkdirSync(output,{recursive:true});
  return order.map(name=>{
    const members=entries.get(name);
    // PNG 和 WOFF2 已經壓縮過，用 gzip 的儲存模式，方便離線安裝沿用同一套驗證流程。
    const level=name==='app-icons'||name==='wallet-fonts'?0:6;
    // 主站可單獨發版。這兩個共用腳本也要能在沒有 gzip 解壓器的裝置上還原。
    const raw=name==='shared-js';
    const data=Buffer.concat(members.map(m=>m.data));
    const packed=raw?data:gzipSync(data,{level,mtime:0});
    const hash=createHash('sha256').update(packed).digest('hex');
    const path=join(output,name+'.bin');
    if (!existsSync(path)||!readFileSync(path).equals(packed)) {
      if (check) throw Error('離線分包 '+name+' 過期了，請執行 node tools/chizu-build/files.mjs');
      writeFileSync(path,packed);
    }
    return {name,hash,bytes:packed.length,...(raw && {raw}),files:members.map(m=>[m.index,m.data.length])};
  });
}
