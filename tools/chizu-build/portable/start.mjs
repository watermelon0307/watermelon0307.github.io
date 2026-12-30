// 此目錄為解壓後的獨立程式，不需要 npm install。使用 node start.mjs 啟動。
import {createServer} from 'node:http';
import {createHash} from 'node:crypto';
import {readFileSync,lstatSync,realpathSync} from 'node:fs';
import {dirname,join,extname} from 'node:path';
import {fileURLToPath} from 'node:url';
import {gzipSync} from 'node:zlib';

const root=realpathSync(dirname(fileURLToPath(import.meta.url)));
const files=new Map();
const mime={
  '.js':'text/javascript; charset=utf-8','.mjs':'text/javascript; charset=utf-8',
  '.css':'text/css; charset=utf-8','.html':'text/html; charset=utf-8',
  '.txt':'text/plain; charset=utf-8','.png':'image/png','.webp':'image/webp',
  '.svg':'image/svg+xml','.webmanifest':'application/manifest+json',
  '.gz':'application/octet-stream','.json':'application/json','.woff2':'font/woff2','.bcmap':'application/octet-stream'
};
const sha=data=>createHash('sha256').update(data).digest('hex');
function load(){
  const {files:manifest,groups}=JSON.parse(readFileSync(join(root,'app-files.json'),'utf8'));
  for(const [path,expected] of Object.entries(manifest)){
    const parts=path.split('/');
    if(!/^(?:chizu\/|vendor\/|yw-(?:idn|hans)\.js$)/.test(path)||!parts.every(part=>/^[\w-][\w.-]*$/.test(part)))throw Error();
    const f=join(root,...parts);
    if(realpathSync(f)!==f||!lstatSync(f).isFile())throw Error();
    const data=readFileSync(f);
    const hash=sha(data);
    if(hash!==expected)throw Error();
    files.set('/'+path,{data,type:mime[extname(path)]||'text/plain; charset=utf-8',etag:'"'+hash+'"'});
  }
  if(!files.has('/chizu/money.html'))throw Error();
  const seen=new Set();
  const packs=groups.map(([name,items])=>{
    const path='/deploy/chizu/'+name+'.bin';
    if(!/^[a-z0-9-]+$/.test(name)||files.has(path))throw Error();
    const members=[];
    const chunks=items.map(([index,key])=>{
      // 只能組合剛剛讀進記憶體的程式檔案，不能依分組資料去讀磁碟。
      const file=files.get('/'+key);
      if(!file||!Object.hasOwn(manifest,key)||seen.has(key)||!Number.isSafeInteger(index)||index<0)throw Error();
      seen.add(key);
      members.push([index,file.data.length]);
      return file.data;
    });
    const data=gzipSync(Buffer.concat(chunks),{level:1}),hash=sha(data);
    files.set(path,{data,type:'application/octet-stream',etag:'"'+hash+'"'});
    return {name,hash,bytes:data.length,files:members};
  });
  const script=files.get('/chizu/files.js');
  script.data=Buffer.concat([script.data,Buffer.from('self.FILES.packs = '+JSON.stringify(packs)+';\n')]);
  script.etag='"'+sha(script.data)+'"';
}
try{load();}
catch{
  console.error('讀不到完整的起司錢包。請先解壓縮所有檔案，再從同一資料夾執行 node start.mjs。');
  process.exit(1);
}
const host='127.0.0.1',port=Number(process.argv[2]??43717);
if(!Number.isInteger(port)||port<0||port>65535){
  console.error('請輸入有效的連接埠，或只執行 node start.mjs。');
  process.exit(1);
}
const wallet='/chizu/money.html?sw#/ledger';
let local;
const app=createServer((req,res)=>{
  const end=status=>{res.writeHead(status);res.end();};
  if(req.headers.host!==local)return end(403);
  if(!['GET','HEAD'].includes(req.method))return end(405);
  const path=req.url.split('?')[0];
  res.setHeader('Referrer-Policy','no-referrer');
  res.setHeader('X-Content-Type-Options','nosniff');
  res.setHeader('Cross-Origin-Resource-Policy','same-origin');
  res.setHeader('X-Frame-Options','SAMEORIGIN');
  res.setHeader('Cache-Control','no-cache');
  if(path==='/'||path==='/chizu'){
    res.setHeader('Location',path==='/'?wallet:'/chizu/');
    return end(302);
  }
  const file=files.get(path==='/chizu/'?path+'index.html':path);
  if(!file)return end(404);
  if(path==='/chizu/vendor/tesseract/worker.min.js'){
    res.setHeader('Content-Security-Policy',"default-src 'none'; script-src 'self' 'wasm-unsafe-eval'; connect-src 'self' data: blob:");
  }
  res.setHeader('ETag',file.etag);
  if(req.headers['if-none-match']===file.etag)return end(304);
  res.writeHead(200,{'Content-Type':file.type,'Content-Length':file.data.length});
  res.end(req.method==='HEAD'?undefined:file.data);
});
app.on('error',e=>{
  console.error(e.code==='EADDRINUSE'?'啟動失敗。連接埠已被使用，請先關閉使用同一連接埠的程式。':'無法啟動，請確認本機可以使用這個連接埠。');
  process.exitCode=1;
});
app.listen(port,host,()=>{
  local=host+':'+app.address().port;
  console.log('小金庫   http://'+local+wallet);
  console.log('芝芝     http://'+local+'/chizu/?sw#/today');
  console.log('影像工具 http://'+local+'/chizu/?sw#/scan');
  console.log('長圖拼接 http://'+local+'/chizu/?sw#/scan?tool=stitch');
  console.log('資料保存在這個瀏覽器。關閉此視窗前請先儲存。按 Ctrl+C 結束。');
});
