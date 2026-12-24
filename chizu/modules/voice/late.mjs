// 工具的登記：第一個畫面出來之後才載入（DEV.md「開機要輕」）。

const T = (name) => (args, ctx) => import('./tools.mjs').then((m) => m.run[name](args, ctx)), M = (name) => (text, ctx) => import('./tools.mjs').then((m) => m.match[name](text, ctx));
const S = (description, title) => ({ type: 'string', title, description });

export const tools = [
  { name: 'dictate_note', title: '打開聽寫', perm: 'read', icon: 'mic', keywords: '聽寫 語音輸入 語音筆記', desc: '打開聽寫的畫面，讓使用者用說的寫筆記。不會自己開麥克風：一定要使用者按下去。', params: { type: 'object', properties: {} }, brief: () => '打開聽寫，等你按下去', match: M('dictate_note'), run: T('dictate_note') },
  { name: 'read_aloud', title: '唸出來', perm: 'create', icon: 'volume-2', keywords: '朗讀 唸 念 聽 TTS', desc: '把一段文字、一則筆記、一個網頁或今天的每日簡報唸給使用者聽。text、noteId、url 選一個給；要唸今天的簡報時 daily 填 true；都不給就唸目前這一頁。minutes 是幾分鐘後停。', params: { type: 'object', properties: { text: S('要唸的文字', '文字'), noteId: S('筆記編號', '筆記'), url: S('網頁網址', '網址'), daily: { type: 'boolean', title: '唸今天的每日簡報' }, minutes: { type: 'integer', title: '幾分鐘後停', minimum: 1, maximum: 600 } } }, brief: (a) => (a.daily ? '唸今天的簡報' : a.noteId ? '唸這則筆記' : a.url ? `唸 ${a.url}` : a.text ? `唸「${String(a.text).slice(0, 20)}」` : '唸這一頁'), match: M('read_aloud'), run: T('read_aloud') },
  { name: 'live_captions', title: '打開即時字幕', perm: 'read', icon: 'captions', keywords: '雙語字幕 即時翻譯 聽 會議 看電影', desc: '打開即時字幕的畫面：聽別人說話，一句一句寫出原文和翻譯。from 是對方說的語言，to 是要看的語言。不會自己開麥克風：一定要使用者按下去。', params: { type: 'object', properties: { from: S('en ja ko zh-Hant…', '對方說的語言'), to: S('zh-Hant en ja…', '翻成什麼') } }, brief: () => '打開即時字幕，等你按下去', match: M('live_captions'), run: T('live_captions') },
  { name: 'stop_reading', title: '停止朗讀', perm: 'create', icon: 'volume-x', keywords: '停 安靜 不要唸', desc: '停掉正在唸的內容。', params: { type: 'object', properties: {} }, brief: () => '停止朗讀', match: M('stop_reading'), run: T('stop_reading') },
  { name: 'voice_command', title: '語音指令', perm: 'read', icon: 'ear', keywords: '語音控制 口語 指令', desc: '把一句口語的指令交給離線規則執行，例如「新增待辦 買牛奶」。每個動作照它自己的權限，該問的還是會問。不給 text 就打開語音指令的畫面。', params: { type: 'object', properties: { text: S('一句話的指令', '說了什麼') } }, brief: (a) => (a.text ? `照「${a.text}」做` : '打開語音指令'), run: T('voice_command') }
];
