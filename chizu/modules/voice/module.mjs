import { defineModule } from '../../core/registry.mjs';
import { go } from '../../core/router.mjs';

const T = (name) => (args, ctx) => import('./tools.mjs').then((m) => m.run[name](args, ctx)), M = (name) => (text) => import('./tools.mjs').then((m) => m.match[name](text));
// 沒用到喚醒詞、朗讀、放大字幕就不用下載狀態列：第一次用到時會叫一聲
const used = typeof addEventListener === 'function' ? new Promise((ok) => addEventListener('chizu-voice', ok, { once: true })) : Promise.resolve();
const S = (description, title) => ({ type: 'string', title, description });

export default defineModule({
  id: 'voice', name: '語音', en: 'Voice', icon: 'microphone', tint: 'strawberry', group: 'ai', order: 5, base: import.meta.url, desc: '聽寫、錄音、朗讀、雙語字幕', keywords: '錄音 聽寫 朗讀 逐字稿 TTS 字幕 語音輸入 喚醒詞 語音控制 唸書', alias: ['語音工作台', '聽寫'],
  commands: [
    { id: 'voice.dictate', title: '開始聽寫', icon: 'mic', keys: 'alt+v', keywords: '語音輸入 用說的 停止聽寫', async run() { const { begin, hearing, openPaper, rest } = await import('./doc.mjs'); if (hearing.peek()) return rest(); go('#/voice'); await openPaper(); begin().catch((e) => import('../../core/ui.mjs').then((m) => m.toast(e.message, { tone: 'warn' }))); } },
    { id: 'voice.command', title: '用說的下指令', icon: 'ear', keywords: '語音控制 指令', run: () => go('#/voice/command') },
    { id: 'voice.wake', title: '開關喚醒詞', icon: 'ear', keywords: '芝芝 叫名字 語音控制', run: () => import('./wake.mjs').then((m) => (m.wake.peek() ? m.wakeOff() : void m.wakeOn())) }
  ],
  tools: [
    { name: 'dictate_note', title: '打開聽寫', perm: 'read', icon: 'mic', keywords: '聽寫 語音輸入 語音筆記', desc: '打開聽寫的畫面，讓使用者用說的寫筆記。不會自己開麥克風：一定要使用者按下去。', params: { type: 'object', properties: {} }, brief: () => '打開聽寫，等你按下去', match: M('dictate_note'), run: T('dictate_note') },
    { name: 'read_aloud', title: '唸出來', perm: 'create', icon: 'volume-2', keywords: '朗讀 唸 念 聽 TTS', desc: '把一段文字、一則筆記或一個網頁唸給使用者聽。text、noteId、url 選一個給；minutes 是幾分鐘後停。', params: { type: 'object', properties: { text: S('要唸的文字', '文字'), noteId: S('筆記編號', '筆記'), url: S('網頁網址', '網址'), minutes: { type: 'integer', title: '幾分鐘後停', minimum: 1, maximum: 600 } } }, brief: (a) => (a.noteId ? '唸這則筆記' : a.url ? `唸 ${a.url}` : `唸「${String(a.text || '').slice(0, 20)}」`), match: M('read_aloud'), run: T('read_aloud') },
    { name: 'stop_reading', title: '停止朗讀', perm: 'create', icon: 'volume-x', keywords: '停 安靜 不要唸', desc: '停掉正在唸的內容。', params: { type: 'object', properties: {} }, brief: () => '停止朗讀', match: M('stop_reading'), run: T('stop_reading') },
    { name: 'voice_command', title: '語音指令', perm: 'read', icon: 'ear', keywords: '語音控制 口語 指令', desc: '把一句口語的指令交給離線規則執行，例如「新增待辦 買牛奶」。每個動作照它自己的權限，該問的還是會問。不給 text 就打開語音指令的畫面。', params: { type: 'object', properties: { text: S('一句話的指令', '說了什麼') } }, brief: (a) => (a.text ? `照「${a.text}」做` : '打開語音指令'), run: T('voice_command') }
  ],
  widgets: [{ id: 'voice.note', title: '語音記一則', desc: '說完放進收件箱', icon: 'mic', sizes: ['s', 'm'], load: () => import('./quick.mjs').then((m) => m.Quick) }],
  slots: { status: { load: () => used.then(() => import('./float.mjs')).then((m) => m.Status), order: 5 }, overlay: { load: () => used.then(() => import('./float.mjs')).then((m) => m.Over), order: 30 } }
});
