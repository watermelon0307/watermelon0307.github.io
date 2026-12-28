// 只給離線清單、必要的字體與授權，不會把本機帳本、開發環境或測試資料打包。
import {existsSync,readFileSync,lstatSync,readdirSync,realpathSync,writeFileSync} from 'node:fs';
import {dirname,join,relative,resolve,sep,posix} from 'node:path';
import {fileURLToPath} from 'node:url';
import {createHash} from 'node:crypto';
import {printPack} from './print-pack.mjs';
import {createRequire} from 'node:module';
const {zipSync}=createRequire(import.meta.url)('../../vendor/fflate/fflate.umd.js');

const here=dirname(fileURLToPath(import.meta.url)),root=realpathSync(resolve(here,'../..'));
const output=process.argv[2]&&resolve(process.argv[2]);
if(!output||!output.endsWith('.zip')||existsSync(output)||!relative(root,output).startsWith('..'+sep)){
  throw Error('請指定儲存庫外尚未使用的 .zip 路徑。');
}
const sha=data=>createHash('sha256').update(data).digest('hex');
const files={},manifest={};
const load=name=>{
  const path=join(root,...name.split('/'));
  if(!name.split('/').every(p=>/^[\w-][\w.-]*$/.test(p))||realpathSync(path)!==path||!lstatSync(path).isFile())throw Error(name);
  return readFileSync(path);
};
const pack=(name,data=load(name))=>{
  // 圖與字體已有壓縮，避免再次壓縮。
  files['CHEESE-MONEY/'+name]=[data,{level:/\.(?:webp|png|woff2|bcmap|gz)$/.test(name)?0:6}];
};
const add=(name,expected,data=load(name))=>{
  const hash=sha(data);
  if(expected&&hash.slice(0,10)!==expected)throw Error(name+' 已變更，請重新產生離線清單。');
  manifest[name]=hash;
  pack(name,data);
};
const src=load('chizu/files.js').toString();
const {v,list,packs,reader,entryHeads}=JSON.parse(src.slice(src.indexOf('self.FILES = ')+13).trim().replace(/;$/,''));
if(!entryHeads||sha(JSON.stringify({list,reader,entryHeads})+load('chizu/sw.js')).slice(0,12)!==v)throw Error('請重新產生離線清單。');
const textPath=process.env.CHIZU_TESS_FILES;
const bundled=!!textPath||process.argv.includes('--with-text');
const withText=html=>html.replace('<html ','<html data-bundled-text ');
for(const key of Object.keys(list).sort()){
  const name=posix.normalize('chizu/'+key);
  if(!/^(?:chizu\/|vendor\/(?:fflate|three|pdfjs|qrcode-generator)\/|yw-(?:idn|hans)\.js$)/.test(name))throw Error(key);
  if(bundled&&['index.html','money.html'].includes(key)){
    const source=load(name);
    if(sha(source).slice(0,10)!==list[key])throw Error('請重新產生離線清單。');
    // 修復入口也要保留隨身版的讀字功能，並與壓縮檔內的 HTML 完全一致。
    const data=Buffer.from(withText(source.toString()));
    entryHeads[key]=withText(entryHeads[key]);
    add(name,null,data);
    list[key]=manifest[name].slice(0,10);
  }else add(name,list[key]);
}
function extra(path,match){
  for (const e of readdirSync(join(root,path),{withFileTypes:true}).sort((a,b)=>a.name<b.name?-1:1)){
    const name=path+'/'+e.name;
    if(e.isDirectory())extra(name,match);
    else if(match.test(e.name))add(name);
  }
}
extra('chizu/fonts',/\.woff2$/);
extra('chizu/vendor/licenses',/\.txt$/);
add('chizu/sw.js');
if(bundled){
  // 使用與 native/scripts/copy-web.mjs 相同的六個程式與模型檔，連同兩份授權。
  // 不把原生套件的其餘資源、應用設定或安裝目錄的其他檔案帶入網頁。
  pack('chizu/vendor/tesseract/NOTICE.txt',readFileSync(join(here,'portable/text-license.txt')));
  const hashes=JSON.parse(readFileSync(join(here,'portable/text-files.json'),'utf8'));
  const embedded=textPath?null:printPack().assets;
  for(const [key,[size,expected]] of Object.entries(hashes)){
    const data=embedded?embedded[key]:readFileSync(join(textPath,...key.split('/')));
    if(data.length!==size||sha(data)!==expected)throw Error('請使用與 native/package-lock.json 相符的辨識檔 '+key);
    const path='vendor/tesseract/'+key;
    if(key.startsWith('LICENSE-'))pack('chizu/'+path,data);
    else{
      add('chizu/'+path,null,data);
      list[path]=expected.slice(0,10);
    }
  }
}
// 只保留分組索引。隨身版由啟動器用已核對的原檔在記憶體組包，
// 同一份程式不用在 ZIP 裡放兩次，也不需要連上部署網站。
const paths=Object.keys(list).map(key=>posix.normalize('chizu/'+key));
const groups=packs.map(({name,files})=>[name,files.map(([i])=>[i,paths[i]])]);
const version=sha(JSON.stringify({list,entryHeads})+load('chizu/sw.js')).slice(0,12);
const generated=src.slice(0,src.indexOf('self.FILES = '))+'self.FILES = '+JSON.stringify({v:version,list,entryHeads}).replaceAll('<','\\u003c')+';\n';
add('chizu/files.js',null,Buffer.from(generated));
if(bundled)console.log('含本機繁中、英文讀字 · 離線版本',version);
for(const lib of ['fflate','pdfjs','pdfjs/cmaps','three'])pack('vendor/'+lib+'/LICENSE');
for(const key of ['MONEY','DEV'])pack('chizu/'+key+'.md');
for(const f of ['start.mjs','README.md'])pack(f,readFileSync(join(here,'portable',f)));
pack('app-files.json',Buffer.from(JSON.stringify({files:manifest,groups})));
const archive=zipSync(files,{mtime:new Date(2026,11,27)});
writeFileSync(output,archive,{flag:'wx'});
console.log('起司錢包',version,'·',Object.keys(files).length,'個檔案 ·',archive.length,'位元組');
console.log('SHA-256',sha(archive));
