import { defineModule } from '../../core/registry.mjs';
export default defineModule({
  id: 'voice', name: '語音', en: 'Voice', icon: 'microphone', tint: 'strawberry', group: 'ai', order: 5, base: import.meta.url, desc: '聽寫、錄音、朗讀、雙語字幕', keywords: '錄音 聽寫 朗讀 逐字稿 TTS',
  hidden: true, noStyle: true, load: () => import('../../core/ui/soon.mjs')   // STUB
});
