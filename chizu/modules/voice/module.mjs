import { defineModule } from '../../core/registry.mjs';
import { go } from '../../core/router.mjs';

// 沒用到喚醒詞、朗讀、放大字幕就不用下載狀態列：第一次用到時會叫一聲
const used = typeof addEventListener === 'function' ? new Promise((ok) => addEventListener('chizu-voice', ok, { once: true })) : Promise.resolve();

export default defineModule({
  id: 'voice', name: '語音', en: 'Voice', icon: 'microphone', tint: 'strawberry', group: 'ai', order: 5, base: import.meta.url, desc: '聽寫、雙語字幕、語音指令、朗讀', keywords: '聽寫 朗讀 逐字稿 TTS 字幕 語音輸入 喚醒詞 語音控制 唸書', alias: ['語音工作台', '聽寫'],
  commands: [
    { id: 'voice.dictate', title: '開始聽寫', icon: 'mic', keys: 'alt+v', keywords: '語音輸入 用說的 停止聽寫', async run() { const { begin, hearing, openPaper, rest } = await import('./doc.mjs'); if (hearing.peek()) return rest(); go('#/voice'); await openPaper(); begin().catch((e) => import('../../core/ui.mjs').then((m) => m.toast(e.message, { tone: 'warn' }))); } },
    { id: 'voice.command', title: '用說的下指令', icon: 'ear', keywords: '語音控制 指令', run: () => go('#/voice/command') },
    { id: 'voice.wake', title: '開關喚醒詞', icon: 'ear', keywords: '芝芝 叫名字 語音控制', run: () => import('./wake.mjs').then((m) => (m.wake.peek() ? m.wakeOff() : void m.wakeOn())) }
  ],
  tools: () => import('./late.mjs').then((m) => m.tools),
  widgets: [{ id: 'voice.note', title: '語音記一則', desc: '說完放進收件箱', icon: 'mic', sizes: ['s', 'm'], load: () => import('./quick.mjs').then((m) => m.Quick) }],
  slots: { status: { load: () => used.then(() => import('./float.mjs')).then((m) => m.Status), order: 5 }, overlay: { load: () => used.then(() => import('./float.mjs')).then((m) => m.Over), order: 30 } }
});
