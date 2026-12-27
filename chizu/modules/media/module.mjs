import { defineModule } from '../../core/registry.mjs';
import { go } from '../../core/router.mjs';
export default defineModule({
  id:'media',name:'文件與影音工作室',en:'Media',icon:'video',tint:'taro',group:'ai',order:4,base:import.meta.url,area:'know',
  desc:'文件閱讀、網頁剪藏、逐字稿與多來源比較',keywords:'影片 字幕 解析 MP4 會議 錄音 課堂 翻譯 OCR PDF Word Excel PPTX PowerPoint 簡報 投影片 CSV Markdown',
  commands:[{id:'media.open',title:'整理講義或會議紀錄',icon:'video',run:()=>go('#/media')}],
  tools:[{
    name:'prepare_slides',title:'準備簡報草稿',perm:'create',desc:'把提供的大綱排成可編輯的投影片。只交給使用者預覽，無法自動儲存或分享。用 # 標示總標題、## 標示每頁標題，每行一個重點。',
    params:{type:'object',properties:{title:{type:'string'},text:{type:'string'},theme:{type:'string',enum:['cheese','rose','ocean','night']}},required:['text']},
    match(text){
      const m=text.trim().match(/^(?:請|幫我|請幫我)?(?:製作|做|生成|建立)(?:一份|一個)?(?:簡報|投影片|PPTX?)[：:]\s*([\s\S]+)$/i);
      return m?{args:{text:m[1]},score:.94}:null;
    },
    async run(args){return (await import('./outline-draft.mjs')).stageDeck(args);}
  },{name:'analyze_documents',title:'整理多份文件',perm:'read',desc:'使用本機引擎摘要多份文字，兩份時可逐行比較。',
    params:{type:'object',properties:{texts:{type:'array',items:{type:'string'}},compare:{type:'boolean'}},required:['texts']},
    async run({texts,compare}) {
      if (!texts.length || texts.join('').length>500000) throw new Error('請附上 50 萬字以內的文字。');
      const {localReport}=await import('../chat/files.mjs');
      return {message:localReport(texts.map((text,i)=>({text,name:String(i+1)})),compare?'比較':''),open:'#/media'};
    }}]
});
