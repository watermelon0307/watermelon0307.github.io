// 網頁版可選的本機讀字。只從已核對過的原生版資源建立，日常建置不依賴 node_modules。
import {createHash} from 'node:crypto';
import {mkdirSync,readFileSync,writeFileSync} from 'node:fs';
import {createRequire} from 'node:module';
import {join,resolve} from 'node:path';
import {fileURLToPath} from 'node:url';
import {gunzipSync} from 'node:zlib';

const {gzipSync}=createRequire(import.meta.url)('../../vendor/fflate/fflate.umd.js');
const out=fileURLToPath(new URL('../../deploy/chizu/print/',import.meta.url));
const pin=JSON.parse(readFileSync(new URL('./portable/text-files.json',import.meta.url),'utf8'));
const notice=readFileSync(new URL('./portable/text-license.txt',import.meta.url));
const digest=data=>createHash('sha256').update(data).digest('hex');
const code=Object.keys(pin).filter(key=>!key.startsWith('LICENSE-'));
const check=(key,data)=>{
  const [size,hash]=pin[key];
  if(data.length!==size||digest(data)!==hash)throw Error('本機讀字版本不符，請核對 native/package-lock.json 和 '+key);
  return data;
};

function build(source){
  const files=Object.fromEntries(Object.keys(pin).map(key=>[key,check(key,readFileSync(join(source,key)))]));
  mkdirSync(out,{recursive:true});
  for(const [key,data] of Object.entries(files))if(!code.includes(key))writeFileSync(join(out,key),data);
  writeFileSync(join(out,'NOTICE.txt'),notice);
  writeFileSync(join(out,'reader.bin'),gzipSync(Buffer.concat(code.map(key=>files[key])),{level:9,mtime:0}));
}

export function printPack(){
  const pack=readFileSync(join(out,'reader.bin'));
  const length=code.reduce((n,key)=>n+pin[key][0],0);
  const data=gunzipSync(pack,{maxOutputLength:length});
  if(data.length!==length||!readFileSync(join(out,'NOTICE.txt')).equals(notice))throw Error('請重新產生本機讀字包。');
  const assets={};
  let offset=0;
  for(const [key,[size]] of Object.entries(pin)){
    if(code.includes(key)){
      assets[key]=check(key,data.subarray(offset,offset+size));
      offset+=size;
    }else assets[key]=check(key,readFileSync(join(out,key)));
  }
  const files=code.map(key=>[key,pin[key][0]]);
  return {assets,descriptor:{name:'print/reader',bytes:pack.length,hash:digest(pack),files}};
}

if(process.argv[1]&&resolve(process.argv[1])===fileURLToPath(import.meta.url)){
  const source=process.argv[2];
  if(source&&source!=='--check')build(source);
  const {descriptor}=printPack();
  console.log('繁中與英文讀字',descriptor.bytes,'位元組',descriptor.hash);
}
