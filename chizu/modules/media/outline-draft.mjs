// 對話交給簡報編輯器的是一次性草稿。網址只含隨機代碼，沒有文件文字；下載交給使用者確認。
import {me} from '../../core/account.mjs';
import {shortId} from '../../core/id.mjs';
import {design,outline,themeOf} from '../../fmt/deck.mjs';

const staged=new Map();
const expires=5*60000;
export function stageDeck({text,title,theme}){
  if(typeof text!=='string'||!text.trim())throw Error('請先寫下簡報內容。');
  if(title&&typeof title!=='string')throw Error('請確認簡報標題。');
  const sections=outline(text,title),name=sections[0].title;
  const pages=design(sections,{theme});
  const token=shortId(24);
  if(staged.size>=5)staged.delete(staged.keys().next().value);
  staged.set(token,{owner:me.peek().id,at:Date.now(),draft:{
    name,source:text,sections,theme:themeOf(theme).id,at:0
  }});
  setTimeout(()=>staged.delete(token),expires);
  return {message:`已整理成 ${pages.length} 頁。請在 5 分鐘內開啟簡報設計，確認版面後下載。`,open:'#/media?deck='+token};
}
export function takeDeck(token){
  const entry=staged.get(token);
  staged.delete(token);
  if(!entry||me.peek().id!==entry.owner||Date.now()-entry.at>expires)return null;
  return entry.draft;
}
