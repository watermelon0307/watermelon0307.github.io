// 傳給大家與收下回覆。連結填的、群組裡回號碼的，都收得進來。
import { html, useState, useEffect } from '../../core/lib.mjs';
import { store } from '../../core/store.mjs';
import { Btn, Area, Note, Spinner, Field, Toggle, sheet, copyText, toast, loadCSS } from '../../core/ui.mjs';
import { linkOf } from '../forms/send.mjs';
import { loadQR, QR, QR_MAX } from '../forms/fill/qr.mjs';
import { receiveText, summary, openBox } from '../forms/receive.mjs';
import { formFor, whenOf, whenText, placeOf, titleFor, vote } from './model.mjs';
import { parseReplies, slotLabel } from './poll.mjs';

loadCSS(new URL('./style.css', import.meta.url).href);
export const openShare = (id, kind) => sheet(() => html`<${Share} id=${id} kind=${kind} />`, { title: kind === 'poll' ? '問大家哪天可以' : '問大家會不會來', size: 'm', center: true });
/** 群組用的文字版：不想點連結的人回號碼就好 */
export const pollText = (g) => `${titleFor(g)}，哪幾天可以？${g.place ? `\n地點：${g.place}` : ''}\n${g.slots.map((s, i) => `${i + 1}. ${slotLabel(s)}`).join('\n')}\n回我「名字：號碼」就好，例如「小安：1、3」`;
export const inviteText = (g) => [`${titleFor(g)}`, whenText(whenOf(g)), placeOf(g), g.desc, '會來的話回我一聲，要多帶幾個人也跟我說'].filter(Boolean).join('\n');
function Share({ id, kind }) {
  const g = store.get(id), [s, set] = useState({}), [qr, setQr] = useState(false), [busy, setBusy] = useState(false), form = () => store.peek(kind === 'poll' ? store.peek(id).pollId : store.peek(id).rsvpId), build = async () => { try { const v = await linkOf(formFor(store.peek(id), kind)); set(v.why ? { err: v.why } : { url: v.url, auto: form()?.back?.way === 'ntfy' }); } catch (e) { set({ err: e.message }); } };
  useEffect(() => { build(); loadQR().then(() => setQr(true)).catch(() => {}); }, []); const text = kind === 'poll' ? pollText(g) : inviteText(g), copy = async (t, say) => { if (await copyText(t)) toast(say); }, share = () => navigator.share({ title: titleFor(g), text: titleFor(g), url: s.url }).catch((e) => { if (e.name !== 'AbortError') copy(s.url, '複製好了'); });
  const auto = async (on) => { setBusy(true); try { const f = form(); if (on) await openBox(f, f.back?.url || 'https://ntfy.sh'); else store.update(f.id, { back: { way: 'code' } }, { undo: false }); await build(); } catch (e) { toast(e.message, { tone: 'bad' }); } setBusy(false); };
  return html`<div class="ev-share">${s.err ? html`<${Note} tone="warn">${s.err}</${Note}>` : !s.url ? html`<${Spinner} />` : html`<div class="ev-link"><div><p>${kind === 'poll' ? '點開連結，勾一勾哪天可以。' : '點開連結，回會不會來、帶幾個人。'}</p>${navigator.share && html`<${Btn} kind="primary" icon="share" onClick=${share}>傳連結</${Btn}>`}<${Btn} kind=${navigator.share ? 'soft' : 'primary'} icon="copy" onClick=${() => copy(s.url, '連結複製好了，貼到群組就可以')}>複製連結</${Btn}></div>${qr && s.url.length <= QR_MAX && html`<div class="ev-qr"><${QR} text=${s.url} size=${132} label="連結的 QR 碼" /></div>`}</div>
      <${Field} label="填完自動送回來" hint=${s.auto ? '經過 ntfy，內容先加密，只有這台打得開。ntfy.sh 大約只留 12 小時，記得每天打開芝芝。' : '關著的話，對方填完會拿到一段回覆，傳給你再貼進來。'} row><${Toggle} on=${!!s.auto} disabled=${busy} label="填完自動送回來" onChange=${auto} /></${Field}>`}
    <section><h3 class="ev-h3">或是貼一段文字到群組</h3><pre>${text}</pre><div class="ev-acts"><${Btn} icon="copy" onClick=${() => copy(text, '文字複製好了')}>複製文字</${Btn}><${Btn} kind="plain" icon="inbox" onClick=${() => openTake(id)}>收下回覆</${Btn}></div></section></div>`;
}
export const openTake = (id) => sheet(({ close }) => html`<${Take} id=${id} close=${close} />`, { title: '收下回覆', size: 'm', center: true });
export async function takeReplies(id, text) {
  let n = 0, say = ''; if (/CZ1[pz]/.test(text)) { const r = summary(await receiveText(text)); if (!r.ok) throw new Error(r.text); say = r.text; }
  const g = store.peek(id), l = whenOf(g) ? [] : parseReplies(text.replace(/CZ1[pz][\w\-.\s]+\.[0-9a-f]{8}/g, ''), g.slots || []); if (l.length) store.tx(`收下 ${l.length} 個人的時間`, () => { for (const p of l) { const me = (g.votes || []).find((v) => v.me && v.name === p.name); vote(store.peek(id), me || { name: p.name }, p.when); n++; } });
  if (!n && !say) throw new Error(g.slots?.length && !whenOf(g) ? '看不出是誰、哪幾天可以。一行一個人，像「小安：1、3 可以」。' : '沒有找到回覆代碼。請對方在填完的那一頁按「複製回覆」，再整段貼過來。'); return [say, n && `登記了 ${l.map((p) => p.name).join('、')}`].filter(Boolean).join('；');
}
function Take({ id, close }) {
  const g = store.get(id), [text, set] = useState(''), [err, setErr] = useState(''), poll = !whenOf(g) && g.slots?.length, l = poll ? parseReplies(text, g.slots) : [], go = async () => { try { toast(await takeReplies(id, text), { tone: 'ok', undo: !/CZ1/.test(text) }); close(); } catch (e) { setErr(e.message); } };
  return html`<div class="cz-form"><${Area} rows=${6} auto value=${text} onInput=${(v) => { set(v); setErr(''); }} placeholder=${poll ? '小安：1、3 可以\n阿哲 都可以\n或是貼上對方傳來的回覆' : '貼上對方傳來的回覆'} />${l.length > 0 && html`<p class="ev-fine">看得懂 ${l.length} 個人：${l.map((p) => `${p.name}（${g.slots.map((s, i) => (p.when[s.id] === 'y' ? i + 1 : 0)).filter(Boolean).join('、') || '都不行'}）`).join('、')}</p>`}${err && html`<${Note} tone="warn">${err}</${Note}>`}<${Btn} kind="primary" block disabled=${!text.trim()} onClick=${go}>收下</${Btn}></div>`;
}
