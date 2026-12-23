// 填完之後怎麼傳回去（連結與單一檔案共用）。這裡沒有伺服器：能自動送就送，送不出去或沒設定就給對方一段代碼。
import { html, useState, useEffect } from '../../../core/lib.mjs';
import { ANSWER, pack, lock, cut } from './pack.mjs';
import { textOf } from './logic.mjs';
import { loadQR, QR, QR_MAX } from './qr.mjs';
import { Ic } from './controls.mjs';

const idOf = () => [...crypto.getRandomValues(new Uint8Array(9))].map((b) => b.toString(36).padStart(2, '0')).join('').slice(0, 14);
/** 一份回覆的內容：f 是哪一份表單，r 是這一份的編號（重複貼上不會多一筆） */
export const parcel = (form, answers, info) => ({ v: 1, f: form.id, r: idOf(), at: new Date().toISOString(), ms: Math.round(info?.ms || 0), a: answers });
export const messageOf = (form, code) => `《${form.title || '表單'}》的回覆\n${code}`;
const nameIn = (form, answers) => { const q = (form.questions || []).find((x) => x.type === 'short' && /姓名|名字|稱呼|你是誰/.test(x.title || '')) || (form.questions || []).find((x) => x.type === 'short'); return String((q && answers[q.id]) || '').replace(/[\\/:*?"<>|\s]+/g, ' ').trim().slice(0, 20); };
const fileOf = (form, answers, text) => new File([text], `回覆 ${[form.title, nameIn(form, answers)].filter(Boolean).join(' ').slice(0, 40)}.txt`, { type: 'text/plain' });
/** 送到 ntfy：先加密再切段，一段一段送。中途失敗會丟出錯誤，由畫面改用代碼。 */
export async function sendTopic({ url, topic, pub }, code) {
  const id = idOf(), box = await lock(pub, code), parts = cut(id, box); if (parts.length > 12) throw Object.assign(new Error('這份回覆比較大（可能有照片），不能自動送。'), { big: true });
  for (const p of parts) { const stop = new AbortController(), t = setTimeout(() => stop.abort(), 15000); try { const r = await fetch(`${url.replace(/\/+$/, '')}/${topic}`, { method: 'POST', body: p, signal: stop.signal }); if (!r.ok) throw new Error(r.status === 429 ? '現在太多人在送，等一分鐘再試。' : '對方的收件處沒有收下。'); } catch (e) { throw e instanceof TypeError || e.name === 'AbortError' ? new Error('沒有送出去，可能是網路不通。') : e; } finally { clearTimeout(t); } }
}
const readable = (form, answers) => (form.questions || []).filter((q) => answers[q.id] !== undefined).map((q) => `${q.title}：${textOf(q, answers[q.id])}`).join('\n');
const copy = async (text) => { try { await navigator.clipboard.writeText(text); return true; } catch { const t = Object.assign(document.createElement('textarea'), { value: text }); document.body.append(t); t.select(); const ok = document.execCommand('copy'); t.remove(); return ok; } };
function save(file) { const u = URL.createObjectURL(file), a = Object.assign(document.createElement('a'), { href: u, download: file.name }); document.body.append(a); a.click(); a.remove(); setTimeout(() => URL.revokeObjectURL(u), 4000); }

export function Deliver({ form, answers, more, zip }) {
  const back = form.back || {}, who = form.from || '出題的人', [code, setCode] = useState(''), [state, setState] = useState(back.way === 'ntfy' ? 'sending' : 'hand'), [say, setSay] = useState(''), [qr, setQr] = useState(false);
  useEffect(() => { let live = true; pack(ANSWER, more, zip).then((c) => { if (live) setCode(c); }).catch(() => { if (live) setSay('這個瀏覽器太舊，做不出回覆代碼。請換一個瀏覽器再填一次。'); }); return () => { live = false; }; }, []);
  const auto = async () => { setState('sending'); setSay(''); try { await sendTopic(back, code); setState('sent'); } catch (e) { setSay(e.message); setState('hand'); } };
  useEffect(() => { if (code && back.way === 'ntfy') auto(); }, [code]);
  if (state === 'sending') return html`<p class="ff-way">正在送回給${who}…</p>`; if (state === 'sent') return html`<p class="ff-way is-ok">已經送回給${who}了，可以關掉這一頁。</p>`;
  if (!code) return say ? html`<p class="ff-err">${say}</p>` : html`<p class="ff-way">整理中…</p>`;
  const text = messageOf(form, code), file = fileOf(form, answers, text), big = code.length > 6000, small = code.length <= QR_MAX, canFile = !!navigator.canShare?.({ files: [file] }), canShare = !!navigator.share;
  const share = async () => { try { await navigator.share(big ? { files: [file], title: form.title } : { text }); setSay('傳出去了就完成了。'); } catch (e) { if (e.name !== 'AbortError') setSay('這裡不能直接分享，請用下面的方法。'); } }, copied = async () => setSay((await copy(text)) ? `複製好了，貼給${who}就完成了。` : '沒有複製成功，請改用下載檔案。'), down = () => { save(file); setSay(`存成檔案了，把它傳給${who}就完成了。`); };
  const mail = back.way === 'mail' && back.email, letter = `mailto:${encodeURIComponent(back.email || '').replace(/%40/g, '@')}?subject=${encodeURIComponent(`《${form.title}》的回覆`)}&body=${encodeURIComponent(big ? '（回覆的檔案在附件）' : `${readable(form, answers)}\n\n${code}`)}`;
  return html`<div class="ff-give"><p class="ff-way">${say && state === 'hand' && back.way === 'ntfy' && !/完成/.test(say) ? say + '請' : '還差一步，'}把這份回覆傳回給${who}。</p>
    ${mail && html`<a class="ff-btn" href=${letter} onClick=${() => { if (big) down(); setSay(big ? '信件打開後，把剛剛存下來的檔案附上去再寄。' : '信件打開後按寄出就完成了。'); }}><${Ic} n="mail" size=${18} />用 Email 寄回</a>`}
    ${!mail && (canShare && (!big || canFile) ? html`<button type="button" class="ff-btn" onClick=${share}><${Ic} n="share" size=${18} />傳送回覆</button>` : big ? html`<button type="button" class="ff-btn" onClick=${down}><${Ic} n="save" size=${18} />存成檔案</button>` : html`<button type="button" class="ff-btn" onClick=${copied}><${Ic} n="copy" size=${18} />複製回覆</button>`)}
    <div class="ff-ways">${back.way === 'ntfy' && html`<button type="button" class="ff-link" onClick=${auto}>再送一次</button>`}${!big && (canShare || mail) && html`<button type="button" class="ff-link" onClick=${copied}>複製代碼</button>`}${!(big && !canShare && !mail) && html`<button type="button" class="ff-link" onClick=${down}>存成檔案</button>`}${small && html`<button type="button" class="ff-link" onClick=${async () => { try { await loadQR(); setQr(!qr); } catch (e) { setSay(e.message); } }}>${qr ? '收起 QR' : '給對方掃 QR'}</button>`}</div>
    ${qr && html`<div class="ff-qrbox"><${QR} text=${code} size=${220} label="這份回覆的 QR 碼" /></div>`}${say && !(back.way === 'ntfy' && !/完成/.test(say)) && html`<p class="ff-way is-ok" role="status">${say}</p>`}</div>`;
}
