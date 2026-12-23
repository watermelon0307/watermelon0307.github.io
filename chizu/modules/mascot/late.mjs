// 工具的登記：第一個畫面出來之後才載入（DEV.md「開機要輕」）。
import { matchMascot } from './words.mjs';

const T = { type: 'string' };

export const tools = [{ name: 'set_mascot', title: '桌寵芝芝', icon: 'cat', perm: 'update', desc: '控制桌面上的芝芝：叫牠出來或回房間、做一個動作、換帽子衣服毛色、大小、個性。只給要改的項目。可以馬上復原。',
  params: { type: 'object', properties: { show: { type: 'boolean', description: 'true 放到桌面上，false 回房間' }, state: { ...T, description: '動作：待機、休息、閱讀、工作、吃起司、聽歌、創作、提醒、思考、開心、糟糕、打招呼、完成、等待' }, seconds: { type: 'number', description: '動作做幾秒，預設 12' }, hat: { ...T, description: '帽子：原味、藍紋、草莓、抹茶、融化起司、貝雷帽、睡帽、聖誕、新年、柚子、不戴' }, outfit: { ...T, description: '衣服：不穿、圍巾、蝴蝶結、水手領、小領巾、毛衣、圍裙、吊帶褲、小斗篷' }, coat: { ...T, description: '毛色：奶油、焦糖、芝麻、三花、可可' }, size: { ...T, enum: ['s', 'm', 'l'], description: '大小' }, nature: { ...T, enum: ['walk', 'sleepy', 'quiet'], description: '個性：愛散步、愛睡、安靜' }, quiet: { type: 'boolean', description: 'true 關掉所有互動' }, set: { ...T, description: '換上使用者存過的一套搭配，給名稱' } } },
  match: matchMascot, brief: () => '桌寵芝芝', preview: async (a) => (await import('./tools.mjs')).say(a).join('、'), run: async (a) => (await import('./tools.mjs')).setMascot(a) }];
