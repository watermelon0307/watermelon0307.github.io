import {blocksToMd,mdToBlocks} from '../../fmt/md.mjs';
import {newBlock} from '../../fmt/blocks.mjs';

// 只對照能用文字表示的區塊。含額外資料的外來語法以程式碼保留，不讓遠端圖片、嵌入或指令自行執行。
const plain=new Set(['paragraph','heading','quote','bullet','numbered','checkbox','divider','code','math']);
const complex=s=>/(?:!\[|<\s*[a-z!]|(?:javascript|data|asset|file|chizu):|chizu:\/\/|<!--|^\s*---\s*\n[^]*?\n---\s*(?:\n|$))/im.test(s);
const simple=blocks=>blocks.every(b=>plain.has(b.type)&&!b.blobId&&!b.taskId&&!b.children?.length&&!b.linkedId);
export const acceptsNote=n=>!!n&&n.kind==='note'&&!n.secret&&!n.cipher&&!n.deletedAt&&!n.archived&&!n.locked&&!n.private&&
  (!n.type||['block_document','normal','journal'].includes(n.type))&&simple(n.blocks||[]);
export function outgoing(n){
  if(!acceptsNote(n))throw Error('筆記已上鎖、移除或含有無法對照的區塊。');
  const text=blocksToMd({title:n.title,blocks:n.blocks},{frontmatter:false});
  if(!text.trim()||text.length>100000||complex(text))throw Error('此筆記含有進階格式或超過十萬字，請使用筆記匯出。');
  return text;
}
export function incoming(text,path=''){
  if(typeof text!=='string'||!text.trim()||text.length>100000||text.includes('\0'))throw Error('僅支援有內容且在十萬字內的文字。');
  const fallback=path.split('/').pop().replace(/\.md$/i,'')||'外部筆記';
  const literal=()=>({title:fallback,blocks:[newBlock('code',{lang:'markdown',content:text})],literal:true});
  if(complex(text))return literal();
  const doc=mdToBlocks(text);
  if(doc.warnings.length||Object.keys(doc.frontmatter||{}).length||!simple(doc.blocks))return literal();
  return {title:doc.title||fallback,blocks:doc.blocks,literal:false};
}
export function safePath(s){
  const name=String(s??'').trim().replace(/\/+$/,'');
  if(!name)return '';
  if(name.length>500||name.split('/').some(part=>!part||part.startsWith('.')||part.trim()!==part||/[#?\\:*"<>|\u0000-\u001f]/.test(part)))
    throw Error('只接受所選資料夾內的相對路徑，不含隱藏資料夾。');
  return name;
}
export function mdPath(dir,title){
  const name=String(title||'').trim().replace(/[/\\:*"<>|#?\u0000-\u001f]/g,'_').replace(/^[.\s]+/,'').slice(0,126).replace(/[.\s]+$/,'')||'未命名';
  return [safePath(dir),name+'.md'].filter(Boolean).join('/');
}
// 判斷兩份文件自上一次配對後是否各自有變動。缺少任何一端時不傳播刪除。
export function direction(local,remote,base){
  if(!base)return !local?'pull':!remote?'push':local===remote?'pair':'conflict';
  if(!local||!remote)return 'missing';
  if(local===remote)return local===base.local&&remote===base.remote?'same':'pair';
  const a=local!==base.local,b=remote!==base.remote;
  return a&&b?'conflict':a?'push':b?'pull':'same';
}
export const labels={missing:'其中一邊已移除',conflict:'兩邊的內容不同',pull:'帶回芝芝',push:'送出筆記',pair:'內容相同，可配對',same:'沒有變更',copy:'另存副本'};
export async function fingerprint(text){
  if(!globalThis.crypto?.subtle)throw Error('此環境無法比對文件版本，請改用安全連線或手動匯入。');
  const bytes=await crypto.subtle.digest('SHA-256',new TextEncoder().encode(text));
  return Array.from(new Uint8Array(bytes),x=>x.toString(16).padStart(2,'0')).join('');
}
