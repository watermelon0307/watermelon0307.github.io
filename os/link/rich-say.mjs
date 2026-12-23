// 語音字幕：錄音的時候一邊產生（先問過）、送出前可以改、跟語音一起送；播放時字幕跟著走。收到沒有字幕的語音可以在這台裝置上轉成文字。
// 做得到與做不到的要說清楚：
// · 錄音用瀏覽器自己的語音辨識。能在裝置上辨識就在裝置上；不行的話聲音會經過瀏覽器廠商，所以第一次一定先問。
// · 別人的語音只在裝置上轉。瀏覽器做不到就說做不到，不會偷偷送去別的地方。
// · 沒有伺服器端的語音轉文字。
import { h, btn } from '../social/kit.mjs';
import { prefs, cache } from '../social/net.mjs';
import { record, voice } from '../social/media.mjs';
import { cues, words, pack, repack, at, MAX } from './say.mjs';

const Rec = window.SpeechRecognition || window.webkitSpeechRecognition, modern = !!Rec && 'available' in Rec;   // 新版才收得了指定的聲音、才能指定只在裝置上辨識
const lang = () => { let l = ''; try { l = localStorage.getItem('warmth.lang') || ''; } catch { /* 讀不到就用網頁的 */ } l ||= document.documentElement.lang || navigator.language || 'zh-Hant'; return /^zh/i.test(l) ? (/hans|cn|sg/i.test(l) ? 'zh-CN' : 'zh-TW') : { ja: 'ja-JP', ko: 'ko-KR', en: 'en-US' }[l.split('-')[0]] || l; };
const local = async (l) => { if (!modern) return ''; try { return await Promise.race([Rec.available({ langs: [l], processLocally: true }), new Promise((r) => setTimeout(r, 1500, ''))]); } catch { return ''; } };   // 有些瀏覽器問了不回答：等一下就當作沒有，不讓錄音按了沒反應
const WHY = { 'not-allowed': '沒有語音辨識權限', 'service-not-allowed': '這個瀏覽器不提供語音辨識', network: '辨識服務連不上', 'audio-capture': '麥克風正在錄音，無法同時辨識', 'language-not-supported': '不支援這個語言' };

/** 聽一段聲音。track 給了就聽那一軌（新版瀏覽器），沒有就聽麥克風。回傳 { cues, live, why, stop() } */
function listen({ track, onDevice }) {
  const e = { cues: [], live: '', why: '', on: true }, t0 = performance.now(); let first = [], rec = null, last = 0, end; const over = new Promise((r) => { end = r; });
  const go = () => {
    rec = new Rec(); rec.continuous = true; rec.interimResults = true; rec.lang = lang(); if (onDevice) rec.processLocally = true; first = [];
    rec.onresult = (ev) => {
      const now = (performance.now() - t0) / 1000; e.live = '';
      for (let i = ev.resultIndex; i < ev.results.length; i++) {
        first[i] ??= Math.max(e.cues.at(-1)?.t || 0, now - .7); const text = ev.results[i][0].transcript.trim();   // 第一個字出來的時候，人大約早半秒多開口
        if (!ev.results[i].isFinal) e.live += text; else if (text) e.cues.push({ t: first[i], text });
      }
    };
    rec.onerror = (ev) => { if (ev.error in WHY) { e.why = WHY[ev.error]; e.on = false; } };
    rec.onend = () => { if (e.on && performance.now() - last > 400) { last = performance.now(); try { go(); return; } catch { /* 起不來就停 */ } } end(); };   // 安靜太久有些瀏覽器會自己停，還在錄就接著聽
    if (track && modern) rec.start(track); else rec.start();
  };
  try { last = performance.now(); go(); } catch { e.why = '這個瀏覽器不提供語音辨識'; e.on = false; end(); }
  e.stop = async () => { e.on = false; try { rec?.stop(); } catch { /* 已經停了 */ } await Promise.race([over, new Promise((r) => setTimeout(r, 1500))]); if (e.live) { e.cues.push({ t: e.cues.at(-1)?.t || 0, text: e.live }); e.live = ''; } return e; };
  return e;
}

export default function (X) {
  const { S } = X, box = cache('heard', 200000);   // 我自己轉出來的文字：只在這台裝置
  const heard = (m) => (m.id ? box.get()?.[m.id] || '' : ''), keep = (id, t) => { const all = { ...box.get(), [id]: t }, ks = Object.keys(all); while (ks.length > 80) delete all[ks.shift()]; box.set(all); };
  const text = (m) => m.meta?.caption || heard(m), busy = new Map();
  X.sayText = (m) => text(m);

  /** 泡泡裡的字幕：平常照「轉文字」開關；播放時自己打開，念到哪句亮哪句 */
  X.sayNode = (m, C, open) => {
    const wait = busy.get(m.id), cap = text(m); if (wait) return { el: h('p.lkr-say', { role: 'status' }, '轉成文字中…') }; if (!cap) return null;
    const list = cues(cap), rows = list?.map((c) => h('span', c.text)), el = h('p.lkr-say', { 'data-no-hans': '', hidden: !open, class: [list && 'cues'] }, list ? rows : words(cap)); let now = -2;
    return { el, at(sec, on) {
      if (on && el.hidden) { el.hidden = false; }
      if (!list) return; const i = on || sec ? at(list, sec) : -2; if (i === now) return; now = i; el.classList.toggle('run', i > -2); rows.forEach((r, j) => r.classList.toggle('on', j === i));
    } };
  };
  X.salt((m) => (X.isRec?.(m) ? (busy.has(m.id) ? 'w' : '') + (m.meta.caption ? '' : heard(m).length) : ''));

  // ---------- 錄音 ----------
  X.act('record', async () => {
    const C = S.chat, stage = X.sheets(); if (!C) return; X.setPanel('');
    if (!navigator.mediaDevices?.getUserMedia || !window.MediaRecorder) return X.toast('這台裝置不能錄音');
    const dev = Rec ? await local(lang()) === 'available' : false; let on = !!Rec && prefs.peek('captions');
    if (Rec && on == null) {
      const ask = stage.sheet({ title: '同時產生字幕？', body: h('p.so-lead', dev ? '聲音只在這台裝置上辨識。傳送前可以修改字幕。' : '聲音會交給瀏覽器的語音辨識服務（Google、Apple 或 Microsoft）。傳送前可以修改字幕。'), foot: (s) => [btn('不用', () => s.close(false)), btn('產生字幕', () => s.close(true), { kind: 'main' })] });
      on = await ask.done; if (typeof on !== 'boolean') return; prefs.set('captions', on);   // 按叉叉、點旁邊是「先不錄」，不是「以後都不要字幕」
    }
    let ear = null; const said = () => (!ear ? '聽寫中…' : ear.why ? '沒有字幕：' + ear.why : (ear.cues.at(-1)?.text || '') + (ear.live ? ' ' + ear.live : '') || '聽寫中…');   // 錄音面板每 0.1 秒重畫，會自己更新
    const out = await record(stage, { title: '錄音', onstart(media) { ear?.stop(); ear = on ? listen({ track: media.getAudioTracks()[0], onDevice: dev }) : null; },
      below(mode) { if (!on) return null; if (mode === 'done') { ear?.stop(); return null; } return h('p.lkr-hear', { 'data-no-hans': '' }, said()); } });
    if (ear) await ear.stop(); if (!out || S.chat !== C) return;
    let caption = ''; if (on) { caption = await edit(stage, out, ear); if (caption == null || S.chat !== C) return; }
    const [head, data] = out.data.split(','); X.queue('asset', '', { name: '語音訊息', mime: /^data:([^;,]+)/.exec(head)[1], data, rec: true, dur: out.secs, ...(caption ? { caption } : {}) });
  });
  /** 送出前聽一遍、改字幕。回傳字幕（可以是空的），取消是 null */
  async function edit(stage, out, ear) {
    const list = ear?.cues.length ? ear.cues : null; let v = list ? list.map((c) => c.text).join('\n') : '';
    const s = stage.sheet({ title: '語音字幕', body: () => [h('div.lkr-hearing', { key: 'v' }, voice(out.data, out.secs, { wave: out.wave, key: 'v' })),
      h('textarea.so-area', { key: 't', rows: 4, maxlength: MAX - 200, value: v, placeholder: '寫下這段語音的內容', 'aria-label': '字幕', oninput: (e) => { v = e.target.value; } }),
      !list && h('p.lkr-hint', { key: 'h' }, ear?.why ? ear.why + '，可以自己輸入。' : '沒有辨識到文字，可以自己輸入。')],
    foot: (l) => btn('傳送', () => l.close(repack(v, list)), { kind: 'main', block: true }) });
    const r = await s.done; return typeof r === 'string' ? r : null;
  }

  // ---------- 收到的語音轉成文字：只在裝置上 ----------
  const cant = (text) => X.sheets().sheet({ title: '無法轉成文字', body: h('p.so-lead', text), foot: (l) => btn('知道了', () => l.close(), { kind: 'main', block: true }) });
  X.menu(({ C, m, push }) => { if (X.isRec?.(m) && m.id && !text(m) && !busy.has(m.id)) push('轉成文字', () => read(C, m).catch(X.fail), { id: 'totext', icon: 'captions' }); });
  async function read(C, m) {
    const l = lang(); let st = await local(l);
    if (st === 'downloadable' || st === 'downloading') { X.toast('下載語音包…'); try { if (await Rec.install({ langs: [l], processLocally: true })) st = 'available'; } catch { st = ''; } }
    if (st !== 'available') return cant('這個瀏覽器不支援裝置端語音辨識。為了隱私，對方的語音不會傳到雲端。');
    busy.set(m.id, 1); if (S.chat === C) X.touch(m); let ac = null, a = null;
    try {
      const url = await X.voiceURL(m.id); a = new Audio(url); ac = new (window.AudioContext || window.webkitAudioContext)(); const to = ac.createMediaStreamDestination(); ac.createMediaElementSource(a).connect(to); await ac.resume();   // 接到辨識，不從喇叭放出來
      const ear = listen({ track: to.stream.getAudioTracks()[0], onDevice: true }), end = new Promise((ok, no) => { a.onended = ok; a.onerror = () => no(new Error('這段語音播不出來')); setTimeout(ok, ((m.meta.dur || 60) + 8) * 1000); }); await a.play(); await end;
      await new Promise((r) => setTimeout(r, 900)); await ear.stop(); if (ear.why && !ear.cues.length) return cant(ear.why + '。');
      if (!ear.cues.length) return X.toast('沒有辨識到文字');
      keep(m.id, ear.cues.length > 1 ? pack(ear.cues) : ear.cues[0].text); C.voiceOpen['m' + m.id] = true;
    } finally { a?.pause(); ac?.close?.().catch(() => {}); busy.delete(m.id); if (S.chat === C) X.touch(m); }
  }
  X.info(() => ({ at: 'tail', node: h('div.lk-list', Rec ? X.sw('語音字幕', '', prefs.peek('captions') === true, 'captions') : X.kv('語音字幕', '瀏覽器不支援')) }));
  X.act('captions', (b) => { const on = b.getAttribute('aria-checked') !== 'true'; b.setAttribute('aria-checked', String(on)); prefs.set('captions', on); });
}
