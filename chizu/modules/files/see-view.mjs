// 「請芝芝看圖」：按之前先說會送出幾張、送到哪裡、大約多少；看好的描述可以自己改、可以刪。檔案櫃、相冊、素材庫共用。
import { html, signal, useState, useEffect } from '../../core/lib.mjs';
import { go } from '../../core/router.mjs';
import { Btn, EditText, Progress, TagField, confirm, sheet, toast, loadCSS } from '../../core/ui.mjs';
import { isLocal } from '../../ai/providers.mjs';
import { load, loaded, rowOf, tick } from './data.mjs';
import { MOST, blind, cost, describe, mayShow, saveScene, viewer } from './see.mjs';

loadCSS(new URL('./style.css', import.meta.url).href);
export const isPicture = (r) => r?.type === 'image' && !/^(?:svg|ico)$/.test(r.ext);
const Looking = ({ at, stop }) => html`<div class="fx-looking"><p>${at.value.name}</p><${Progress} value=${at.value.n} max=${at.value.of} label="看圖" /><footer><small>${at.value.n + 1} / ${at.value.of}</small><${Btn} size="s" onClick=${stop}>停止</${Btn}></footer></div>`;

/** ids 是檔案或照片的編號。沒有選到特定幾張時，看過的不重看 → 看好幾張 */
export async function seeImages(ids, { again = ids.length === 1 } = {}) {
  await load(); const why = blind(); if (why) { if (await confirm({ title: '現在沒辦法看圖', text: why.text, ok: why.go || '知道了', cancel: why.to ? '先不要' : '關掉', icon: 'scan-eye' }) && why.to) go(why.to); return 0; }
  const all = ids.map(rowOf).filter(isPicture), ok = all.filter(mayShow), fresh = again ? ok : ok.filter((r) => !r.scene), list = fresh.slice(0, MOST), p = viewer(), here = isLocal(p), n = list.length;
  if (!n) { toast(!all.length ? '沒有能看的圖' : ok.length ? '這些圖都看過了，搜尋得到' : '這張圖在鎖起來、或不給芝芝看的內容裡，不會送出去', { tone: all.length && ok.length ? undefined : 'warn' }); return 0; }
  const text = [`${n > 1 ? `這 ${n} 張圖` : '這張圖'}會${here ? `由這台裝置上的「${p.name}」看` : `縮小後送到「${p.name}」`}，寫成一段描述和幾個關鍵字，之後打字就搜尋得到。`, `${cost(n, p)}。`, ok.length < all.length && `有 ${all.length - ok.length} 張在鎖起來或不給芝芝看的內容裡，不會送。`, ok.length > fresh.length && `看過的 ${ok.length - fresh.length} 張不再送。`, fresh.length > n && `一次最多 ${MOST} 張，剩下 ${fresh.length - n} 張看完再按一次。`].filter(Boolean).join('');
  if (!await confirm({ title: n > 1 ? `請芝芝看 ${n} 張圖` : '請芝芝看這張圖', text, ok: here ? '開始看' : '送出去看', icon: 'scan-eye' })) return 0;
  const ctl = new AbortController(), at = signal({ n: 0, of: n, name: list[0].name }), box = n > 1 ? sheet(() => html`<${Looking} at=${at} stop=${() => ctl.abort()} />`, { title: '正在看圖', size: 's', center: true, sticky: true }) : null;
  try {
    const r = await describe(list, { signal: ctl.signal, step: (i, name) => { at.value = { n: i, of: n, name }; } }); if (!r.done.length) { toast(r.why || '停下來了，還沒看任何一張', { tone: r.why ? 'bad' : undefined }); return 0; }
    toast([n > 1 ? `看好 ${r.done.length} 張` : '看好了', '現在搜尋得到', r.stopped && '已經停止', r.failed && `${r.failed} 張沒看成：${r.why}`].filter(Boolean).join('，'), { icon: 'check', tone: r.failed ? 'warn' : undefined, undo: r.undo }); return r.done.length;
  } finally { box?.close(); }
}
/** 一張圖的描述：還沒有的可以自己寫，或請芝芝看 */
export function Scene({ id }) {
  const [busy, setBusy] = useState(false); useEffect(() => { load(); }, []); tick.value; const r = loaded.value && rowOf(id); if (!isPicture(r)) return null;
  const s = r.scene, ask = async () => { setBusy(true); try { await seeImages([r.id]); } finally { setBusy(false); } };
  return html`<div class="fx-scene"><${EditText} multiline tag="p" value=${s?.text || ''} placeholder="寫一句圖裡有什麼" onSave=${(text) => saveScene(r.id, { words: s?.words, text })} />${s && html`<${TagField} value=${s.words || []} placeholder="加關鍵字" onChange=${(words) => saveScene(r.id, { text: s.text, words })} />`}
    <footer><${Btn} size="s" icon="scan-eye" busy=${busy} onClick=${ask}>${s ? '重看一次' : '請芝芝看圖'}</${Btn}>${s && html`<${Btn} size="s" kind="plain" onClick=${() => { saveScene(r.id, null); toast('描述刪掉了', { undo: true }); }}>刪掉描述</${Btn}>`}</footer></div>`;
}
