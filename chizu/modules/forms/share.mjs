// 給人填：三條真的走得通的路，和回覆怎麼回來。
import { html, useState, useEffect } from '../../core/lib.mjs';
import { store } from '../../core/store.mjs';
import { settings } from '../../core/settings.mjs';
import { Btn, Icon, Input, Field, Options, Toggle, Note, DateField, TimeField, Select, Spinner, copyText, download, toast, cx } from '../../core/ui.mjs';
import { dateOf, timeOf, atISO, fmtAgo } from '../../core/time.mjs';
import { connectionsFor } from '../../connect/index.mjs';
import { isInput, isPick } from './fill/logic.mjs';
import { loadQR, QR, QR_MAX } from './fill/qr.mjs';
import { linkOf, fileOf } from './send.mjs';
import { titleOf } from '../../core/registry.mjs';
import { formTitle, isClosed } from './model.mjs';
import { startKiosk } from './kiosk.mjs';
import { openBox, boxes, copyOut } from './receive.mjs';
import { openInbox } from './inbox.mjs';

const save = (id, p, label) => store.update(id, p, { label, merge: 'share:' + id });
/** 題目還缺什麼，傳出去之前先提醒 */
export function missing(form) {
  const qs = form.questions, out = []; const blank = qs.filter((q) => isInput(q) && !q.title?.trim()); if (blank.length) out.push(`有 ${blank.length} 題還沒寫題目`);
  const few = qs.find((q) => isPick(q) && (q.options || []).filter((o) => o.name?.trim() || o.img).length < 2); if (few) out.push(`「${few.title || '沒寫題目的那一題'}」的選項不到兩個`); if (qs.some((q) => q.type === 'calc' && !q.formula?.trim())) out.push('有一題計算題還沒寫算式'); return out;
}
function Kiosk({ form }) {
  const [pin, set] = useState(''), short = pin && pin.length < 4;
  return html`<p class="fz-lead">把這台裝置交給對方。一個人填完會自動回到開頭，看不到別人的答案。</p><div class="cz-form"><${Field} label="離開密碼" hint="不設的話，對方也能按右上角的鎖離開，就看得到芝芝裡的東西" error=${short ? '至少 4 個數字' : ''}><${Input} type="password" inputmode="numeric" autocomplete="new-password" value=${pin} maxlength="12" placeholder="4 個以上的數字" onInput=${set} /></${Field}></div>
    <${Btn} kind="primary" icon="maximize" disabled=${short} onClick=${() => startKiosk(form, pin)}>開始讓人填</${Btn}><p class="fz-fine">這是避免誤按，不是真的上鎖。放在公開場合請再打開裝置的單一 App 模式：iPhone、iPad 是「引導使用模式」，Android 是「螢幕固定」。</p>`;
}
function useMade(fn, form) { const [s, set] = useState({}); useEffect(() => { let on = true; const t = setTimeout(() => fn(form).then((v) => on && set({ v })).catch((e) => on && set({ err: e.message })), 200); return () => { on = false; clearTimeout(t); }; }, [form]); return s; }
const canShare = !!navigator.share;
function Link({ form }) {
  const { v, err } = useMade(linkOf, form), [qr, setQr] = useState(false); useEffect(() => { if (v?.url && v.url.length <= QR_MAX) loadQR().then(() => setQr(true)).catch(() => {}); }, [v?.url]);
  if (err) return html`<${Note} tone="bad">${err}</${Note}>`; if (!v) return html`<${Spinner} />`; if (v.why) return html`<${Note} tone="warn">${v.why}</${Note}>`;
  const copy = async () => { if (await copyText(v.url)) toast('複製好了，貼給對方就可以填'); }, share = () => navigator.share({ title: formTitle(form), url: v.url }).catch((e) => { if (e.name !== 'AbortError') copy(); });
  return html`<p class="fz-lead">對方打開就能填，手機電腦都可以，不用裝東西。</p><div class="fz-link"><div><input readonly value=${v.url} aria-label="填寫連結" onFocus=${(e) => e.currentTarget.select()} /><div class="fz-row">${canShare && html`<${Btn} kind="primary" icon="share" onClick=${share}>傳給別人</${Btn}>`}<${Btn} kind=${canShare ? 'soft' : 'primary'} icon="copy" onClick=${copy}>複製連結</${Btn}><${Btn} kind="plain" icon="external-link" onClick=${() => open(v.url, '_blank', 'noopener')}>打開看看</${Btn}></div></div>${qr && v.url.length <= QR_MAX && html`<div class="fz-qr"><${QR} text=${v.url} size=${148} label="填寫連結的 QR 碼" /></div>`}</div>
    <p class="fz-fine">題目寫在網址裡，沒有上傳到任何地方。所以改了題目要重新傳一次連結，舊的連結還是舊的題目。</p>`;
}
function File({ form }) {
  const { v, err } = useMade(fileOf, form); if (err) return html`<${Note} tone="bad">${err}</${Note}>`; if (!v) return html`<${Spinner} />`; const ok = !!navigator.canShare?.({ files: [v] }), size = v.size > 1048576 ? (v.size / 1048576).toFixed(1) + ' MB' : Math.round(v.size / 1024) + ' KB', down = () => { download(v, v.name, 'text/html'); toast('存好了，傳給對方就可以填'); };
  return html`<p class="fz-lead">一個可以離線填的檔案，照片也包在裡面。對方存下來，用瀏覽器打開。</p><div class="fz-file"><${Icon} n="file-code" size=${26} /><span><b>${v.name}</b><small>${size}</small></span></div><div class="fz-row">${ok && html`<${Btn} kind="primary" icon="share" onClick=${() => navigator.share({ files: [v], title: formTitle(form) }).catch((e) => { if (e.name !== 'AbortError') down(); })}>傳給別人</${Btn}>`}<${Btn} kind=${ok ? 'soft' : 'primary'} icon="download" onClick=${down}>下載檔案</${Btn}></div>
    <p class="fz-fine">iPhone 在聊天裡直接點開只能預覽，不能填。對方用 iPhone 的話，傳連結比較順。</p>`;
}
const SAY = { open: ['ok', '正在等回覆，芝芝開著就會自動收進來。'], retry: ['warn', '連不上收件處，會自己再試。'], 'no-key': ['bad', '這台裝置沒有打開回覆的鑰匙，請到當初設定的那台收，或重新開一個收件處。'], bad: ['bad', '收件處的網址不能用，請檢查。'] };
function Back({ form }) {
  const back = form.back || { way: 'code' }, way = back.way, [busy, setBusy] = useState(false), [url, setUrl] = useState(back.url || 'https://ntfy.sh'), [adv, setAdv] = useState(!!back.url && back.url !== 'https://ntfy.sh'), [bad, setBad] = useState(''), state = SAY[boxes.value[form.id]];
  const box = async (u = url) => { setBusy(true); setBad(''); try { if (!/^https?:\/\/[^\s/]+\.[^\s/]+|^http:\/\/localhost/.test(u)) throw new Error('伺服器網址不完整，要像 https://ntfy.example.com'); await openBox(form, u); } catch (e) { setBad(e.message); } setBusy(false); };
  const pick = (w) => { if (w === way) return; if (w === 'ntfy') box(); else save(form.id, { back: { way: w, ...(w === 'mail' && { email: back.email || '' }) } }, '改回覆怎麼回來'); };
  return html`<section class="fz-back"><h2>回覆怎麼回來</h2><${Options} label="回覆怎麼回來" value=${way} onChange=${pick} options=${[{ v: 'code', label: '貼回來', icon: 'message-circle', sub: '對方傳一段代碼' }, { v: 'ntfy', label: '自動送回', icon: 'radio-tower', sub: '經過 ntfy' }, { v: 'mail', label: 'Email', icon: 'mail', sub: '對方按寄出' }]} />
    ${way === 'code' && html`<p class="fz-fine">對方填完會看到「還差一步」，把回覆傳給你；你在「回覆」按「收下回覆」貼上，才算收到。有照片的回覆會變成檔案。</p>`}
    ${way === 'mail' && html`<div class="cz-form"><${Field} label="寄到哪個信箱" error=${back.email && !/^\S+@\S+\.\S+$/.test(back.email) ? '信箱格式不太對' : ''}><${Input} type="email" value=${back.email || ''} placeholder="name@example.com" onInput=${(email) => save(form.id, { back: { way: 'mail', email: email.trim() } }, '改收件信箱')} /></${Field}><p class="fz-fine">對方按一下會打開自己的信箱，內容已經寫好。收到信之後，把信裡的代碼貼到「收下回覆」。填的人會看到這個信箱。</p></div>`}
    ${way === 'ntfy' && html`${busy ? html`<${Spinner} />` : state && html`<${Note} tone=${state[0]} icon=${state[0] === 'ok' ? 'radio-tower' : undefined}>${state[1]}</${Note}>`}${bad && html`<${Note} tone="bad">${bad}</${Note}>`}<p class="fz-fine">填完直接送出，不用再傳給你。內容先加密，只有這台裝置打得開；芝芝收下會回一聲，對方那一頁才會顯示完成。${/ntfy\.sh/.test(back.url || '') ? 'ntfy.sh 大約只保留 12 小時，收回覆的那幾天記得每天打開芝芝。' : ''}照片太大的回覆還是要用檔案傳。</p>
      ${adv ? html`<div class="cz-form"><${Field} label="ntfy 伺服器"><${Input} type="url" value=${url} onInput=${setUrl} placeholder="https://ntfy.sh" /></${Field}><div class="fz-row"><${Btn} busy=${busy} onClick=${() => box()}>換一個新的收件處</${Btn}></div><p class="fz-fine">換了之後，之前傳出去的連結就送不進來了，要重新傳。</p></div>` : html`<button type="button" class="cz-link" onClick=${() => setAdv(true)}>用自己的伺服器，或換一個收件處</button>`}`}</section>`;
}
function Extra({ form }) {
  const drives = connectionsFor({ can: 'files' }), at = form.until, last = settings.get('forms.copied.' + form.id), me = settings.get('me.name', '');
  return html`<section class="fz-back"><h2>其他</h2><div class="cz-form"><${Field} label="你的名字" hint="對方填完會看到「傳回給誰」"><${Input} value=${form.from ?? me} placeholder="例如 小安" maxlength="20" onInput=${(from) => save(form.id, { from }, '改名字')} /></${Field}>
    <${Field} label="截止時間" hint=${at ? '過了這個時間，連結打開會顯示已經截止' : ''}><div class="fz-pair"><${DateField} value=${at ? dateOf(at) : null} placeholder="不截止" onChange=${(d) => save(form.id, { until: d ? atISO(d, at ? timeOf(at) : '23:59') : null }, '改截止時間')} />${at && html`<${TimeField} value=${timeOf(at)} clear=${false} onChange=${(t) => t && save(form.id, { until: atISO(dateOf(at), t) }, '改截止時間')} />`}</div></${Field}>
    <${Field} label="填完可以再填一份" row><${Toggle} on=${form.again !== false} label="填完可以再填一份" onChange=${(v) => save(form.id, { again: v ? undefined : false }, '改設定')} /></${Field}>
    <${Field} label="每收到一份，把結果存到" hint=${last?.error ? '上次沒有存成功：' + last.error : last?.at ? `上次存好是${fmtAgo(last.at)}` : drives.length ? '存成 CSV，放在「表單」資料夾' : '先到連接服務連一個雲端硬碟或 WebDAV'}><${Select} value=${form.copy?.conn || ''} label="存到哪裡" options=${[{ v: '', label: '只留在芝芝' }, ...drives.map((c) => ({ v: c.id, label: c.name }))]} onChange=${(conn) => { save(form.id, { copy: conn ? { conn } : null }, '改存放的地方'); if (conn) copyOut(form.id); }} /></${Field}></div>
    ${!drives.length && html`<a class="cz-link" href="#/flow/connect">去連接服務</a>`}<button type="button" class="cz-link" onClick=${() => import('./flow.mjs').then((m) => m.openFlow(form))}>收到回覆時自動做別的事</button></section>`;
}
/** 開給既有資料庫的表單：說清楚回覆會去哪裡 */
function Into({ form }) {
  const db = store.get(form.collectionId); if (!db || db.deletedAt) return html`<${Note} tone="warn">原本要寫進去的資料庫刪掉了。收到的回覆會另外存成一份，不會不見。</${Note}>`;
  return html`<p class="fz-into"><${Icon} n="database" /><span>填好送回來的，會直接加進「<a href=${'#/database/' + db.id}>${titleOf(db)}</a>」。</span></p>`;
}
export function Share({ form, pane }) {
  const [way, setWay] = useState(() => settings.peek('forms.way', 'link')), lack = missing(form), ready = form.questions.some(isInput), W = { kiosk: Kiosk, link: Link, file: File }[way];
  if (!ready) return html`<div class="fz-share"><p class="fz-lead">先加幾題，才能給人填。</p><${Btn} onClick=${() => pane.go('#/forms/' + form.id)}>去加題目</${Btn}></div>`;
  return html`<div class="fz-share">${isClosed(form) && html`<${Note} tone="warn" action=${html`<${Btn} size="s" onClick=${() => save(form.id, { status: 'open', until: null }, '重新開放')}>重新開放</${Btn}>`}>這份表單已經不收回覆了。</${Note}>`}${lack.length > 0 && html`<${Note} tone="warn" action=${html`<${Btn} size="s" onClick=${() => pane.go('#/forms/' + form.id)}>去改</${Btn}>`}>${lack.join('；')}。</${Note}>`}${form.into && html`<${Into} form=${form} />`}
    <${Options} label="怎麼給人填" value=${way} onChange=${(w) => { setWay(w); settings.set('forms.way', w); }} options=${[{ v: 'link', label: '傳連結', icon: 'link' }, { v: 'kiosk', label: '用這台填', icon: 'tablet' }, { v: 'file', label: '傳檔案', icon: 'file-code' }]} />
    <section class=${cx('fz-way', 'is-' + way)}><${W} form=${form} /></section>${way !== 'kiosk' && html`<${Back} form=${form} />`}<${Extra} form=${form} /></div>`;
}
