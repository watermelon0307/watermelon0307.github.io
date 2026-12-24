// 名片外觀的小面板：動態、音樂、自訂樣式。編輯名片與自由排版共用。
//   openFx(stage, { v, set, card })      openMusic(stage, { v, set })      openCSS(stage, { v, set, card })
//   say(look)  設定列右邊的一句話：{ fx, music, css }
import { h, btn, textBtn, list, switchRow, chips, segmented, field, input, area, css, icon, time } from '../social/kit.mjs';
import { pick, putMedia } from '../social/media.mjs';
import { parseCSS, toText, SEL, MAX_RULES } from './safecss.mjs';
import { FX, fxLayer } from './extras.mjs';
import { renderCard, hold } from './render.mjs';
await css(import.meta.url, './studio.css');

export const say = (L = {}) => ({ fx: L.fx?.k ? FX[L.fx.k]?.[0] || '已開啟' : '關閉', music: L.music?.snd ? L.music.t || '已設定' : '未設定', css: L.css?.length ? L.css.length + ' 項' : '未設定' });
const calm = () => matchMedia('(prefers-reduced-motion: reduce)').matches || document.documentElement.classList.contains('wk-lite');

// ---------- 動態 ----------
export function openFx(stage, { v, set }) {
  let d = v?.k ? { ...v } : null; const put = (x) => { d = x; set(d); s.redraw(); };
  const s = stage.sheet({ title: '背景動態', body: () => [
    h('div.lk-fx', { key: 'see' + JSON.stringify(d), 'aria-hidden': 'true' }, d && !calm() ? fxLayer(d, 'see') : h('span', d ? '已開啟減少動態，不會播放' : '未開啟')),
    chips([['', '關閉'], ...Object.entries(FX).map(([k, x]) => [k, x[0]])], d?.k || '', (k) => put(k ? { n: d?.n || 2, k } : null), { key: 'k', label: '動態' }),
    d && h('div.sd-pair', { key: 'n' }, segmented([[1, '少'], [2, '適中'], [3, '多']], d.n || 2, (n) => put({ ...d, n }), { name: 'fxn', label: '數量' }), h('label.sd-fxhue', { style: { '--c': d.c || FX[d.k][1] } }, h('input', { type: 'color', value: d.c || FX[d.k][1], 'aria-label': '顏色', onchange: (e) => put({ ...d, c: e.currentTarget.value }) }))),
    h('p.so-note', { key: 't' }, '觀看者可關閉動態。')
  ], foot: btn('完成', () => s.close(), { kind: 'main' }) });
  return s.done;
}

// ---------- 音樂 ----------
const MIME = { 'audio/mp3': 'audio/mpeg', 'audio/x-m4a': 'audio/mp4', 'audio/m4a': 'audio/mp4', 'audio/x-wav': 'audio/wav', 'audio/wave': 'audio/wav', 'audio/vnd.wave': 'audio/wav', 'audio/x-aac': 'audio/aac', 'audio/aacp': 'audio/aac', 'application/ogg': 'audio/ogg' };
const lengthOf = (b) => new Promise((ok) => { const u = URL.createObjectURL(b), a = new Audio(), end = (x) => { URL.revokeObjectURL(u); ok(x); }; a.onloadedmetadata = () => end(Number.isFinite(a.duration) ? Math.round(a.duration) : 0); a.onerror = () => end(-1); setTimeout(() => end(0), 6000); a.preload = 'metadata'; a.src = u; });
export function openMusic(stage, { v, set }) {
  let d = v?.snd ? { ...v } : { t: v?.t, by: v?.by }, file = null, ok = !!v?.ok, busy = 0;
  const take = async () => {
    const [f] = await pick({ accept: 'audio/*,.mp3,.m4a,.wav,.ogg,.aac' }); if (!f) return;
    const type = MIME[f.type] || f.type || (/\.mp3$/i.test(f.name) ? 'audio/mpeg' : /\.m4a$/i.test(f.name) ? 'audio/mp4' : ''); if (!/^audio\/(webm|mp4|mpeg|ogg|aac|wav)$/.test(type)) return stage.toast('僅支援 MP3、M4A、WAV、OGG');
    if (f.size > 2097152) return stage.toast('音樂最大 2 MB，這個檔案 ' + (f.size / 1048576).toFixed(1) + ' MB'); const b = new Blob([f], { type }), secs = await lengthOf(b); if (secs < 0) return stage.toast('無法讀取這個檔案');
    file = { b, name: f.name }; ok = false; d = { t: d.t || f.name.replace(/\.[^.]+$/, '').slice(0, 40), by: d.by, secs }; s.redraw(); foot();
  };
  const done = stage.run(async () => { if (file) { busy = .02; s.redraw(); try { d.snd = await putMedia(file.b, { name: file.name, secs: d.secs }, (x) => { busy = x; s.redraw(); }); file = null; } finally { busy = 0; if (s.open) s.redraw(); } } set({ snd: d.snd, secs: d.secs || 0, ok: true, ...(d.t?.trim() ? { t: d.t.trim() } : {}), ...(d.by?.trim() ? { by: d.by.trim() } : {}) }); s.close(); });
  const has = () => file || d.snd, foot = () => s.foot(has() ? [btn('更換檔案', take), btn('完成', done, { kind: 'main', disabled: !ok })] : btn('選擇音樂', take, { kind: 'main', icon: 'upload' }));
  const s = stage.sheet({ title: '背景音樂', right: v?.snd && textBtn('移除', () => { set(null); s.close(); }), body: () => has() ? [
    h('p.sd-mp3', { key: 'f' }, icon('music', 20), h('span.so-clip', file?.name || d.t || '已上傳'), d.secs > 0 && h('time', time.track(d.secs))), busy > 0 && h('p.so-note', { key: 'b', role: 'status' }, '上傳中 ' + Math.round(busy * 100) + '%'),
    field('曲名', input({ value: d.t || '', max: 40, oninput: (t) => { d.t = t; } }), { key: 't' }), field('歌手', input({ value: d.by || '', max: 40, placeholder: '選填', oninput: (t) => { d.by = t; } }), { key: 'by' }),
    h('div.lk-own', { key: 'own' }, list(switchRow({ key: 'ok', title: '我有權使用', sub: '自己創作或已取得授權', on: ok, onchange: (x) => { ok = x; foot(); } })))
  ] : h('p.so-lead', '可上傳 2 MB 以內的音樂，由觀看者手動播放。') });
  foot(); return s.done;
}

// ---------- 自訂樣式 ----------
const SAMPLE = '.name {\n  letter-spacing: 0.12em;\n  color: #3b4a68;\n}\n\n.tag {\n  border: 1px solid #aebbd0;\n  border-radius: 20px;\n  padding: 4px;\n}';
export function openCSS(stage, { v, set, card, parts = SEL }) {   // 沒給 card（個人主頁）：不畫名片預覽，零件用 parts
  let text = toText(v), got = parseCSS(text), el = null, key = 0; const eg = parts.tag ? SAMPLE : SAMPLE.replace('.tag', '.cover');
  return stage.push((w) => {
    w.title('自訂樣式'); w.el.classList.add('lk-css'); if (card) { const top = h('div.lk-see'); w.head.after(top); el = renderCard({ ...card, look: { ...card.look, css: got.rules } }, { size: 'thumb', now: true }); top.append(h('div', el)); }
    const run = (t) => { text = t; got = parseCSS(t); el?.update({ ...card, look: { ...card.look, css: got.rules } }); w.redraw(); };
    const add = (k) => { const a = w.inner.querySelector('textarea'), put = (text.trim() ? text.replace(/\s*$/, '\n\n') : '') + '.' + k + ' {\n  \n}'; key++; run(put); requestAnimationFrame(() => { const b = w.inner.querySelector('textarea') || a; b.focus(); b.setSelectionRange(put.length - 2, put.length - 2); }); };
    w.right(textBtn('完成', () => { set(got.rules.length ? got.rules : null); w.ask = null; w.close(); }));
    w.guard(async () => { if (toText(got.rules) === toText(v) && !got.bad.length) return true; const a = await stage.choose({ title: '尚未套用', items: [{ id: 'ok', title: '套用並離開' }, { id: 'no', title: '不套用', bad: true }] }); if (a === 'ok') set(got.rules.length ? got.rules : null); return !!a; });
    w.draw(() => [
      h('div.sd-code', { key: 'c' + key }, area({ value: text, max: 6000, rows: 9, tall: 420, label: '樣式', placeholder: eg, oninput: run })),
      got.bad.length > 0 && h('ul.lk-bad', { key: 'bad', 'aria-label': '未套用' }, got.bad.slice(0, 12).map((b, i) => h('li', { key: i }, h('i', '第 ' + b.n + ' 行'), h('code', b.text), h('span', card ? b.why : b.why.replace('請用自由排版', '不能在這裡改'))))),
      h('p.so-note', { key: 'n', role: 'status' }, got.rules.length ? '已套用 ' + got.rules.length + ' 個零件' + (got.bad.length ? '，' + got.bad.length + ' 行未套用' : '') : got.bad.length ? got.bad.length + ' 行未套用' : '最多 ' + MAX_RULES + ' 個零件'),
      !text.trim() && btn('載入範例', () => { key++; run(eg); }, { key: 'sample', small: true }),
      h('div.fe-lb', { key: 'l' }, '加入零件'), h('div.so-chips', { key: 'sel' }, Object.entries(parts).map(([k, x]) => h('button.so-chip', { key: k, onclick: () => add(k) }, x[0], h('small', '.' + k))))
    ]);
  });
}
export { hold };
