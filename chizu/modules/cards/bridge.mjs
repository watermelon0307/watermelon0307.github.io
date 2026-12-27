// 直接在筆記和翻譯助手上方預覽，不把教材放進網址，也不用離開未儲存的對照稿。
import { me } from '../../core/account.mjs';
import { loadCSS,toast } from '../../core/ui.mjs';
export async function makeCards({source,glossary}){
  const owner=me.peek().id;
  try{
    const [{importCards}]=await Promise.all([import('./import.mjs'),loadCSS(new URL('./style.css',import.meta.url).href)]);
    const terms=glossary?(await import('../../calc/csv.mjs')).toDelimited(glossary(),'\t'):null;
    return await importCards({owner,source,terms});
  }catch(e){toast(e.message||'無法開啟製卡工具。',{tone:'warn'});}
}
