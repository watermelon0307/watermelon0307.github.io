// 填完之後怎麼傳回去（連結與單一檔案共用）。這裡沒有伺服器：能自動送就送，送不出去或沒設定就給對方一段代碼。
// 「完成」只在出題的人真的收下之後才說；在那之前照實說現在走到哪一步、下一步要做什麼。
import { html, useState, useEffect, useLayoutEffect } from '../../../core/lib.mjs';
import { ANSWER, pack, lock, cut, okTopic } from './pack.mjs';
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

/** 等對方收下。主題是這一份回覆的編號，只有解得開內容的人知道，所以有人回就是真的收下了 */
function waitOk({ url }, ref, onOk) {
  if (!ref || !globalThis.EventSource) return () => {};
  const es = new EventSource(`${url.replace(/\/+$/, '')}/${okTopic(ref)}/sse?since=all`);
  es.onmessage = (e) => { try { if (JSON.parse(e.data).event !== 'message') return; } catch { return; } es.close(); onOk(); };
  return () => es.close();
}

const HOURS = 12;                                                                  // ntfy.sh 大約替人保留這麼久
/** 還要自己動手、或還在等的，下次打開要接得回來 */
export const isOpen = (step) => ['hand', 'stuck', 'sending', 'left'].includes(step);
/** 每一步：圖示、標題、說明。who 是對方的稱呼 */
const SAY = {
  sending: (who) => ['', `正在送給${who}`, '先不要關掉這一頁。'],
  stuck: (who, why) => ['alert', '還沒送出去', `${why}你的回覆還在這台裝置裡。連上網路會自動再送，也可以自己傳給${who}。`],
  hand: (who, why) => ['share', '還差一步', `${why}你的回覆還在這台裝置裡，把它傳給${who}才算數。`],
  left: (who, why, short) => ['clock', `送出去了，等${who}收下`, `${who}打開芝芝就會收到，收到後這一頁會變成完成。${short ? `寄放的地方大約只留 ${HOURS} 小時，急的話把回覆也直接傳給他。` : '急的話，把回覆也直接傳給他。'}`],
  given: (who) => ['send', `交給${who}了`, `等${who}把它收進芝芝，就完成了。`]
};
const AT = { hand: 1, stuck: 1, sending: 1, left: 2, given: 2 };
const Steps = ({ step, who }) => html`<ol class="ff-steps" aria-label="現在在哪一步">${['填好', '傳出去', `${who}收下`].map((name, i) => html`<li key=${i} class=${i < AT[step] ? 'is-past' : i === AT[step] ? 'is-now' : ''} aria-current=${i === AT[step] ? 'step' : undefined}>${name}</li>`)}</ol>`;
const Head = ({ step, who, why, short, said }) => { const [icon, title, text] = SAY[step](who, why, short); return html`<span class=${icon ? 'ff-ok is-wait' : 'ff-ok is-wait is-busy'}>${icon && html`<${Ic} n=${icon} size=${28} />`}</span><h1>${title}</h1>${said && html`<p>${said}</p>`}<p>${text}</p>`; };
const spaced = (name) => (/[!-~]$/.test(name) ? name + ' ' : name).replace(/^(?=[!-~])/, ' ');       // 中文和英文名字之間留一格

/** thanks：對方真的收下之後才放的那一段；totals：算出來的分數、金額，什麼時候都看得到；step 是上次停在哪裡 */
export function Deliver({ form, answers, more, zip, thanks, totals, said, step: held, onStep = () => {}, onEdit, onAgain }) {
  const back = form.back || {}, auto = back.way === 'ntfy', who = spaced(form.from || '發起人');
  const [code, setCode] = useState(''), [step, setStep] = useState(held === 'left' ? 'left' : auto ? 'sending' : 'hand'), [why, setWhy] = useState(''), [tip, setTip] = useState(''), [qr, setQr] = useState(false), [used, setUsed] = useState(false);
  useEffect(() => { let live = true; pack(ANSWER, more, zip).then((c) => { if (live) setCode(c); }).catch(() => { if (live) { setWhy('這個瀏覽器太舊，做不出回覆代碼，請換一個瀏覽器再填一次。'); setStep('hand'); } }); return () => { live = false; }; }, []);
  // 走到哪一步要跟畫面同時記下來（不能等畫完才跑的 useEffect，最慢會晚一百多毫秒）：看到「交給他了」就關掉的人，下次打開才不會又回到「還差一步」
  useLayoutEffect(() => { onStep(step); }, [step]);
  const send = async () => { setStep('sending'); setWhy(''); try { await sendTopic(back, code); setStep('left'); } catch (e) { setWhy(e.message); setStep(e.big ? 'hand' : 'stuck'); } };
  useEffect(() => { if (code && step === 'sending') send(); }, [code]);
  useLayoutEffect(() => { if (step !== 'stuck') return; addEventListener('online', send); return () => removeEventListener('online', send); }, [step, code]);   // 一說「還沒送出去」就開始等網路，才不會剛好漏掉連上的那一下
  useEffect(() => (step === 'left' ? waitOk(back, more.r, () => setStep('got')) : undefined), [step]);
  const last = (edit) => (edit || onAgain) && html`<div class="ff-ways ff-last">${edit && html`<button type="button" class="ff-link" onClick=${onEdit}>改答案</button>`}${onAgain && html`<button type="button" class="ff-link" onClick=${onAgain}>再填一份</button>`}</div>`;
  if (step === 'got') return html`${thanks}${totals}${last()}`;
  const top = html`<${Head} step=${step} who=${who} why=${why} short=${/ntfy\.sh/.test(back.url || '')} said=${said} /><${Steps} step=${step} who=${who} />${totals}`;
  if (step === 'sending' || step === 'given' || !code) return html`${top}${step !== 'sending' && last()}`;
  return html`${top}<${Ways} ...${{ form, answers, code, back, who, step, tip, qr, setQr }} say=${(t, done = true) => { setTip(t); if (done) setUsed(true); }} resend=${send} />
    ${used && html`<div class="ff-told"><span>傳給${who}了嗎？</span><button type="button" class="ff-link" onClick=${() => setStep('given')}>傳好了</button></div>`}
    ${last(onEdit && !used && step !== 'left')}`;
}

/** 自己把回覆交給對方的幾種方法。一顆主要的，其他是文字連結 */
function Ways({ form, answers, code, back, who, step, tip, qr, setQr, say, resend }) {
  const text = messageOf(form, code), file = fileOf(form, answers, text), big = code.length > 6000, canFile = !!navigator.canShare?.({ files: [file] }), canShare = !!navigator.share && (!big || canFile), mail = back.way === 'mail' && back.email;
  const share = async () => { try { await navigator.share(big ? { files: [file], title: form.title } : { text }); say(''); } catch (e) { if (e.name !== 'AbortError') say('這裡不能直接分享，請用下面的方法。', false); } };
  const copied = async () => ((await copy(text)) ? say(`複製好了，貼到聊天裡傳給${who}。`) : say('沒有複製成功，請改用「存成檔案」。', false));
  const down = () => { save(file); say(`存成檔案了，把它傳給${who}。`); };
  const post = () => { if (big) down(); say(big ? '信件打開後，把剛剛存下來的檔案附上去再寄。' : '信件打開後，按寄出。'); };
  const letter = `mailto:${encodeURIComponent(back.email || '').replace(/%40/g, '@')}?subject=${encodeURIComponent(`《${form.title}》的回覆`)}&body=${encodeURIComponent(big ? '（回覆的檔案在附件）' : `${readable(form, answers)}\n\n${code}`)}`;
  const flip = async () => { try { await loadQR(); setQr(!qr); if (!qr) say(`讓${who}用芝芝「收下回覆」掃這張。`); } catch (e) { say(e.message, false); } };
  const all = [step === 'stuck' && ['再送一次', 'undo', resend], mail && ['用 Email 寄回', 'mail', post, letter], canShare && ['傳送回覆', 'share', share], !big && ['複製回覆', 'copy', copied], ['存成檔案', 'save', down], code.length <= QR_MAX && [qr ? '收起 QR' : '給對方掃 QR', 'qr', flip]].filter(Boolean);
  // 已經寄放好、只是在等的時候，不用再推一顆大按鈕
  const [main, ...rest] = step === 'left' ? [null, ...all] : all, link = ([name, , run]) => html`<button type="button" key=${name} class="ff-link" onClick=${run}>${name}</button>`;
  return html`<div class="ff-give">${main && (main[3] ? html`<a class="ff-btn" href=${main[3]} onClick=${main[2]}><${Ic} n=${main[1]} size=${18} />${main[0]}</a>` : html`<button type="button" class="ff-btn" onClick=${main[2]}><${Ic} n=${main[1]} size=${18} />${main[0]}</button>`)}
    <div class="ff-ways">${rest.map(link)}</div>
    ${qr && html`<div class="ff-qrbox"><${QR} text=${code} size=${220} label="這份回覆的 QR 碼" /></div>`}${tip && html`<p class="ff-way is-ok" role="status">${tip}</p>`}</div>`;
}
