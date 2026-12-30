import { defineModule } from '../../core/registry.mjs';
import { go } from '../../core/router.mjs';
export default defineModule({
  id: 'voice', name: '語音', en: 'Voice', icon: 'microphone', tint: 'strawberry', group: 'ai', order: 5, base: import.meta.url, desc: '聽寫、錄音、朗讀、雙語字幕', keywords: '錄音 聽寫 朗讀 逐字稿 TTS',
  area:'know',
  commands:[{id:'voice.open',title:'開啟語音工作室',icon:'mic',keywords:'錄音 逐字稿 聽寫 字幕 SRT VTT',run:()=>go('#/voice')}],
  tools:[{
    name:'summarize_transcript',title:'整理逐字稿',icon:'audio-lines',perm:'read',
    desc:'在本機整理使用者提供的逐字稿文字，列出重點與待辦建議。沒有原文時請先請使用者貼上。不會啟動麥克風或讀取暫存的錄音。',
    params:{type:'object',required:['text'],properties:{text:{type:'string'}}},
    match(text){
      const found=/^(?:請|幫我)?(?:整理|摘要)(?:這份|這段)?逐字稿[：:]\s*([\s\S]+)$/.exec(text.trim());
      return found?{args:{text:found[1]},score:.97}:null;
    },
    async run({text}){
      if(!text?.trim())throw Error('請先貼上逐字稿。');
      const [{highlights},{nowISO}]=await Promise.all([import('./transcript.mjs'),import('../../core/time.mjs')]);
      const result=await highlights(text,nowISO());
      const parts=result.points.map(p=>'• '+p);
      if(!parts.length)parts.push('內容簡短，保留原文即可。');
      if(result.tasks.length)parts.push('待辦建議',...result.tasks.map(t=>'□ '+t));
      if(result.partial)parts.push('僅整理前 5 萬字。');
      return {message:parts.join('\n'),data:result};
    }
  }]
});
