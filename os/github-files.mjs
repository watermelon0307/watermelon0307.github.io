/* GitHub 倉庫 ↔ 虛擬檔案（os/GitHub.html 用）。
   - 檔案內容只放在虛擬檔案（yw-files.js）；這裡另外記「哪一份檔案對應 GitHub 的哪個路徑、帶進來時的版本」。
   - 那份對照表在 localStorage 的 warmth.github.links：沒有 Token、沒有內容，跟著雲端存檔走，每筆只認自己的帳號。
   - 誰改的都一樣（你、或你分享給 TA 之後由 TA 改的）：差異都在這裡算，推不推只有你在 GitHub 頁按。 */
import {blobSha,toText,isCrlf,withEol,secretFile} from './github-api.js';

export const LINKS='warmth.github.links';
export const MAX_BYTES=128*1024,MAX_FILES=200;
const DOCS='/api/core/files';
const BINARY=/\.(?:png|jpe?g|gif|webp|avif|bmp|ico|icns|heic|tiff?|psd|ai|sketch|fig|pdf|docx?|xlsx?|pptx?|zip|gz|tgz|bz2|xz|7z|rar|jar|apk|aab|ipa|dmg|exe|dll|so|dylib|a|o|class|wasm|bin|dat|db|sqlite3?|mp3|m4a|aac|wav|ogg|flac|mp4|m4v|mov|webm|avi|mkv|woff2?|ttf|otf|eot|glb|gltf|fbx|blend|onnx|pt|pth|safetensors|keystore|jks|p12|pfx)$/i;
const key=text=>String(text).normalize('NFKC').toLowerCase().trim();
const base=path=>path.split('/').pop();
const reason=e=>e?.data?.error||e?.code||e?.message||'failed';

// 這個檔案能不能帶進來；能就回空字串
export function blocked(entry) {
  if (entry.dir)return '';
  if (entry.mode==='160000')return 'submodule';
  if (entry.mode==='120000')return 'link';
  if (BINARY.test(entry.path))return 'binary';
  if (entry.size>MAX_BYTES)return 'large';
  return '';
}

export function createSync({api,store,owner,uuid}) {
  const all=()=>{
    let rows;
    try { rows=JSON.parse(store.getItem(LINKS)||'[]'); } catch { rows=null; }
    return Array.isArray(rows)?rows.filter(r=>r&&typeof r==='object'):[];
  };
  const links=()=>all().filter(r=>r.owner===owner()&&r.repo&&r.files);
  function save(link) {
    if (link.owner!==owner())throw Error('profile_changed');
    store.setItem(LINKS,JSON.stringify([link,...all().filter(r=>r.id!==link.id)]));
  }
  const forget=id=>store.setItem(LINKS,JSON.stringify(all().filter(r=>r.id!==id||r.owner!==owner())));
  const read=id=>api(DOCS+'/'+id).catch(e=>{if (e?.status===404)return null;throw e;});
  const write=body=>api(DOCS,{body});
  async function children(parent) {
    const rows=[];
    for (let cursor=0;cursor!=null;) {
      const page=await api(DOCS+'?'+new URLSearchParams({parent,q:'',trash:'0',cursor}));
      rows.push(...page.items);
      cursor=page.next??null;
    }
    return rows;
  }
  // 根目錄的資料夾：GH·倉庫名。已經被別的東西用掉就加上擁有者或編號，不去碰原本的資料夾。
  async function root(link) {
    if (link.dir) {
      const dirs=(await api(DOCS+'?folders=1')).items;
      if (dirs.some(d=>d.id===link.dir))return link.dir;
    }
    const [who,name]=link.repo.split('/');
    for (let n=1;n<=20;n++) {
      const title=('GH·'+name).slice(0,60)+(n===1?'':n===2?' ('+who+')':' ('+(n-1)+')');
      try {
        const row=await write({op:'create',kind:'folder',id:uuid(),parent:'',title,text:''});
        link.dir=row.id;link.title=row.title;link.files={};
        return row.id;
      } catch(e) { if (reason(e)!=='name_conflict')throw e; }
    }
    throw Error('name_conflict');
  }
  // 一個倉庫一個資料夾。每個檔案各自記版本，所以換分支比對也不會把沒改過的當成改過。
  const find=repo=>links().find(l=>l.repo===repo);
  // 這個資料夾底下現在有哪些檔案：{doc,path,kind}。path 是現在的名字，不一定等於 GitHub 上的。
  async function inside(link) {
    const dirs=(await api(DOCS+'?folders=1')).items,live=dirs.some(d=>d.id===link.dir),rows=[];
    async function walk(id,prefix,depth) {
      for (const row of await children(id)) {
        if (row.kind==='folder') { if (depth<12)await walk(row.id,prefix+row.title+'/',depth+1); }
        else rows.push({doc:row.id,path:prefix+row.title,kind:row.kind});
      }
    }
    if (live)await walk(link.dir,'',1);
    return {live,rows};
  }
  /* 帶進來。已經有的：沒改過就更新成最新版，改過就跳過（不覆蓋）。
     每做完一批就存對照表，中斷後再按一次會接著做。 */
  async function bring({client,snap,entries,step=()=>{}}) {
    const link=find(snap.repo)||{id:uuid(),owner:owner(),repo:snap.repo,branch:snap.branch,dir:'',files:{}};
    const out={link,added:0,updated:0,same:0,skipped:[],stopped:''};
    const skip=(path,why)=>out.skipped.push({path,why});
    const top=await root(link),dirs=new Map([['',top]]);
    link.branch=snap.branch;link.commit=snap.commit;link.at=Date.now();
    save(link);
    const folders=(await api(DOCS+'?folders=1')).items;
    async function folder(path) {
      if (dirs.has(path))return dirs.get(path);
      const cut=path.lastIndexOf('/'),parent=await folder(cut<0?'':path.slice(0,cut)),title=path.slice(cut+1);
      const old=folders.find(d=>d.parent===parent&&key(d.title)===key(title));
      const row=old||await write({op:'create',kind:'folder',id:uuid(),parent,title,text:''});
      if (!old)folders.push(row);
      dirs.set(path,row.id);
      return row.id;
    }
    const here=new Set((await inside(link)).rows.map(r=>r.doc));
    const known=new Map(Object.entries(link.files).map(([doc,f])=>[f.path,doc]));
    async function put(entry,text) {
      const crlf=isCrlf(text),record={path:entry.path,sha:entry.sha,mode:entry.mode,...(crlf?{crlf:true}:{})};
      const old=known.get(entry.path),now=old&&here.has(old)&&await read(old);   // 搬出資料夾的不去動，重新帶一份
      if (now?.kind==='text') {
        const mine=await blobSha(withEol(now.body,link.files[old].crlf));
        if (mine===entry.sha)out.same++;
        else if (mine!==link.files[old].sha)return skip(entry.path,'edited');
        else { await write({op:'edit',id:old,rev:now.rev,text});out.updated++; }
        link.files[old]=record;
        return;
      }
      if (old)delete link.files[old];
      const cut=entry.path.lastIndexOf('/'),parent=await folder(cut<0?'':entry.path.slice(0,cut)),title=base(entry.path),id=uuid();
      try {
        await write({op:'create',kind:'text',id,parent,title,text});
        link.files[id]=record;out.added++;
      } catch(e) {
        if (reason(e)!=='name_conflict')throw e;
        // 之前移除過紀錄、或上次中斷：內容一樣就認回來
        const same=(await children(parent)).find(d=>key(d.title)===key(title)&&d.kind==='text'),doc=same&&!link.files[same.id]&&await read(same.id);
        if (!doc||await blobSha(withEol(doc.body,crlf))!==entry.sha)return skip(entry.path,'name_conflict');
        link.files[doc.id]=record;out.same++;
      }
    }
    let done=0;
    const list=entries.filter(e=>!e.dir);
    for (let at=0;at<list.length&&!out.stopped;at+=4) {
      const batch=list.slice(at,at+4);
      const bodies=await Promise.all(batch.map(async e=>{
        const why=blocked(e);
        if (why)return {why};
        try {
          const bytes=await client.blob(snap.repo,e.sha),text=bytes.length>MAX_BYTES?null:toText(bytes);
          return text===null?{why:bytes.length>MAX_BYTES?'large':'binary'}:{text};
        } catch(x) { return {why:reason(x),stop:!['missing','bad_reply'].includes(x.code)}; }
      }));
      for (let i=0;i<batch.length&&!out.stopped;i++) {
        const {text,why,stop}=bodies[i];
        if (stop)out.stopped=why;
        else if (why)skip(batch[i].path,why);
        else try { await put(batch[i],text); }
        catch(e) {
          const code=reason(e);
          if (['bad_filename','folder_depth','name_conflict','too_large','file_changed'].includes(code))skip(batch[i].path,code);
          else out.stopped=code;
        }
        if (!out.stopped)step(++done,list.length);
      }
      save(link);
    }
    out.left=list.length-done;
    return out;
  }
  /* 本機改了什麼：對照表裡內容不一樣的，加上資料夾裡後來新增的。不用連網。
     刪掉或搬出資料夾的不推（GitHub 上維持原樣）；只改名字的，內容照樣推回原本的路徑。 */
  async function changes(link) {
    const items=[],seen=new Set(),other=[],{live,rows}=await inside(link),at=new Map(rows.map(r=>[r.doc,r.path]));
    let gone=0,renamed=0;
    for (const {doc,path,kind} of rows) {
      if (link.files[doc])continue;
      if (kind!=='text')other.push(path);
      else items.push({doc,path,fresh:true});
    }
    for (const [doc,file] of Object.entries(link.files)) {
      if (!at.has(doc)) { gone++;continue; }
      if (key(at.get(doc))!==key(file.path))renamed++;
      items.push({doc,...file,fresh:false});
    }
    const out=[];
    for (let at=0;at<items.length;at+=8)for (const [item,row] of await Promise.all(items.slice(at,at+8).map(async x=>[x,await read(x.doc)]))) {
      if (!row||row.kind!=='text') { if (!item.fresh)gone++;continue; }
      if (seen.has(item.path)) { other.push(item.path);continue; }
      const text=withEol(row.body,item.crlf),id=await blobSha(text);
      if (!item.fresh&&id===item.sha)continue;
      seen.add(item.path);
      out.push({doc:item.doc,rev:row.rev,path:item.path,mode:item.mode||'100644',base:item.fresh?'':item.sha,crlf:!!item.crlf,text,sha:id,fresh:item.fresh,ai:!!row.edits?.[row.rev]});
    }
    return {items:out.sort((a,b)=>a.path.localeCompare(b.path)),gone,renamed,other,live};
  }
  /* 重抓遠端再逐檔核對。ready 可以推；clash 是遠端也動過的，不能推、要先處理。 */
  async function review({client,link}) {
    const found=await changes(link),snap=await client.snapshot(link.repo,link.branch);
    const ready=[],clash=[];
    let settled=false;
    for (const item of found.items) {
      const there=await client.lookup(snap,item.path);
      if (there&&there.sha===item.sha) {
        // 遠端已經是這個內容（例如在網頁上合併了）：記下來，不用再推
        link.files[item.doc]={path:item.path,sha:there.sha,mode:there.mode,...(item.crlf?{crlf:true}:{})};settled=true;
        continue;
      }
      if (item.fresh?there:there?.sha!==item.base) { clash.push({...item,there:there||null});continue; }
      const old=item.fresh?'':toText(await client.blob(link.repo,item.base));
      if (old===null) { clash.push({...item,there});continue; }
      ready.push({...item,before:old,named:item.fresh&&secretFile(item.path)});
    }
    if (settled)save(link);
    return {...found,ready,clash,snap,moved:!!link.commit&&snap.commit!==link.commit};
  }
  // 遠端也改過的那份：拿遠端的內容蓋上去，原本的留在這份檔案的版本紀錄裡
  async function takeRemote({client,link,item}) {
    const text=toText(await client.blob(link.repo,item.there.sha));
    if (text===null||item.there.size>MAX_BYTES)throw Error('binary');
    await write({op:'edit',id:item.doc,rev:item.rev,text});
    link.files[item.doc]={path:item.path,sha:item.there.sha,mode:item.there.mode,...(isCrlf(text)?{crlf:true}:{})};
    save(link);
  }
  // 推之前，本機的檔案也要還是剛剛看過差異的那一份
  async function fresh(items) {
    for (const item of items)if ((await read(item.doc))?.rev!==item.rev)return false;
    return true;
  }
  // 推完：之後跟著新的分支比對
  function pushed(link,items,result) {
    for (const item of items)link.files[item.doc]={path:item.path,sha:result.files.find(f=>f.path===item.path).sha,mode:item.mode,...(item.crlf?{crlf:true}:{})};
    Object.assign(link,{branch:result.branch,commit:result.commit,at:Date.now()});
    save(link);
  }
  return {links,find,bring,changes,review,takeRemote,fresh,pushed,forget,save};
}
