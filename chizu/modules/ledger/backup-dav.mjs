// 單獨備份錢包。只接受自己建立的版本名稱，不從遠端清單跟隨其他路徑。
import {shortId} from '../../core/id.mjs';
import {me} from '../../core/account.mjs';
import {settings} from '../../core/settings.mjs';
import {connection,filesOf} from '../../connect/index.mjs';
import {localOnly} from '../../ai/providers.mjs';
import {checkWallet} from './attachments.mjs';
import {sealAll,openAll,backupRows,backupSettings} from './safe.mjs';

const dir='CheeseMoney',maxBytes=48*1024*1024;
const policy=c=>JSON.stringify([c?.service,c?.config,c?.secrets,c?.allow]);
const valid=/^wallet-(\d{8}T\d{6}Z)-[a-z2-9]{12}\.chizu$/;
function size(n){
  if(n>maxBytes)throw Error('備份檔超過 48 MB，請改用本機檔案。');
}
function checkPath(path){
  const [,name,extra]=String(path).split('/');
  if(extra!=null||!valid.test(name)||path!==dir+'/'+name)throw Error('請從清單選擇錢包備份。');
  return name;
}
export function remote(c,signal){
  const owner=me.peek(),stamp=policy(c);
  function check(allow){
    if(signal?.aborted||owner!==me.peek())throw Error('已停止，請重新開啟。');
    checkWallet();
    if(localOnly())throw Error('純本機模式不使用 WebDAV。');
    if(!c||c.service!=='webdav'||policy(connection(c.id))!==stamp||!c.allow.includes(allow))throw Error('連線或權限已改變，請重新確認。');
  }
  async function prepare(pass,photos){
    check('update');
    if(typeof pass!=='string'||pass.length<8)throw Error('備份密碼至少 8 個字。');
    const refs=backupRows(),preferences=JSON.stringify(backupSettings());
    const data=await sealAll(pass,{photos});
    check('update');size(data.byteLength);
    const time=new Date().toISOString().slice(0,19).replace(/[-:]/g,'')+'Z';
    const path=dir+'/wallet-'+time+'-'+shortId(12)+'.chizu';
    let used=false;
    return {size:data.byteLength,count:refs.length,path,photos,
      async upload(){
        check('update');
        const now=backupRows();
        if(used||preferences!==JSON.stringify(backupSettings())||refs.length!==now.length||refs.some((row,i)=>row!==now[i]))throw Error('資料已變更或已上傳，請重新建立。');
        used=true;
        await filesOf(c.id).put(path,data,{type:'application/octet-stream',overwrite:false,signal});
        check('update');
        settings.set('ledger.davAt',new Date().toISOString());
        return path;
      }
    };
  }
  async function list(){
    check('read');
    const files=await filesOf(c.id).list(dir,{signal}).catch(e=>{
      if(e.status===404)return [];
      throw e;
    });
    check('read');
    return files.filter(f=>!f.dir&&valid.test(f.name)&&f.path===dir+'/'+f.name)
      .sort((a,b)=>b.name.localeCompare(a.name));
  }
  async function read(file,pass){
    check('read');
    checkPath(file.path);size(file.size);
    const bytes=await filesOf(c.id).get(file.path,{as:'bytes',signal,onProgress:(_,n)=>size(n)});
    check('read');size(bytes.byteLength);
    if(file.size&&bytes.byteLength!==file.size)throw Error('檔案大小已改變，請重新讀取清單。');
    const data=await openAll(bytes,pass);
    check('read');
    return data;
  }
  return {prepare,list,read,check};
}
