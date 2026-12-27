import { defineModule } from '../../core/registry.mjs';
import { go } from '../../core/router.mjs';
export default defineModule({
  id:'translate',name:'翻譯助手',short:'翻譯',en:'Translate',icon:'translate',tint:'taro',group:'ai',order:5,area:'know',base:import.meta.url,
  desc:'文字、圖片、錄音、字幕與雙語術語表',keywords:'翻譯 語言 檔案 雙語 字幕 SRT VTT TMX 對照',
  commands:[{id:'translate.open',title:'開啟翻譯助手',icon:'translate',keywords:'翻譯 語言 切換',run:()=>go('#/translate')}],
  tools:[{name:'translation_languages',title:'查可選的翻譯語言',perm:'read',icon:'translate',desc:'列出翻譯助手可選的原文與目標語言。實際支援依使用的模型或裝置。',async run(){
    const {languages}=await import('./text.mjs');
    return {message:languages.map(x=>x.label).join('、'),open:'#/translate',data:languages};
  }}]
});
