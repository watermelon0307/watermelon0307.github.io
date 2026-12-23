// 寄給大家：先寫好一封，自己看過再寄。芝芝不會自己寄出去。
import { html, useState } from '../../core/lib.mjs';
import { Btn, Area, Field, Input, Chip, sheet, toast, copyText, download } from './kit.mjs';
import { store } from '../../core/store.mjs';
import { kindInfo, titleOf } from '../../core/registry.mjs';
import { nowISO, fmtShort } from '../../core/time.mjs';
import { actionsOf, quiet, whenOf } from './data.mjs';
import { peopleOf, recap } from './logic.mjs';

export const openDraft = (id) => sheet(({ close }) => html`<${Draft} id=${id} close=${close} />`, { title: '寄給大家', size: 'm' });
export function letterOf(m) { const w = whenOf(m); return { subject: `${titleOf(m)}　會議紀錄${w.startAt ? ` ${fmtShort(w.startAt)}` : ''}`, body: `大家好：\n\n這是「${titleOf(m)}」的紀錄，有漏掉或寫錯的直接回信告訴我。\n\n${recap(m, { when: w, actions: actionsOf(m) })}` }; }
// 網址太長，有些信件 App 會打不開或截掉
const LONG = 1800, urlOf = (to, s, b) => `mailto:${to.map(encodeURIComponent).join(',')}?subject=${encodeURIComponent(s)}&body=${encodeURIComponent(b)}`;
function Draft({ id, close }) {
  const m = store.get(id), first = letterOf(m), [s, setS] = useState(first.subject), [b, setB] = useState(first.body), able = peopleOf(m).filter((p) => p.email), none = peopleOf(m).filter((p) => !p.email && p.name !== '我'), [to, setTo] = useState(able.map((p) => p.email)), sent = () => quiet(id, { sentAt: nowISO() }, '準備寄出');
  const mail = async () => {
    // 信件模組註冊了草稿才交給它：能存草稿、接了信箱還能直接寄；沒有就交給裝置上的信件 App
    const post = kindInfo('maildraft').name !== 'maildraft' && await import('../mail/compose.mjs').catch(() => null); if (post?.openCompose) { sent(); close(); post.openCompose({ to: able.filter((p) => to.includes(p.email)).map((p) => ({ name: p.name, email: p.email })), subject: s, body: b }); return; }
    const url = urlOf(to, s, b); if (url.length < LONG) { sent(); location.href = url; return; } const ok = await copyText(b); location.href = urlOf(to, s, ''); sent(); toast(ok ? '內容比較長，已經複製好，貼到信裡就行' : '內容太長，請按「複製」再貼到信裡', { ms: 6000 }); };
  const share = async () => { try { await navigator.share({ title: s, text: b }); sent(); close(); } catch (e) { if (e.name !== 'AbortError') toast('分享不了，改用複製', { tone: 'warn' }); } };
  return html`<div class="cz-form">${(able.length > 0 || none.length > 0) && html`<${Field} label="寄給" hint=${none.length ? `${none.map((p) => p.name).join('、')} 沒有信箱，要自己加。` : ''}>${able.length > 0 && html`<div class="cz-chips">${able.map((p) => html`<${Chip} key=${p.id} on=${to.includes(p.email)} onClick=${() => setTo(to.includes(p.email) ? to.filter((x) => x !== p.email) : [...to, p.email])}>${p.name}</${Chip}>`)}</div>`}</${Field}>`}
    <${Field} label="主旨"><${Input} value=${s} onInput=${setS} aria-label="主旨" /></${Field}><${Field} label="內容"><${Area} value=${b} onInput=${setB} rows=${8} max=${300} aria-label="內容" /></${Field}>
    <${Btn} kind="primary" size="l" block icon="mail" onClick=${mail}>寫成信</${Btn}><div class="mt-pair"><${Btn} icon="copy" onClick=${async () => { const ok = await copyText(b); if (ok) sent(); toast(ok ? '複製好了' : '複製不了，長按文字自己選取', { tone: ok ? undefined : 'warn' }); }}>複製</${Btn}>${navigator.share ? html`<${Btn} icon="share" onClick=${share}>分享</${Btn}>` : html`<${Btn} icon="download" onClick=${() => { download(b, `${titleOf(m)}.txt`, 'text/plain;charset=utf-8'); sent(); }}>存成檔案</${Btn}>`}</div></div>`;
}
