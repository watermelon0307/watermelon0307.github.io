// 操作只限選取檔案。回傳的下一頁網址不能決定下次連線的主機或路徑，只取原服務的分頁代碼。
export const drives=[
  {name:'Drive',provider:'google',scope:['https://www.googleapis.com/auth/drive.readonly'],
    host:'www.googleapis.com',path:'/drive/v3/files',description:'Google Drive API 唯讀檔案權限'},
  {name:'OneDrive',provider:'microsoft',scope:['https://graph.microsoft.com/Files.Read'],
    host:'graph.microsoft.com',path:'/v1.0/me/drive/',description:'Microsoft Graph 的 Files.Read 權限'},
  {name:'Dropbox',provider:'dropbox',scope:['files.metadata.read','files.content.read'],
    host:'api.dropboxapi.com',path:'/2/files/',description:'Dropbox 檔案資訊與檔案內容唯讀權限'}
];
const docs={
  'application/vnd.google-apps.document':['docx','application/vnd.openxmlformats-officedocument.wordprocessingml.document'],
  'application/vnd.google-apps.spreadsheet':['xlsx','application/vnd.openxmlformats-officedocument.spreadsheetml.sheet'],
  'application/vnd.google-apps.presentation':['pptx','application/vnd.openxmlformats-officedocument.presentationml.presentation']
};
const clean=v=>String(v??'').replace(/[\u0000-\u001f\u202a-\u202e\u2066-\u2069/\\]/g,'_').trim();
export const maxFile=25000000;
const pretty=n=>n>1000000?(n/1000000).toFixed(1)+' MB':Math.ceil(n/1000)+' KB';
const validId=id=>typeof id==='string'&&/^[A-Za-z0-9_!:.+=-]{1,512}$/.test(id)&&id!=='.'&&id!=='..';
const accept=(name,target)=>(target==='bill'?/\.(?:csv|tsv|txt|xlsx|pdf|json|jsonl|ndjson|ofx|qfx|qif|mt940|sta|xml)$/i:
  /\.(?:txt|md|markdown|srt|vtt|csv|tsv|docx|pptx|xlsx|pdf|json|js|mjs|ts|css|java|cpp|py|log|xml|ya?ml|png|jpe?g|webp|wav|mp3|ogg|flac|aac|m4a|mp4|webm|mov)$/i).test(name);
function nextMS(url){
  if(!url)return '';
  try{
    const p=new URL(url);
    if(p.origin==='https://graph.microsoft.com')return p.searchParams.get('$skiptoken')||p.searchParams.get('$skipToken')||'';
  }catch{}
  return '';
}
export async function filesAt(spec,read,row={},target='studio'){
  const dir=row.folder?row.id:row.dir||'',page=row.more||'';
  if(dir&&!validId(dir))throw Error('無法讀取這個資料夾。');
  const google=spec.provider==='google',ms=spec.provider==='microsoft';
  let items,more;
  if(google){
    const result=await read('',{q:"'"+(dir||'root')+"' in parents and trashed=false",orderBy:'folder,modifiedTime desc',
      fields:'nextPageToken,files(id,name,mimeType,size,modifiedTime)',pageSize:100,...(page&&{pageToken:page})});
    items=result.files;more=result.nextPageToken;
  }else if(ms){
    const result=await read((dir?'items/'+encodeURIComponent(dir):'root')+'/children',{
      '$select':'id,name,size,file,folder,lastModifiedDateTime','$top':100,...(page&&{'$skiptoken':page})});
    items=result.value;more=nextMS(result['@odata.nextLink']);
  }else{
    const result=await read(page?'list_folder/continue':'list_folder',{},{
      post:page?{cursor:page}:{path:dir,limit:100,include_deleted:false,recursive:false}});
    items=result.entries;more=result.has_more&&result.cursor;
  }
  const out=[];
  for(const x of (items||[]).slice(0,100)){
    if(!validId(x?.id)||!x.name)continue;
    const folder=google?x.mimeType==='application/vnd.google-apps.folder':ms?!!x.folder:x['.tag']==='folder';
    const file=google?x.mimeType:ms?x.file?.mimeType:'';
    const convert=google&&Object.hasOwn(docs,file)?docs[file]:null;
    const title=clean(x.name)+(convert?'.'+convert[0]:'');
    const size=Number(x.size)||0;
    if(!folder&&(!accept(title,target)||size>maxFile))continue;
    if(!folder&&google&&!convert&&file?.startsWith('application/vnd.google-apps.'))continue;
    const stamp=x.modifiedTime||x.lastModifiedDateTime||x.server_modified;
    const caption=folder?'資料夾':[String(stamp||'').slice(0,10),size?pretty(size):'',convert?'轉為 '+convert[0].toUpperCase():''].filter(Boolean).join(' · ');
    out.push({id:x.id,title,caption,folder,convert,type:convert?.[1]||file});
  }
  if(typeof more==='string'&&more.length>0&&more.length<5000)out.push({more,dir,id:'@next',title:'下一頁',caption:'繼續查看這個資料夾'});
  return out;
}
export function downloadLink(link,provider){
  let u;
  try{u=new URL(link);}catch{throw Error('服務沒有提供可用的下載連結。');}
  const allowed=provider==='microsoft'?/\.(?:1drv\.com|sharepoint\.com|onedrive\.com)$/i:provider==='dropbox'?/\.dropboxusercontent\.com$/i:null;
  if(!allowed?.test(u.hostname)||u.protocol!=='https:'||u.port||u.username||u.password||u.hash)
    throw Error('檔案下載網址無法確認。請直接匯入已下載的檔案。');
  return u.href;
}
const types={png:'image/png',jpeg:'image/jpeg',jpg:'image/jpeg',webp:'image/webp',mp4:'video/mp4',webm:'video/webm',mov:'video/quicktime',
  mp3:'audio/mpeg',wav:'audio/wav',ogg:'audio/ogg',flac:'audio/flac',aac:'audio/aac',m4a:'audio/mp4',pdf:'application/pdf',csv:'text/csv'};
export async function obtain(spec,read,row,download){
  if(!validId(row?.id)||row.folder||row.more)throw Error('請選擇檔案。');
  const id=encodeURIComponent(row.id);
  let body;
  if(spec.provider==='google'){
    body=await read('/'+id+(row.convert?'/export':''),row.convert?{mimeType:row.convert[1]}:{alt:'media'},{raw:true,limit:maxFile});
  }else if(spec.provider==='microsoft'){
    const data=await read('items/'+id,{'$select':'id,name,size,@microsoft.graph.downloadUrl'});
    if(data.id!==row.id||clean(data.name)!==row.title||data.size>maxFile)throw Error('檔案已變更，請重新選取。');
    body=await download(downloadLink(data['@microsoft.graph.downloadUrl'],spec.provider));
  }else{
    const data=await read('get_temporary_link',{},{post:{path:row.id}});
    if(data.metadata?.id!==row.id||clean(data.metadata?.name)!==row.title||data.metadata.size>maxFile)
      throw Error('檔案已變更，請重新選取。');
    body=await download(downloadLink(data.link,spec.provider));
  }
  if(!body.size||body.size>maxFile)throw Error('請選擇 25 MB 以內且有內容的檔案。');
  const ext=row.title.split('.').pop().toLowerCase();
  return new File([body],row.title,{type:types[ext]||row.type||body.type||'application/octet-stream'});
}
