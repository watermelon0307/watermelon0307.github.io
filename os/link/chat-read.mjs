// 聽與讀：語音訊息的播放與轉文字、錄音時產生字幕、單則翻譯。
// 翻譯先用這台裝置上的（瀏覽器 Translator，內容不出門）；沒有才問要不要用雲端，而且要聊天室裡的人都同意（actions.mjs 的 askConsent）。
// 譯文與字幕展開的狀態只在這次打開的畫面裡，不改原訊息、不存到伺服器。字幕是錄音的人送出前看過的字，跟著語音一起送。
import { h, icon, list, row } from '../social/kit.mjs';
import { prefs } from '../social/net.mjs';
import { voice, record } from '../social/media.mjs';
import { askConsent, runAction } from '../social/actions.mjs';

const Rec = window.SpeechRecognition || window.webkitSpeechRecognition;
const lang = () => { let l = ''; try { l = localStorage.getItem('warmth.lang') || ''; } catch { /* 讀不到就用網頁的 */ } return l || document.documentElement.lang || navigator.language || 'zh-Hant'; };
const base = (l) => (/^zh/i.test(l) ? (/hans|cn|sg/i.test(l) ? 'zh' : 'zh-Hant') : l.split('-')[0]);

export default function (X) {
  const { L, S } = X, isRec = (m) => m.kind === 'asset' && /^audio\//.test(m.meta?.mime || '') && (m.meta.rec || m.meta.name === '語音訊息');

  // ---------- 錄音訊息：直接在泡泡裡播 ----------
  const urls = new Map();
  const load = (id) => { if (!urls.has(id)) urls.set(id, X.media.asset(id).then((a) => a.url, (e) => { urls.delete(id); throw e; })); return urls.get(id); };
  X.on('close', () => { for (const p of urls.values()) p.then((u) => URL.revokeObjectURL(u), () => {}); urls.clear(); });
  /** 沒有存波形：用編號排出固定的高低，同一則每次都長一樣 */
  const wave = (m) => { let s = (m.id || 7) * 7919; return Array.from({ length: 24 }, (_, i) => { s = (s * 16807 + i) % 2147483647; return .25 + (s % 70) / 100; }); };
  X.ext.asset = (m, C) => {
    if (!isRec(m)) return null; const key = m.id ? 'm' + m.id : 'p' + m.cid, cap = m.meta.caption;
    return h('div.lk-bub.lkc-voice', { 'data-menu': '1', tabindex: '0', 'aria-label': '語音訊息' }, voice(() => (m.id ? load(m.id) : 'data:' + m.meta.mime + ';base64,' + m.meta.data), m.meta.dur || 0, { wave: wave(m), key: 'v' }), cap && C.voiceOpen[key] && h('p', { 'data-no-hans': '' }, cap));
  };
  X.menu(({ C, m, push }) => {
    const key = 'm' + m.id, text = m.kind === 'voice' ? m.body : isRec(m) ? m.meta.caption : ''; if (!text) return;
    push(C.voiceOpen[key] ? '收起文字' : '轉文字', () => { C.voiceOpen[key] = !C.voiceOpen[key]; X.touch(m); }, { id: 'totext', icon: 'captions' });
  });

  X.act('record', async () => {
    const C = S.chat, stage = X.sheets(); if (!C) return; X.setPanel('');
    if (!navigator.mediaDevices?.getUserMedia || !window.MediaRecorder) return X.toast('這台裝置不能錄音');
    let on = prefs.peek('captions'); if (on == null && Rec) { on = await stage.confirm({ title: '同時產生字幕？', text: '字幕由系統的語音辨識處理，送出前可以修改。', ok: '開啟', cancel: '不用' }); prefs.set('captions', on); }
    let said = '', ear = null; if (on && Rec) try { ear = new Rec(); ear.continuous = true; ear.interimResults = false; ear.lang = { zh: 'zh-CN', 'zh-Hant': 'zh-TW', ja: 'ja-JP', ko: 'ko-KR', en: 'en-US' }[base(lang())] || lang(); ear.onresult = (e) => { for (let i = e.resultIndex; i < e.results.length; i++) if (e.results[i].isFinal) said += e.results[i][0].transcript; }; ear.onerror = () => {}; ear.start(); } catch { ear = null; }
    let out = null; try { out = await record(stage, { title: '錄音' }); } finally { try { ear?.stop(); } catch { /* 已經停了 */ } } if (!out || S.chat !== C) return;
    let caption = said.trim(); if (caption) { const t = await stage.ask({ title: '語音字幕', value: caption, multi: true, max: 2000, ok: '傳送' }); if (t == null || S.chat !== C) return; caption = t; }
    const [head, data] = out.data.split(','); X.queue('asset', '', { name: '語音訊息', mime: /^data:([^;,]+)/.exec(head)[1], data, rec: true, dur: out.secs, ...(caption ? { caption } : {}) });
  });
  X.info(() => (Rec ? { at: 'tail', node: h('div.lk-list', X.sw('語音字幕', '', prefs.peek('captions') === true, 'captions')) } : null));
  X.act('captions', (b) => { const on = b.getAttribute('aria-checked') !== 'true'; b.setAttribute('aria-checked', String(on)); prefs.set('captions', on); });

  // ---------- 翻譯 ----------
  async function local(text, to) {
    const T = self.Translator, D = self.LanguageDetector; if (!T || !D) return null;
    const from = (await (await D.create()).detect(text))[0]?.detectedLanguage; if (!from || from === 'und') return null; if (base(from) === to) return { same: true };
    if (await T.availability({ sourceLanguage: from, targetLanguage: to }) === 'unavailable') return null;
    const slow = setTimeout(() => X.toast('準備翻譯…'), 700);   // 第一次要下載語言包，才需要說
    try { const t = await T.create({ sourceLanguage: from, targetLanguage: to }); return { text: await t.translate(text) }; } finally { clearTimeout(slow); }
  }
  async function translate(C, m) {
    if (C.tr?.has(m.id)) { C.tr.delete(m.id); X.touch(m); return; }
    let r = await local(m.body, base(lang())).catch(() => null);
    if (r?.same) return X.toast('已經是你的語言了');
    if (!r) { const stage = X.sheets(), ok = await askConsent(stage, { room: C.id, feature: 'translate' }); if (!ok) return; if (!ok.ok) return X.toast('還有人沒有同意，暫時不能用雲端翻譯'); r = await runAction(stage, 'translate', { scope: C.id, title: '翻譯', about: '這一則訊息', payload: { room: C.id, ids: [m.id], to: base(lang()) } }); }
    if (!r?.text || S.chat !== C) return; (C.tr ||= new Map()).set(m.id, r.text); X.touch(m);
  }
  X.menu(({ C, m, push }) => { if (['text', 'bot'].includes(m.kind) && m.body && !X.isMine(m)) push(C.tr?.has(m.id) ? '收起譯文' : '翻譯', () => translate(C, m), { id: 'translate', icon: 'languages' }); });
  X.salt((m, C) => (C.tr?.has(m.id) ? 't' : ''));
  X.look((node, m, C) => { const t = C.tr?.get(m.id), b = t && node.querySelector('.lk-bub'); if (b) b.append(h('span.lkc-tr', { 'data-no-hans': '' }, t)); });
}
