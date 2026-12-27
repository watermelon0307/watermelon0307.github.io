// 共同帳本不放私人帳戶或照片。密碼沿用同步的 Web Crypto 封裝，只在這次操作使用。
// 不壓縮，匯入和解密後的大小有相同上限。透過檔頭判別，即使裝置改了副檔名也能讀。
import {keyFrom,lock,unlock,isLocked} from '../sync/pack.mjs';

const enc=new TextEncoder(),head=enc.encode('CBOOK1\n'),cap=24*1024*1024;
const invalid=()=>{throw Error('這不是共同帳本的檔案');};
function checkSize(size){
  if(size>cap)throw Error('交換檔過大，請先分成較小的帳本。');
}
function cryptoReady(){
  if(!globalThis.crypto?.subtle)throw Error('請使用支援加密的安全連線。');
}

export async function makeBookFile(data,date,{format,pass='',repeat=''}={}){
  if(!['sealed','json'].includes(format)||data?.app!=='chizu-ledger'||data.v!==1)invalid();
  if(data.list.length>20000||data.gone.length>20000||data.book.members.length>40)
    throw Error('這份帳本太大，請先分成較小的帳本。');
  const raw=enc.encode(JSON.stringify(data));
  checkSize(raw.length);
  const name='共同帳本-'+date;
  if(format==='json')return new File([raw],name+'.json',{type:'application/json'});
  cryptoReady();
  if([...pass.normalize('NFKC').trim()].length<8)throw Error('檔案密碼至少 8 個字。');
  if(pass!==repeat)throw Error('兩次輸入的密碼不同。');
  const salt=crypto.getRandomValues(new Uint8Array(16)),key=await keyFrom(pass,salt);
  const body=await lock(raw,key);
  return new File([head,salt,body],name+'.cbook',{type:'application/octet-stream'});
}

function parse(bytes){
  checkSize(bytes.length);
  try{
    const j=JSON.parse(new TextDecoder('utf-8',{fatal:true}).decode(bytes));
    if(j?.app==='chizu-ledger'&&(j.v===1||j.v==null))return j;
  }catch{}
  invalid();
}

export async function loadBookFile(file){
  // 16 位元組隨機鹽 + 3 位元組同步檔頭 + 12 位元組 IV + 16 位元組驗證標記。
  checkSize(file.size-head.length-47);
  const bytes=new Uint8Array(await file.arrayBuffer());
  if(!head.every((v,i)=>v===bytes[i])){
    if(/\.cbook$/i.test(file.name))invalid();
    return {value:parse(bytes)};
  }
  cryptoReady();
  const salt=bytes.slice(head.length,head.length+16),body=bytes.subarray(head.length+16);
  if(!isLocked(body)||body.length<=31)invalid();
  return {async open(pass){
    if(!pass)throw Error('請先輸入檔案密碼。');
    const key=await keyFrom(pass,salt);
    const raw=await unlock(body,key);
    return parse(raw);
  }};
}
