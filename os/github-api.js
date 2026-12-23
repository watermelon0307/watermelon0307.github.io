/* GitHub 連線（os/GitHub.html 專用的模組）。
   - 只連 https://api.github.com：網址由這裡組，拒絕轉址、不帶 cookie、不快取、不寫紀錄。
   - Token 只放在這個連線物件的私有欄位裡；錯誤訊息不含 Token，也不含 GitHub 回的原文。
   - 寫入只有四個端點（blob、tree、commit、ref），而且只有 push() 會用：要先帶 confirmed，
     再核對遠端沒有動過；ref 一律 force:false，沒有刪除、沒有強制推送。
   - 不掛在 window 上，聊天、工具、工作流、排程都拿不到：TA 永遠不能推送。
   端點照 GitHub REST API（repos、branches、git database）的官方文件。 */
export const API='https://api.github.com';
export const SITE='https://github.com';
const WAIT=30000,MAX=300000;   // 一次最多 30 秒；檔案清單很大，放寬到 5 分鐘內由使用者自己取消

export class GitHubError extends Error {
  constructor(code,detail={}) { super(code); this.name='GitHubError'; this.code=code; Object.assign(this,detail); }
}
const fail=(code,detail)=>{throw new GitHubError(code,detail);};

// ---------- 名稱 ----------
const OWNER=/^[a-z\d](?:[a-z\d]|-(?=[a-z\d])){0,38}$/i,NAME=/^(?!\.{1,2}$)[\w.-]{1,100}$/;
export function parseRepo(raw) {
  let text=String(raw||'').trim();
  const url=/^(?:https?:\/\/)?(?:www\.)?github\.com\/(.+)$/i.exec(text);
  if (url)text=url[1].split(/[?#]/)[0];
  const [owner,name='',...rest]=text.replace(/\/+$/,'').split('/');
  const repo=name.replace(/\.git$/i,'');
  return OWNER.test(owner)&&NAME.test(repo)&&(url||!rest.length)?owner+'/'+repo:'';
}
export function goodBranch(name) {
  return typeof name==='string'&&/^[A-Za-z0-9][\w./-]{0,99}$/.test(name)&&!/\.\.|\/\/|\/\.|\.\/|[./]$|\.lock(?:\/|$)/.test(name);
}
const SHA=/^[0-9a-f]{40}(?:[0-9a-f]{24})?$/;
export const goodToken=text=>/^[\w-]{20,255}$/.test(text);
export const tokenKind=text=>/^github_pat_/.test(text)?'fine':/^gh[pousr]_/.test(text)||/^[0-9a-f]{40}$/.test(text)?'classic':'other';
const repoPath=repo=>{
  if (parseRepo(repo)!==repo)fail('bad_repo');
  return '/repos/'+repo.split('/').map(encodeURIComponent).join('/');
};
const refPath=branch=>{
  if (typeof branch!=='string'||!branch||branch.split('/').some(x=>!x||x==='.'||x==='..'))fail('bad_branch');
  return branch.split('/').map(encodeURIComponent).join('/');
};
const sha=value=>SHA.test(value)?value:fail('bad_reply');

// ---------- 內容 ----------
const encoder=new TextEncoder();
const hex=buffer=>[...new Uint8Array(buffer)].map(b=>b.toString(16).padStart(2,'0')).join('');
// 和 git 算檔案編號的方法一樣：不用下載就知道內容有沒有變
export async function blobSha(text) {
  const body=encoder.encode(text),head=encoder.encode('blob '+body.length+'\0'),all=new Uint8Array(head.length+body.length);
  all.set(head);all.set(body,head.length);
  return hex(await crypto.subtle.digest('SHA-1',all));
}
export function toText(bytes) {
  try {
    const text=new TextDecoder('utf-8',{fatal:true,ignoreBOM:true}).decode(bytes);
    return text.includes('\0')?null:text;
  } catch { return null; }
}
// 編輯框會把 CRLF 換成 LF。原本整份都是 CRLF 的，推回去時換回來，不然每一行都算有改。
export const isCrlf=text=>/\r\n/.test(text)&&!/(?:^|[^\r])\n/.test(text);
export const withEol=(text,crlf)=>crlf?text.replace(/\r\n?|\n/g,'\r\n'):text;

// ---------- 金鑰外洩 ----------
const KEYS=[
  ['GitHub Token',/\b(?:gh[pousr]_[A-Za-z0-9]{20,}|github_pat_\w{20,})/g],
  ['AI 服務金鑰',/\bsk-[\w-]{16,}/g],
  ['AWS 金鑰',/\bA(?:KI|SI)A[0-9A-Z]{16}\b/g],
  ['Google 金鑰',/\bAIza[\w-]{30,}/g],
  ['Slack Token',/\bxox[abeoprs]-[\w-]{12,}/g],
  ['資料庫服務金鑰',/\bsb_secret_[\w-]{12,}/g],
  ['登入憑證（JWT）',/\beyJ[\w-]{10,}\.eyJ[\w-]{10,}\.[\w-]{10,}/g],
  ['Bearer 憑證',/\bBearer\s+(?=[\w.~+/-]*\d)[\w.~+/-]{20,}=*/g],
  ['私鑰',/-----BEGIN [A-Z ]*PRIVATE KEY(?: BLOCK)?-----/g],
  ['網址裡的密碼',/\b[a-z][a-z\d+.-]{1,20}:\/\/[^\s/:@'"]{1,80}:(?!\$|\{|<|\*|x{3})[^\s/@'"]{6,}@/gi],
  ['寫死的密碼或金鑰',/["']?\b[\w.-]{0,40}(?:secret|passw(?:or)?d|api[_-]?key|access[_-]?key|(?:access|auth|refresh)[_-]?token|private[_-]?key)\b["']?\s*[:=]\s*["'](?!\$\{|\{\{|<|x{4}|\*{3}|your|example|changeme|placeholder)(?=[^"'\s]*\d)(?=[^"'\s]*[a-z])[^"'\s]{12,}["']/gi],
];
// 只報這次多出來的：原本就在 GitHub 上的不擋，改不到的地方也不會卡住
export function leaks(text,before='',token='') {
  const found=[],old=String(before);
  const add=(what,index,value)=>{
    if (old.includes(value))return;
    const line=text.slice(0,index).split('\n').length;
    if (!found.some(f=>f.line===line))found.push({what,line});
  };
  if (token&&text.includes(token))add('你現在用的 Token',text.indexOf(token),token);
  for (const [what,re] of KEYS)for (const hit of text.matchAll(re))add(what,hit.index,hit[0]);
  return found.sort((a,b)=>a.line-b.line);
}
// 名字就看得出是金鑰的檔案。.env.example 這類範本不擋。
export const secretFile=path=>{
  const name=path.split('/').pop().toLowerCase();
  return /^\.env(?!.*(?:example|sample|template))|^id_(?:rsa|dsa|ecdsa|ed25519)$|\.(?:pem|key|p12|pfx|jks|keystore|ppk)$|^\.(?:netrc|npmrc|pypirc|git-credentials)$|^(?:credentials|service-?account).*\.json$/.test(name);
};

// ---------- 連線 ----------
const WRITES=/^\/repos\/[^/]+\/[^/]+\/git\/(?:(blobs|trees|commits|refs)|refs\/heads\/.+)$/;
export function connect({token='',fetch:send=globalThis.fetch.bind(globalThis),signal}={}) {
  if (token&&!goodToken(token))fail('bad_token');
  const writes=new Set();   // 只有 push() 進行中才有東西
  async function request(path,{method='GET',body,pass}={}) {
    if (method!=='GET'&&!(writes.has(pass)&&(method==='POST'&&/\/git\/(?:blobs|trees|commits|refs)$/.test(path)||method==='PATCH'&&/\/git\/refs\/heads\//.test(path))&&WRITES.test(path)))fail('read_only');
    const url=new URL(API+path);
    if (url.origin!==API||url.username||url.password)fail('bad_repo');
    const control=new AbortController(),stop=()=>control.abort(),timer=setTimeout(stop,/\/trees\//.test(path)?MAX:WAIT);
    signal?.addEventListener('abort',stop,{once:true});
    if (signal?.aborted)stop();
    try {
      const response=await send(url.href,{method,signal:control.signal,cache:'no-store',credentials:'omit',redirect:'error',referrerPolicy:'no-referrer',
        headers:{Accept:'application/vnd.github+json',...(token?{Authorization:'Bearer '+token}:{}),...(body?{'Content-Type':'application/json'}:{})},
        ...(body?{body:JSON.stringify(body)}:{})});
      const status=response.status,left=response.headers.get('x-ratelimit-remaining');
      if (response.ok) {
        const data=await response.json().catch(()=>{if (control.signal.aborted)throw Error('aborted');return fail('bad_reply',{status});});
        return data;
      }
      const reset=Number(response.headers.get('x-ratelimit-reset'))*1000||0,retry=Number(response.headers.get('retry-after'))||0;
      if (status===401)fail('token',{status});
      if (status===429||status===403&&(left==='0'||retry))fail('rate',{status,reset:reset||(retry?Date.now()+retry*1000:0),guest:!token});
      fail({403:'forbidden',404:'missing',409:'empty',422:'invalid',451:'blocked'}[status]||(status>=500?'server':'refused'),{status});
    } catch(e) {
      if (e instanceof GitHubError)throw e;
      if (signal?.aborted)fail('stopped');
      fail(control.signal.aborted?'slow':'network');
    } finally { clearTimeout(timer);signal?.removeEventListener('abort',stop); }
  }
  async function pages(path,limit=5) {
    const all=[];
    for (let page=1;page<=limit;page++) {
      const rows=await request(path+(path.includes('?')?'&':'?')+'per_page=100&page='+page);
      if (!Array.isArray(rows))fail('bad_reply');
      all.push(...rows);
      if (rows.length<100)return {rows:all,more:false};
    }
    return {rows:all,more:true};
  }
  const slim=r=>({repo:parseRepo(r?.full_name),private:!!r?.private,branch:String(r?.default_branch||''),pushed:Date.parse(r?.pushed_at)||0,
    about:String(r?.description||'').slice(0,200),write:r?.permissions?.push===true,archived:!!r?.archived});
  const me=async()=>{
    const user=await request('/user');
    return {login:OWNER.test(user?.login)?user.login:fail('bad_reply')};
  };
  const repos=async()=>{
    const {rows,more}=await pages('/user/repos?sort=pushed',3);
    return {repos:rows.map(slim).filter(r=>r.repo),more};
  };
  const repo=async name=>slim(await request(repoPath(name)));
  const branches=async name=>{
    const {rows,more}=await pages(repoPath(name)+'/branches',3);
    return {names:rows.map(b=>String(b?.name||'')).filter(Boolean),more};
  };
  const head=async(name,branch)=>sha((await request(repoPath(name)+'/git/ref/heads/'+refPath(branch)))?.object?.sha);
  // 要編的檔案 → {path,sha,size,mode}；看得到但不能編的（連結、子模組）留著標示
  const rows=(data,prefix='')=>(Array.isArray(data?.tree)?data.tree:fail('bad_reply')).filter(x=>typeof x?.path==='string'&&SHA.test(x.sha))
    .map(x=>({path:prefix+x.path,sha:x.sha,size:Number(x.size)||0,mode:String(x.mode),dir:x.type==='tree'}));
  const tree=async(name,id,prefix='')=>rows(await request(repoPath(name)+'/git/trees/'+sha(id)),prefix);
  async function snapshot(name,branch) {
    const commit=await head(name,branch);
    const top=sha((await request(repoPath(name)+'/git/commits/'+commit))?.tree?.sha);
    const data=await request(repoPath(name)+'/git/trees/'+top+'?recursive=1');
    return {repo:name,branch,commit,tree:top,entries:rows(data),partial:data.truncated===true};
  }
  // 清單不完整時，一層一層走到那個檔案，不能把「沒列出來」當成「不存在」
  async function lookup(snap,path) {
    const hit=snap.entries.find(e=>e.path===path);
    if (hit||!snap.partial)return hit||null;
    let id=snap.tree,at='';
    const parts=path.split('/');
    for (let i=0;i<parts.length;i++) {
      const row=(await tree(snap.repo,id,at)).find(e=>e.path===at+parts[i]);
      if (!row||i===parts.length-1)return row||null;
      if (!row.dir)return null;
      id=row.sha;at=row.path+'/';
    }
    return null;
  }
  async function blob(name,id) {
    const data=await request(repoPath(name)+'/git/blobs/'+sha(id));
    if (data?.encoding!=='base64'||typeof data.content!=='string')fail('bad_reply');
    try { return Uint8Array.from(atob(data.content.replace(/\s/g,'')),c=>c.charCodeAt(0)); } catch { return fail('bad_reply'); }
  }
  /* 推一次提交。review 是使用者看過差異的那個時間點（commit、tree）；推之前重抓一次，
     不一樣就停，什麼都不送。中途失敗時只會留下沒有分支指著的暫存物件，GitHub 上看不到變化。 */
  async function push({repo:name,branch,review,target,files,message,confirmed}) {
    const text=String(message||'').trim(),fresh=target!==branch;
    if (confirmed!==true)fail('confirm');
    if (!token)fail('token');
    if (!text||text.length>2000||!files?.length||files.length>100)fail('bad_push');
    if (!goodBranch(target))fail('bad_branch');
    if (leaks(text,'',token).length||files.some(f=>leaks(f.text,f.before,token).length||f.fresh&&secretFile(f.path)))fail('leak');
    const base=repoPath(name);
    if (await head(name,branch)!==review.commit)fail('moved');
    if (fresh) {
      const taken=await head(name,target).catch(e=>{if (e.code==='missing')return '';throw e;});
      if (taken)fail('taken');
    }
    const pass=Symbol('push');
    writes.add(pass);
    try {
      const list=[];
      for (const f of files) {
        const made=await request(base+'/git/blobs',{method:'POST',pass,body:{content:f.text,encoding:'utf-8'}});
        list.push({path:f.path,mode:f.mode==='100755'?'100755':'100644',type:'blob',sha:sha(made?.sha)});
      }
      const next=await request(base+'/git/trees',{method:'POST',pass,body:{base_tree:review.tree,tree:list}});
      const commit=await request(base+'/git/commits',{method:'POST',pass,body:{message:text,tree:sha(next?.sha),parents:[review.commit]}});
      const id=sha(commit?.sha);
      try {
        await request(base+(fresh?'/git/refs':'/git/refs/heads/'+refPath(target)),
          fresh?{method:'POST',pass,body:{ref:'refs/heads/'+target,sha:id}}:{method:'PATCH',pass,body:{sha:id,force:false}});
      } catch(e) {
        // 沒收到回覆不等於沒成功：看分支現在指到哪裡再說
        const now=['network','slow','server','bad_reply'].includes(e.code)?await head(name,target).catch(x=>x.code==='missing'?'':null):undefined;
        if (now===null)fail('unsure',{commit:id});
        if (now!==id) {
          if (e.code==='invalid')fail(fresh?'taken':'moved');
          throw e;
        }
      }
      return {commit:id,branch:target,files:list.map(x=>({path:x.path,sha:x.sha})),
        url:SITE+'/'+name+'/commit/'+id,compare:fresh?SITE+'/'+name+'/compare/'+refPath(branch)+'...'+refPath(target):''};
    } finally { writes.delete(pass); }
  }
  return Object.freeze({guest:!token,me,repos,repo,branches,head,snapshot,tree,lookup,blob,push});
}
