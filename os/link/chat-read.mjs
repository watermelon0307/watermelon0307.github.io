// 聽：語音訊息的播放、收合字幕。錄音與字幕在 rich-say.mjs，翻譯在 rich-tr.mjs。
// 字幕展開的狀態只在這次打開的畫面裡。
import { h } from '../social/kit.mjs';
import { voice } from '../social/media.mjs';

export default function (X) {
  const isRec = X.isRec = (m) => m.kind === 'asset' && /^audio\//.test(m.meta?.mime || '') && (m.meta.rec || m.meta.name === '語音訊息');

  // ---------- 錄音訊息：直接在泡泡裡播 ----------
  const urls = new Map();
  const load = (id) => { if (!urls.has(id)) urls.set(id, X.media.asset(id).then((a) => a.url, (e) => { urls.delete(id); throw e; })); return urls.get(id); };
  X.on('close', () => { for (const p of urls.values()) p.then((u) => URL.revokeObjectURL(u), () => {}); urls.clear(); });
  /** 沒有存波形：用編號排出固定的高低，同一則每次都長一樣 */
  const wave = (m) => { let s = (m.id || 7) * 7919; return Array.from({ length: 24 }, (_, i) => { s = (s * 16807 + i) % 2147483647; return .25 + (s % 70) / 100; }); };
  X.ext.asset = (m, C) => {   // 有字幕就一起給；播放時跟著走（X.sayNode 在 rich-say.mjs）
    if (!isRec(m)) return null; const key = m.id ? 'm' + m.id : 'p' + m.cid, say = X.sayNode?.(m, C, !!C.voiceOpen[key]);
    return h('div.lk-bub.lkc-voice', { 'data-menu': '1', tabindex: '0', 'aria-label': '語音訊息' }, voice(() => (m.id ? load(m.id) : 'data:' + m.meta.mime + ';base64,' + m.meta.data), m.meta.dur || 0, { wave: wave(m), key: 'v', ontime: say?.at }), say?.el);
  };
  X.voiceURL = load;
  X.menu(({ C, m, push }) => {
    const key = 'm' + m.id, text = m.kind === 'voice' ? m.body : isRec(m) ? X.sayText?.(m, C) || m.meta.caption : ''; if (!text) return;
    push(C.voiceOpen[key] ? '收起文字' : '轉文字', () => { C.voiceOpen[key] = !C.voiceOpen[key]; X.touch(m); }, { id: 'totext', icon: 'captions' });
  });
}
