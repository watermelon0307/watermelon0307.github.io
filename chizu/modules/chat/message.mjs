// 一則訊息：文字、工具步驟、確認卡、選項。
import { html, rawHtml, useState, useMemo } from '../../core/lib.mjs';
import { store } from '../../core/store.mjs';
import { settings } from '../../core/settings.mjs';
import { me } from '../../core/account.mjs';
import { isOn, routeOf, tools, PERMS, titleOf } from '../../core/registry.mjs';
import { areaOf } from '../../core/privacy.mjs';
import { matchScope } from '../../ai/local-matches.mjs';
import { usePane, go } from '../../core/router.mjs';
import { fmtAgo, fmtDuration } from '../../core/time.mjs';
import { CATEGORIES, PRIORITIES } from '../../core/kinds.mjs';
import { speak, stopSpeak, speaking, canSpeak } from '../../core/speech.mjs';
import { Art, Icon, IconBtn, Btn, Chip, Img, Spinner, Md, ObjRow, ObjChip, menu, toast, confirm, lightbox, copyText, cx } from '../../core/ui.mjs';

import { current } from './session.mjs';
import { loadCSS } from '../../core/ui/hooks.mjs';
import { Preview } from './preview.mjs';
import { fork, mark } from './history.mjs';
import { openCapture } from '../../shell/capture.mjs';
import { commandLines } from '../../ai/writing.mjs';
const VERB = { read: '讀取', create: '建立', update: '套用', delete: '刪除', share: '分享', external: '送出' };
const MARK = { run: null, ok: 'check', no: 'prohibit', bad: 'warning', stop: 'stop' };
const plain = (t) => String(t || '').split('\n')[0].replace(/\*\*|[`#>]|\[\[|\]\]/g, '').trim();
// 建立前把同一個日期與時刻放在一起。展開工具仍可查看完整參數。
function creationRows(args) {
  const data = { ...args }, result = [];
  const add = (label, ...fields) => {
    const text = fields.map(k => data[k]).filter(Boolean).join(' ');
    if (text) result.push([label, text]);
    for (const k of fields) delete data[k];
  };
  add('標題', 'title');
  add('期限', 'due', 'dueTime');
  add('開始', 'date', 'start');
  add('結束', 'endDate', 'end');
  if (typeof data.allDay === 'boolean') data.allDay = data.allDay ? '是' : '否';
  for (const [k, values] of [['category', CATEGORIES], ['priority', PRIORITIES]]) {
    if (data[k]) data[k] = values.find(v => v.id === data[k])?.name ?? data[k];
  }
  if (Array.isArray(data.reminders) && data.reminders.every(v => Number.isSafeInteger(v) && v >= 0)) {
    result.push(['提醒', data.reminders.map(v => v === 0 ? '準時提醒' : '提前 ' + fmtDuration(v)).join('、') || '不提醒']);
    delete data.reminders;
  }
  return result.concat(Object.entries(data));
}
function Step({ p, s, said }) {
  const [open, set] = useState(false), pane = usePane(), t = tools.get(p.name), asking = p.status === 'ask', args = p.args && Object.keys(p.args).length ? p.args : null, undone = p.undoId && !store.canStep(p.undoId);
  const creation = p.name === 'create_task' ? '確認待辦' : p.name === 'create_event' ? '確認日程' : '';
  const fields = () => asking && !open && creation
    ? creationRows(args) : Object.entries(args);
  const label = (k) => t?.params?.properties?.[k]?.title || k, show = (v) => (typeof v === 'object' ? JSON.stringify(v, null, 1) : String(v));
  return html`<div class=${cx('ch-step', 'is-' + p.status, 'p-' + p.perm)}><div class="ch-step-h"><button type="button" aria-expanded=${open} onClick=${() => set(!open)}><i>${p.status === 'run' ? html`<${Spinner} size=${14} />` : html`<${Icon} n=${asking ? 'hand-palm' : MARK[p.status] || 'check'} />`}</i><b>${asking ? creation || `要${VERB[p.perm]}嗎：${p.title}` : p.title}</b>${p.perm === 'read' && p.message && !said?.includes(p.message.split('\n')[0]) && html`<span>${plain(p.message)}</span>`}</button>
    ${p.open && p.status === 'ok' && html`<${Btn} size="s" kind="plain" onClick=${() => pane.go(p.open)}>打開</${Btn}>`}${p.undoId && !undone && html`<${Btn} size="s" kind="plain" icon="arrow-u-up-left" onClick=${() => { const l = store.undoStep(p.undoId); toast(l ? '已復原：' + l : '這一步已經不能復原'); }}>復原</${Btn}>`}${asking && html`<${IconBtn} n="dots-three" size="s" label="這個工具的權限" onClick=${(e) => menu(e, [{ label: '這個工具以後直接執行', icon: 'lightning', disabled: t?.always, hint: t?.always ? '這類操作每次都要確認' : '', run: async () => { if (await confirm({ title: `以後不再詢問「${p.title}」？`, text: '芝芝之後可以直接使用這個工具。隨時可以到「AI 中心 → 權限」改回來。', ok: '不再詢問' })) { settings.set('perm.tool', (v = {}) => ({ ...v, [p.name]: 'allow' })); s.reply(p.id, true); } } }, { label: '不准使用這個工具', icon: 'prohibit', run: () => { settings.set('perm.tool', (v = {}) => ({ ...v, [p.name]: 'deny' })); s.reply(p.id, false); } }, '-', { label: '查看所有權限', icon: 'shield-check', run: () => go('#/ai/perms') }], { title: PERMS[p.perm] })} />`}</div>
    ${p.perm !== 'read' && p.message && !asking && html`<p class="ch-step-m">${p.message}</p>`}
    ${(open || asking) && html`<div class="ch-step-b">${asking && html`<${Preview} value=${p.preview} />`}${(open || (asking && !p.preview)) && args && html`<dl>${fields().filter(([, v]) => v != null && v !== '').map(([k, v]) => html`<div key=${k}><dt>${label(k)}</dt><dd>${show(v)}</dd></div>`)}</dl>`}${open && p.ids?.length ? html`<div class="cz-list">${p.ids.slice(0, 10).map((i) => html`<${ObjRow} key=${i} id=${i} />`)}</div>` : null}</div>`}
    ${asking && html`<footer><${Btn} onClick=${() => s.reply(p.id, false)}>先不要</${Btn}><${Btn} kind=${p.perm === 'delete' ? 'danger' : 'primary'} onClick=${() => s.reply(p.id, true)}>${VERB[p.perm]}</${Btn}></footer>`}
    ${p.status === 'ok' && p.perm === 'create' && p.ids?.length ? html`<div class="ch-made">${p.ids.slice(0, 5).map((i) => html`<${ObjRow} key=${i} id=${i} />`)}${p.ids.length > 5 && html`<small>還有 ${p.ids.length - 5} 項</small>`}</div>` : null}</div>`;
}
// 連續的查詢併成一行，畫面不會被洗掉
function Reads({ list, s }) { const [open, set] = useState(false); return html`<div class="ch-reads"><button type="button" aria-expanded=${open} onClick=${() => set(!open)}><${Icon} n="magnifying-glass" />看了 ${list.length} 項資料<${Icon} n=${open ? 'caret-up' : 'caret-down'} /></button>${open && list.map((p) => html`<${Step} key=${p.id} p=${p} s=${s} />`)}</div>`; }
function Ask({ p, s }) { const [v, set] = useState(''); return html`<div class=${cx('ch-ask', p.done && 'is-done')}><b>${p.question}</b>${p.done ? html`<span>${p.answer ?? '沒有回答'}</span>` : html`<div class="cz-chips">${(p.options || []).map((o, i) => html`<${Chip} key=${i} onClick=${() => s.reply(p.id, o)}>${o.label ?? o}</${Chip}>`)}</div><form onSubmit=${(e) => { e.preventDefault(); if (v.trim()) s.reply(p.id, v.trim()); }}><span class="cz-in"><input value=${v} onInput=${(e) => set(e.target.value)} placeholder="或自己說" aria-label="自己回答" /></span><${IconBtn} n="arrow-up" label="回答" /></form>`}</div>`; }
// 要讀某一類資料之前的授權卡。寫清楚讀什麼、會送到哪裡
const SAID = { once: '這次對話可以讀', always: '一律允許', no: '沒有同意' };
function Grant({ p, s }) {
  const l = (p.areas || []).map(areaOf).filter(Boolean), names = l.map((a) => a.name).join('、'), secret = l.some((a) => a.secret);
  return html`<div class=${cx('ch-grant', p.done && 'is-done')}><header><${Icon} n=${p.done ? (p.answer === 'no' ? 'prohibit' : 'check') : l[0]?.icon || 'shield-check'} /><b>${p.done ? names : `讀取「${names}」？`}</b>${p.done && html`<span>${SAID[p.answer] || SAID.no}</span>`}</header>${!p.done && html`<p>${p.to ? `需要的內容會送到${p.to}` : '內容只在這台裝置上處理'}</p><footer><${Btn} size="s" onClick=${() => s.reply(p.id, 'no')}>不要</${Btn}>${!secret && html`<${Btn} size="s" onClick=${() => s.reply(p.id, 'always')}>一律允許</${Btn}>`}<${Btn} size="s" kind="primary" onClick=${() => s.reply(p.id, 'once')}>這次對話</${Btn}></footer>`}</div>`;
}
// 範例只查詢，不用範例文字建立安排。
const TRY = ['今天有哪些待辦？', '明天下午有空嗎？', '最近有哪些筆記？'];
function Help({ s }) {
  return html`<div class="ch-help">
    <div class="cz-chips">${TRY.map(t => html`<${Chip} key=${t} disabled=${s.busy.value} onClick=${() => s.send(t)}>${t}</${Chip}>`)}</div>
    <${Btn} size="s" kind="plain" icon="plugs-connected" onClick=${() => go('#/ai/models')}>接上 AI 模型</${Btn}>
  </div>`;
}

// 同一則訊息可能同時在分行整理或轉寫筆記。各自保留尚未送出的文字，不取用「＋」的草稿。
const noteDrafts = new WeakMap();
function KeepText({ m, text }) {
  const [draft, set] = useState(() => noteDrafts.get(m));
  if (!text?.trim() || !isOn('notes') || !tools.has('create_note')) return null;
  const label = draft != null ? '繼續寫筆記' : m.role === 'user' ? '將這則訊息寫成筆記' : '存成筆記';
  const onDraft = (v, done) => {
    const next = done || !v || v === text ? undefined : v;
    if (next == null) noteDrafts.delete(m);
    else noteDrafts.set(m, next);
    set(next);
  };
  return html`<${IconBtn} n="note-pencil" size="s" label=${label} on=${draft != null} onClick=${() =>
    openCapture({ text:draft ?? text, as:'note', onDraft })} />`;
}

function Extract({ text, review }) {
  const [busy, setBusy] = useState(false);
  if (!text || !isOn('ledger') || !review && !/(?:(?:\d+(?:[.,]\d+)?|[零〇一二兩两三四五六七八九十百千萬万]{1,18})\s*(?:元|塊|块|圓|円|원)|(?:[總总]共|一共|[合總总小][計计]|共[計计]|total)\s*[:：]?\s*[\d一二兩两三四五六七八九十百千萬万]|[$＄¥￥€£₩]\s*\d|\d\s*(?:TWD|USD|HKD|CNY|JPY|KRW|EUR|GBP|AUD|CAD|SGD|RMB)\b|\b(?:TWD|USD|HKD|CNY|JPY|KRW|EUR|GBP|AUD|CAD|SGD|RMB)\s*\d|(?:花|買|付款|收入|消費|記帳|早餐|午餐|晚餐|搭車|退款|退費|退回|刷退|轉帳|轉賬|转账|提領|提款|還款|refund|transfer|返金|환불).{0,36}\d)/i.test(text.normalize('NFKC'))) return null;
  const owner = me.value.id;
  const extract = async e => {
    if (busy) return;
    const button = e.currentTarget;
    const valid = () => button.isConnected && owner === me.peek().id && isOn('ledger');
    setBusy(true);
    try {
      if (review === 'saving' || review === 'query') {
        const { openWalletRequest } = await import('../ledger/chat-review.mjs');
        if (valid()) await openWalletRequest(review, text, valid);
        return;
      }
      const { incoming } = await import('../ledger/incoming.mjs');
      if (valid()) await incoming(text, 'chat', valid);
    } catch { if (valid()) toast('請從起司錢包開啟記帳。'); }
    finally { setBusy(false); }
  };
  if (review === 'saving' || review === 'query')
    return html`<${Btn} kind="soft" size="s" icon=${review === 'saving' ? 'piggy-bank' : 'wallet'} busy=${busy} onClick=${extract}>
      ${review === 'saving' ? '核對存錢目標' : '在錢包查帳'}
    </${Btn}>`;
  return review
    ? html`<${Btn} kind="soft" size="s" icon="receipt" busy=${busy} onClick=${extract}>從這則訊息記帳</${Btn}>`
    : html`<${IconBtn} n="receipt" size="s" label="從這則訊息記帳" disabled=${busy} onClick=${extract}/>`;
}
// 原訊息與輸入列都不改。關閉面板時只為本次畫面保留尚未處理的行。
const drafts = new WeakMap();
function Arrange({ m }) {
  const [draft, set] = useState(() => drafts.get(m) ?? m.text);
  if (!/[\r\n\u2028\u2029]/.test(m.text) || commandLines(m.text).length < 2 || m.calls) return null;
  if (!draft) return html`<small class="cz-dim">已整理</small>`;
  return html`<${Btn} size="s" kind="plain" icon="list-checks"
    onClick=${() => openCapture({ text: draft, list: true, onDraft: (v, done) => { const remaining = done ? '' : v || m.text; drafts.set(m, remaining); set(remaining); } })}>
    ${draft === m.text ? '分行整理' : '繼續整理'}
  </${Btn}>`;
}
// 舊訊息只存編號。切換角色後，原先和目前兩邊都同意才能顯示。
function LocalMatches({ ids, who, session, tool }) {
  const pane = usePane(), [more, expand] = useState(false), [busy, setBusy] = useState(false);
  const notes = tool === 'list_notes';
  const allowed = () => {
    const actor = session?.persona?.value, original = matchScope(who || actor, session?.spaceId, tool, ids);
    const now = actor && who && actor !== who ? matchScope(actor, session?.spaceId, tool, ids) : original;
    return o => original && now && original(o) && (now === original || now(o));
  };
  const visible = ids.map(id => store.get(id)).filter(allowed());
  const page = more ? visible : visible.slice(0,5);
  const compare = async () => {
    const owner = me.peek().id;
    const valid = () => me.value.id === owner && current.value === session && isOn('notes') && page.every(allowed());
    setBusy(true);
    try {
      const [{openRelated}] = await Promise.all([
        import('../notes/related.mjs'), loadCSS(new URL('../notes/style.css',import.meta.url).href)
      ]);
      if (valid()) openRelated(page, o => pane.go(routeOf(o)), null, valid);
      else toast('筆記權限已變動，請重新查詢');
    } catch { toast('暫時無法開啟比對，請再試一次'); }
    finally { setBusy(false); }
  };
  return html`<div class=${cx('ch-local-results', visible.length && 'is-list')}>
    ${notes && visible.length > 0 && html`<header>
      <span>${visible.length} 篇筆記</span>
      ${page.length > 1 && html`<${Btn} size="s" icon="network" busy=${busy} onClick=${compare}>${page.length < visible.length ? `比對前 ${page.length} 篇` : '找共同點'}</${Btn}>`}
    </header>`}
    <div class="cz-list">${page.map(o => html`<${ObjRow} key=${o.id} id=${o.id} showKind=${!notes} />`)}</div>
    ${visible.length > 5 && html`<${Btn} size="s" kind="plain" block aria-expanded=${more}
      icon=${more ? 'chevron-up' : 'chevron-down'} onClick=${() => expand(!more)}>${more ? '收起' : '再看 ' + (visible.length - 5) + ' 篇'}</${Btn}>`}
    ${visible.length < ids.length && html`<p class="ch-note">已隱藏目前不能讀取的項目。</p>`}
  </div>`;
}

export function Message({ m, s, last }) {
  if (m.role === 'user') return html`<div class="ch-u" data-msg=${m.id}>${m.files?.map(f => html`<span class="cz-chip"><${Icon} n="file" />${f.name}</span>`)}${m.refs?.length ? html`<div class="cz-chips">${m.refs.map((r) => html`<${ObjChip} key=${r} id=${r} />`)}</div>` : null}${m.images?.length ? html`<div class="ch-imgs">${m.images.map((b, i) => html`<button type="button" key=${b} aria-label="看大圖" onClick=${() => lightbox(m.images.map((x) => ({ blobId: x })), i)}><${Img} id=${b} /></button>`)}</div>` : null}${m.text && rawHtml`<p>${m.text}</p>`}${!s.busy.value && html`<div class="ch-user-tools">
    ${s.save && !!m.images?.length && html`<${Btn} kind="plain" size="s" icon="scan" onClick=${async () => {
      try { (await import('./photo-text.mjs')).openPhotoText(s, m); }
      catch { toast('無法開啟圖片取字，請稍後再試。'); }
    }}>圖片取字</${Btn}>`}
    ${s.save && /[\r\n\u2028\u2029]/.test(m.text) && html`<${Arrange} m=${m} />`}
    ${s.save && html`<${Extract} text=${m.text} review=${m.review} /><${KeepText} m=${m} text=${m.text} />`}
    ${s.save && html`<${IconBtn} n="git-branch" label="從這裡分支" size="s" onClick=${() => fork(s,m)} />`}
  </div>`}</div>`;
  const parts = useMemo(() => { const out = []; for (const p of m.parts) { const top = out.at(-1); if (p.t === 'step' && p.perm === 'read' && p.status === 'ok') { if (top?.t === 'reads') top.list.push(p); else out.push({ t: 'reads', id: p.id, list: [p] }); } else out.push(p); } return out; }, [m.parts]);
  const text = m.parts.filter((p) => p.t === 'text').map((p) => p.text).join('\n\n'), say = speaking.value?.id === m.id;
  return html`<div data-msg=${m.id} class=${cx('ch-a', 'is-' + m.state)}>${parts.map((p) => (p.t === 'text' ? html`<${Md} key=${p.id} text=${p.text} live=${p.live} />` : p.t === 'reads' ? (p.list.length > 1 ? html`<${Reads} key=${p.id} list=${p.list} s=${s} />` : html`<${Step} key=${p.id} p=${p.list[0]} s=${s} said=${text} />`) : p.t === 'step' ? html`<${Step} key=${p.id} p=${p} s=${s} said=${text} />` : p.t === 'ask' ? html`<${Ask} key=${p.id} p=${p} s=${s} />` : p.t === 'grant' ? html`<${Grant} key=${p.id} p=${p} s=${s} />` : p.t === 'objects' ? html`<${LocalMatches} key=${p.id} ids=${p.ids} tool=${p.tool} who=${m.who} session=${s} />` : p.t === 'help' ? html`<${Help} key=${p.id} s=${s} />` : html`<p key=${p.id} class="ch-note">${p.text}</p>`))}
    ${m.state === 'run' && !m.parts.some((p) => p.live || p.status === 'run' || p.status === 'ask' || ((p.t === 'ask' || p.t === 'grant') && !p.done)) && html`<p class="ch-wait" role="status"><${Art} scene="busy" size=${56} /><span>芝芝在想</span><${Spinner} size=${14} /></p>`}
    ${m.error && html`<div class="ch-err" role="alert"><${Art} scene="oops" size=${60} /><p>${m.error.message}</p>${{ login: html`<${Btn} size="s" onClick=${() => go('#/ai/models')}>看怎麼登入</${Btn}>`, quota: html`<${Btn} size="s" onClick=${() => go('#/ai/models')}>看額度與其他模型</${Btn}>`, none: html`<${Btn} size="s" onClick=${() => go('#/ai/models')}>接上模型</${Btn}>`, limit: html`<${Btn} size="s" onClick=${() => go('#/ai/models')}>調整上限</${Btn}>` }[m.error.code] || html`<${Btn} size="s" icon="arrow-clockwise" onClick=${() => s.retry()}>再試一次</${Btn}>`}</div>`}
    ${m.state === 'stopped' && html`<p class="ch-note">已停止。前面完成的步驟都有保留，可以個別復原。</p>`}
    ${m.sources?.length ? html`<div class="ch-src"><small>根據</small>${m.sources.slice(0, 6).map((x) => html`<${ObjChip} key=${x.id} id=${x.id} />`)}</div>` : null}
    ${m.state !== 'run' && text && html`<footer class="ch-act">${s.save && html`<${Extract} text=${text}/><${IconBtn} n="bookmark" size="s" label="收藏回答" on=${!!m.saved} disabled=${s.busy.value} onClick=${() => mark(s,m)} /><${IconBtn} n="git-branch" size="s" label="從這裡分支" disabled=${s.busy.value} onClick=${() => fork(s,m)} />`}<${IconBtn} n="copy" size="s" label="複製" onClick=${async () => (await copyText(text)) && toast('已複製')} />${canSpeak() && html`<${IconBtn} n=${say ? 'stop' : 'speaker-high'} size="s" label=${say ? '停止朗讀' : '唸出來'} on=${say} onClick=${() => (say ? stopSpeak() : speak(text.replace(/[*_`#>|]|\[\[|\]\]/g, ''), { id: m.id }).catch((e) => toast(e.message, { tone: 'bad' })))} />`}${s.save && html`<${KeepText} m=${m} text=${text} />`}${last && html`<${IconBtn} n="arrow-clockwise" size="s" label="重新回答" onClick=${() => s.retry()} />`}<small title=${m.usage ? `輸入 ${m.usage.in}、輸出 ${m.usage.out} tokens` : ''}>${m.via?.name || ''}・${fmtAgo(m.at)}</small></footer>`}</div>`;
}
export { titleOf };
