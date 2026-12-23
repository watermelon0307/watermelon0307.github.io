// AI 生成表情：寫一句話，用自己在「AI 設定」填的生圖服務畫一張；看過、按了「用這張」才進「加進表情包」那一頁（可以去背景、加字、改放哪一包）。
//   drawSticker(stage, 包｜null)
// 送出去的只有這一句話和風格，聊天內容不會帶過去；畫圖走 App 裡的 /api/settings/image/sticker（同一份金鑰、同一個每日上限）。
import { h, btn, chips, css, empty, field, input, waiting } from '../social/kit.mjs';
import { addStickers } from './packs.mjs';
await css(import.meta.url, './packs.css');

const LOOK = [['手繪線條', '手繪'], ['Q 版大頭', 'Q 版'], ['水彩', '水彩'], ['像素畫', '像素'], ['黏土立體', '黏土']];
const api = (path = '', body) => (window.WOS?.api ? window.WOS.api('/api/settings/image' + path, body && { body }) : Promise.reject(new Error('offline')));
const D = { t: '', look: LOOK[0][0], img: '', busy: false, bad: '' }; let conf = null, show = () => {};   // 畫一張要花錢：不小心關掉，再打開還在

const draw = async () => {
  if (D.busy || !D.t.trim() || !conf?.left) return; D.busy = true; D.bad = ''; show();
  try { const r = await api('/sticker', { desc: D.t, look: D.look }); D.img = r.data; conf.left = r.left; }
  catch (e) { const why = e.data?.why; D.bad = e.message === 'offline' ? '請從餘溫主畫面打開' : e.message; if (why === 'cap') conf.left = 0; if (why === 'not-configured') conf.on = false; }
  finally { D.busy = false; show(); }
};
export async function drawSticker(stage, to = null) {
  conf = null;
  const s = stage.sheet({ title: 'AI 生成表情', body: () => (!conf ? waiting() : !conf.on
    ? empty({ small: true, icon: 'image-plus', title: '還沒設定生圖服務', text: '填好網址、金鑰和模型就能用', action: { label: '去設定', onclick: () => { s.close(); window.WOS?.go?.('AI.html#photos'); } } })
    : [h('div.sk-ai', { key: 'pic', class: D.busy && 'busy', role: 'status' }, D.img && !D.busy ? h('img', { src: D.img, alt: D.t }) : h('p', D.busy ? '繪製中…' : '畫好會出現在這裡')),
      field('畫什麼', input({ key: 't', value: D.t, max: 80, placeholder: '貓咪比讚', enter: 'go', oninput: (x) => { D.t = x; if (D.bad) { D.bad = ''; s.redraw(); } foot(); }, onenter: draw }), { key: 'f', error: D.bad, hint: '用你的生圖服務，今天還能畫 ' + conf.left + ' 張' }),
      chips(LOOK, D.look, (x) => { D.look = x; s.redraw(); }, { key: 'look', label: '風格' })]) });
  const foot = () => (conf?.on ? s.foot(btn(D.busy ? '繪製中…' : D.img ? '再畫一張' : '生成', draw, { kind: D.img ? 'soft' : 'main', icon: 'sparkles', disabled: D.busy || !D.t.trim() || !conf.left }), D.img && btn('用這張', use, { kind: 'main', disabled: D.busy })) : s.foot());
  const use = stage.run(async () => { const b = await (await fetch(D.img)).blob(); s.close(new File([b], 'ai.' + b.type.split('/')[1], { type: b.type })); });
  show = () => { if (s.open) { s.redraw(); foot(); } };
  api().then((r) => { conf = { on: !!r?.configured, left: Math.max(0, (r?.dailyCap || 0) - (r?.usedToday || 0)) }; }, () => { conf = { on: false, left: 0 }; }).then(show);
  const file = await s.done; if (file instanceof File && await addStickers(stage, to, [file])) Object.assign(D, { t: '', img: '' });
}
