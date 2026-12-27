// 先依收據主旨篩選信件，讀取清單時不拿信件摘錄。確定一封後才取正文。
import { parseHtml,textOf } from '../../fmt/html-parse.mjs';
export const mailProviders=[
  {name:'Gmail',provider:'google',scope:['https://www.googleapis.com/auth/gmail.readonly'],
    host:'gmail.googleapis.com',path:'/gmail/v1/users/me/messages',description:'Gmail API 的唯讀郵件權限'},
  {name:'Outlook',provider:'microsoft',scope:['https://graph.microsoft.com/Mail.Read'],
    host:'graph.microsoft.com',path:'/v1.0/me/messages',description:'Microsoft Graph 的 Mail.Read 權限'}
];
const subjects=['收據','发票','發票','收据','付款成功','invoice','receipt','領収書'];
const idOf=x=>{
  const id=String(x?.id||'');
  if(!/^[A-Za-z0-9+_=-]{1,1024}$/.test(id))throw Error('無法識別這封信。');
  return id;
};
function entry(id,title,when){
  const d=new Date(when);
  return {id,title:String(title||'無主旨').replace(/[\u0000-\u001f\u202a-\u202e\u2066-\u2069]/g,' ').slice(0,200),
    caption:Number.isFinite(d.getTime())?d.toLocaleDateString('zh-TW'):''};
}
export async function receiptLetters(spec,read){
  if(spec.provider==='google'){
    const {messages=[]}=await read('',{maxResults:10,q:'newer_than:90d {'+subjects.map(s=>'subject:'+s).join(' ')+'}',fields:'messages(id)'});
    const results=[];
    for(const item of messages.slice(0,10)){
      const id=idOf(item);
      const data=await read('/'+id,{format:'metadata',metadataHeaders:'Subject',fields:'id,internalDate,payload(headers)'});
      const title=data.payload?.headers?.find(h=>h.name?.toLowerCase()==='subject')?.value;
      if(data.id===id)results.push(entry(id,title,Number(data.internalDate)));
    }
    return results;
  }
  const {value=[]}=await read('',{'$search':'"'+subjects.map(x=>'subject:'+x).join(' OR ')+'"',
    '$top':10,'$select':'id,subject,receivedDateTime'});
  return value.slice(0,10).map(x=>entry(idOf(x),x.subject,x.receivedDateTime));
}
function gmailText(root){
  const plain=[],rich=[];
  let count=0;
  function traverse(p,depth){
    if(!p||depth>5||++count>72||p.filename)return;
    if(/^multipart\//.test(p.mimeType)){
      for(const x of p.parts||[])traverse(x,depth+1);
    }else if(p.body?.data&&/^text\/(plain|html)$/.test(p.mimeType)){
      const s=atob(p.body.data.replace(/-/g,'+').replace(/_/g,'/'));
      const t=new TextDecoder().decode(Uint8Array.from(s,c=>c.charCodeAt(0)));
      if(p.mimeType==='text/plain')plain.push(t);
      else rich.push(t);
    }
  }
  traverse(root,0);
  if(plain.some(s=>s.trim()))return plain.join('\n');
  return rich.map(t=>textOf(parseHtml(t.slice(0,250000)),'\n')).join('\n');
}
export async function openReceiptLetter(spec,read,row){
  let text='';
  const id=idOf(row);
  if(spec.provider==='google'){
    let fields='mimeType,filename,body(data)';
    for(let i=0;i<5;i++)fields='mimeType,filename,body(data),parts('+fields+')';
    const mail=await read('/'+id,{format:'full',fields:'id,payload('+fields+')'});
    if(mail.id===id)text=gmailText(mail.payload);
  }else{
    const mail=await read('/'+encodeURIComponent(id),{'$select':'id,body'},{prefer:'outlook.body-content-type="text"'});
    if(mail.id===id&&mail.body?.content){
      text=String(mail.body.content);
      if(/^html$/i.test(mail.body.contentType))text=textOf(parseHtml(text.slice(0,250000)),'\n');
    }
  }
  text=text.split(/(?:^|\n)(?:> |On [^\n]{1,120} wrote:|[- ]{2,}Original Message[- ]{2,})/i)[0].trim();
  if(!text)throw Error('沒有讀到收據正文，請改貼文字或自行選擇附件。');
  return text;
}
