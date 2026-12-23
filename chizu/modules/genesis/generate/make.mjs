// 做一個應用：先看會做哪些頁、存哪些資料 → 點頭 → 一步一步做（看得到做到哪、可以停）→ 試用 → 放進我的應用。
import { html, useEffect, useMemo, useState } from '../../../core/lib.mjs';
import { usePane, go as goTo } from '../../../core/router.mjs';
import { Page, Btn, IconBtn, Icon, Input, Area, Note, Empty, Check, Toggle, Spinner, Skeleton, Section, IconField, sheet, menu, toast, cx } from '../../../core/ui.mjs';
import { usePlace } from '../../../ai/context.mjs';
import { needsOf } from '../../../genesis/install.mjs';
import { bgOf } from '../../../genesis/theme.mjs';
import { templateOf } from '../templates/index.mjs';
import { AppIcon, Phone, LookPick, MODES, useSeconds } from '../home/parts.mjs';
import { job, live, loadJob, start, discard, run, pause, stop, approve, redo, undoRedo, fillRest, switchTo, useModel, specOfJob, togglePage, toggleField, toggleChange, addField, addPage, tell, patch, create } from './job.mjs';
import { KINDS, costOf, stepsFor, planNow, pageSays, assemble } from './stages.mjs';
import { choices, eyes, modelFor, estimate, spentText } from './model.mjs';
import { buildDraft } from './compose.mjs';

const secs = (ms) => (ms < 1000 ? '不到 1 秒' : ms < 60000 ? `${Math.round(ms / 1000)} 秒` : `${Math.floor(ms / 60000)} 分 ${Math.round((ms % 60000) / 1000)} 秒`);
const peek = (spec, page) => sheet(() => html`<div class="ge-peek"><${Phone} spec=${spec} page=${page} /><p>可以按按看。裡面是範例，做好之後是空的。</p></div>`, { title: '看看樣子', size: 'm' });

// ---------- 計畫 ----------
/** 兩條路（現成骨架、模型）的計畫排成同一個樣子 */
function planOf(j) {
  if (j.by === 'model') return { name: j.name || j.plan.name, desc: j.plan.desc, icon: j.icon || j.plan.icon, color: j.color || j.plan.color, look: j.look || (j.plan.look === 'auto' ? null : j.plan.look), pages: j.plan.pages.map((p) => ({ ...p, title: p.title.includes('{{') ? '一筆的內容' : p.title })), tables: j.plan.tables, extra: [...j.plan.autos.map((a) => ({ icon: 'bell', title: a.name, sub: `每${a.every === 'week' ? '週' : '天'} ${a.time} 提醒` })), ...j.plan.rules.map((r) => ({ icon: 'zap', title: r })), ...(j.plan.helper ? [{ icon: 'message-circle', title: `助手「${j.plan.helper.name}」`, sub: '看得到這個應用的資料，可以問' }] : [])] };
  const full = buildDraft({ ...j.draft, look: j.look, name: j.name, icon: j.icon, color: j.color, samples: true }).spec, cut = j.cut; return { name: full.name, desc: full.desc, icon: full.icon, color: full.color, look: j.look, pages: full.pages.map((p) => ({ id: p.id, title: p.title.includes('{{') ? '一筆的內容' : p.title, icon: p.icon, of: p.of, what: pageSays(p), off: cut.pages.includes(p.id) })), tables: full.tables.filter((t) => !t.kind).map((t) => ({ ...t, fields: t.fields.map((f) => ({ ...f, off: cut.fields[t.id]?.includes(f.id) })) })), extra: [...full.automations.map((a) => ({ icon: 'bell', title: a.name })), ...(full.assistant ? [{ icon: 'message-circle', title: `助手「${full.assistant.name}」` }] : [])] };
}
function AddLine({ placeholder, onAdd }) { const [v, set] = useState(''), [on, open] = useState(false), done = () => { const t = v.trim(); if (t && onAdd(t) !== false) set(''); else if (t) toast('這個已經有了，或看不出是什麼。換個說法試試。'); else open(false); }; return on ? html`<${Input} class="ge-add-in" auto value=${v} onInput=${set} onEnter=${done} onBlur=${done} placeholder=${placeholder} aria-label=${placeholder} />` : html`<button type="button" class="ge-add" onClick=${() => open(true)}><${Icon} n="plus" />${placeholder}</button>`; }
function Tell({ j }) {
  const [v, set] = useState(''), [said, say] = useState(null), [busy, setBusy] = useState(false), go = async () => { const t = v.trim(); if (!t || busy) return; setBusy(true); const r = await tell(t); setBusy(false); say(r); if (r.done) set(''); };
  return html`<section class="ge-tell"><h2>想改哪裡，直接說</h2><${Input} value=${v} onInput=${set} onEnter=${go} placeholder="例如：加一頁月曆、不要標籤、換成抹茶" aria-label="想改哪裡" enterkeyhint="send" end=${html`<${IconBtn} n="arrow-up" size="s" label="送出" disabled=${!v.trim() || busy} onClick=${go} />`} />${said?.left?.length > 0 && html`<p class="ge-hmm">「${said.left.join('」「')}」還看不懂。${j.by === 'model' || !modelFor() ? '換個說法試試。' : '改請模型設計就聽得懂。'}</p>`}${said?.have?.length > 0 && html`<p class="ge-hmm">${said.have.join('、')}。</p>`}</section>`;
}
function Plan({ j, pane, wide }) {
  const p = planOf(j), model = j.by === 'model', read = !model && j.draft?.read, provider = modelFor(j.provider, { images: j.images.length > 0 }), cost = model ? estimate(costOf(stepsFor(planNow(j.plan)), j.plan), provider, j.use) : null, t = j.draft?.template && templateOf(j.draft.template), alts = (j.draft?.alts || []).map(templateOf).filter(Boolean), [busy, setBusy] = useState(false);
  const make = async () => { if (model) return approve(); setBusy(true); try { finish(pane); } catch (e) { console.error(e); toast(e.message, { tone: 'bad' }); setBusy(false); } };
  const swap = (e) => menu(e, [...alts.map((x) => ({ label: x.name, icon: x.icon, hint: x.desc, run: () => start({ ...j, pick: x.id, by: 'skeleton' }) })), alts.length ? '-' : null, { label: '照我說的欄位做一個新的', icon: 'square-dashed', run: () => start({ ...j, pick: 'scratch', by: 'skeleton' }) }, { label: '看全部骨架', icon: 'layout-template', run: () => pane.go('#/genesis/templates') }], { title: '換一個骨架', width: 300 });
  const pageRow = (x) => html`<li key=${x.id} class=${cx(x.off && 'is-off')}><${Icon} n=${x.icon || 'file-text'} /><span><b>${x.title}</b>${x.what && html`<small>${x.what}</small>`}</span><${Check} on=${!x.off} label=${x.off ? `加回「${x.title}」` : `不要「${x.title}」`} onChange=${() => togglePage(x.id)} /></li>`;
  return html`<${Frame} j=${j} pane=${pane} title="做之前先看一下" foot=${html`<div class="ge-foot">${cost && html`<p>${wide ? cost.text : cost.short}</p>`}<span class="sp" />${!wide && html`<${Btn} icon="smartphone" onClick=${() => peek(specOfJob(j))}>看看樣子</${Btn}>`}<${Btn} kind="primary" busy=${busy} disabled=${!p.pages.some((x) => !x.off && !x.of)} onClick=${make}>${model ? '照這樣做' : '就做這個'}</${Btn}></div>`}>
    <header class="ge-name"><${IconField} value=${p.icon} size=${56} color=${bgOf(p.color)} onChange=${(icon) => patch({ icon: icon || p.icon })} /><div><input value=${p.name} maxlength="24" aria-label="名稱" onChange=${(e) => patch({ name: e.target.value.trim() || '' })} /><p>${p.desc}</p></div></header>
    <p class=${cx('ge-by', model && 'is-ai')}><${Icon} n=${model ? 'sparkles' : read ? 'scan-text' : 'blocks'} />${model ? html`<span>模型照你的話規劃的</span><button type="button" class="cz-link" onClick=${() => switchTo('skeleton')}>改用現成骨架</button>` : read ? html`<span>照圖上讀到的 ${read.chars} 個字和 ${read.boxes} 個框拼的</span>${modelFor() ? html`<button type="button" class="cz-link" onClick=${() => switchTo('model')}>${eyes() ? '把圖送給模型重新設計' : '把讀到的字交給模型設計'}</button>` : ''}` : html`<span>${t ? `用現成骨架「${t.name}」拼的` : '照你說的欄位，用現成的零件拼的'}</span><button type="button" class="cz-link" onClick=${swap}>換一個</button>${modelFor(null, { images: j.images.length > 0 }) && j.said ? html`<button type="button" class="cz-link" onClick=${() => switchTo('model')}>改請模型設計</button>` : ''}`}</p>
    ${read && !model && html`<${Note} icon="eye">圖案看不懂，只讀了字和框的位置，也可能讀錯字。哪裡不對，在下面改掉或說一聲。${read.odd.length > 0 && html`<p>還不知道要做什麼的按鈕：${read.odd.join('、')}。</p>`}</${Note}>`}
    ${!model && !read && j.mode !== 'quick' && j.said && !modelFor() && html`<${Note} icon="plug-zap">還沒接上模型，所以先用骨架。接上之後可以照你的話從頭設計。<a href="#/agents/models">接上模型</a></${Note}>`}
    ${j.draft?.changes.length > 0 && !model && html`<${Section} title=${read ? '圖上的其他分頁' : '照你的話多做的'}><ul class="ge-list">${j.draft.changes.map((c) => html`<li key=${c.id} class=${cx(c.off && 'is-off')}><${Icon} n=${c.icon} /><span><b>${c.title}</b>${c.sub && html`<small>${c.sub}</small>`}</span><${Check} on=${!c.off} label=${c.off ? `加回「${c.title}」` : `不要「${c.title}」`} onChange=${() => toggleChange(c.id)} /></li>`)}</ul></${Section}>`}
    <${Section} title="會有這些頁"><ul class="ge-list">${p.pages.filter((x) => !x.of).map(pageRow)}${p.pages.filter((x) => x.of).map(pageRow)}</ul><${AddLine} placeholder="再加一頁" onAdd=${addPage} /></${Section}>
    <${Section} title="會存這些資料">${p.tables.length ? p.tables.map((x) => html`<div class="ge-table" key=${x.id}><h3><${Icon} n=${x.icon || 'database'} />${x.name}</h3><div class="cz-chips"><span class="cz-chip is-main">${x.titleName || '名稱'}</span>${x.fields.map((f) => html`<button type="button" key=${f.id} class=${cx('cz-chip', f.off && 'is-off')} aria-pressed=${!f.off} title=${f.off ? '加回來' : '按一下就不要'} onClick=${() => toggleField(x.id, f.id)}>${f.name}</button>`)}<${AddLine} placeholder="加一欄" onAdd=${(s) => addField(x.id, s)} /></div></div>`) : html`<p class="ge-hmm">這個應用不用存資料。</p>`}</${Section}>
    ${p.extra.length > 0 && html`<${Section} title="還有"><ul class="ge-list">${p.extra.map((x, i) => html`<li key=${i}><${Icon} n=${x.icon} /><span><b>${x.title}</b>${x.sub && html`<small>${x.sub}</small>`}</span></li>`)}</ul></${Section}>`}
    <${Section} title="長什麼樣子"><${LookPick} value=${p.look} onChange=${(look) => patch({ look })} /></${Section}>
    <${Tell} j=${j} />
    <label class="ge-sample"><span><b>先放幾筆範例</b><small>看得到有資料的樣子，之後可以刪</small></span><${Toggle} on=${j.samples} label="先放幾筆範例" onChange=${(samples) => patch({ samples })} /></label></${Frame}>`;
}
/** 建立並打開。專業模式接著進編輯器 */
function finish(pane) { const { app, mode } = create(); pane.go(mode === 'pro' ? '#/genesis/build/' + app.id : '#/genesis/app/' + app.id, { replace: true }); toast(`「${app.title}」做好了`, { action: { label: '放到側欄', run: async () => (await import('../apps/list.mjs')).togglePin(app.id) } }); }

// ---------- 外框：左邊內容、寬的時候右邊一支手機 ----------
function Frame({ j, pane, title, note, children, foot, page, actions, more }) {
  const wide = pane.size === 'wide', spec = useMemo(() => { try { return specOfJob(j); } catch (e) { console.error(e); return null; } }, [j.plan, j.parts, j.draft, j.cut, j.look, j.extra, j.fixed, j.name, j.icon, j.color]);
  return html`<${Page} class="ge-make" title=${title} note=${note} back=${() => pane.go('#/genesis')} foot=${foot} actions=${actions} more=${more || [{ label: '重新開始', icon: 'trash-2', run: () => { discard(); pane.go('#/genesis'); } }]}><div class=${cx('ge-cols', wide && 'is-two')}><div class="ge-main">${children}</div>${wide && html`<aside class="ge-see">${spec ? html`<${Phone} spec=${spec} page=${page} /><p>可以按按看。裡面是範例。</p>` : html`<div class="ge-phone is-wait" />`}</aside>`}</div></${Page}>`;
}

// ---------- 正在做 ----------
const Stage = ({ s, open }) => html`<li class=${cx('is-' + s.state)}><button type="button" disabled=${['todo', 'run'].includes(s.state)} onClick=${open}><i>${s.state === 'run' ? html`<${Spinner} size=${18} />` : html`<${Icon} n=${{ ok: 'check', part: 'circle-alert', bad: 'triangle-alert' }[s.state] || KINDS[s.kind].icon} />`}</i><span><b><em>${KINDS[s.kind].name}</em>${s.title}</b>${s.state === 'run' ? html`<${Ticking} from=${s.at} />` : html`<small>${s.error || (s.dropped?.length ? `${s.note}・有 ${s.dropped.length} 處沒做成` : s.note)}</small>`}</span>${!['todo', 'run'].includes(s.state) && html`<${Icon} n="chevron-right" class="go" />`}</button></li>`;
const Ticking = ({ from }) => { const ms = useSeconds(true, from), { n } = live.value; return html`<small aria-live="off">${secs(ms)}${n ? `・寫了 ${n.toLocaleString('en-US')} 字` : ''}</small>`; };
function StepSheet({ id, close, pane }) {
  const j = job.value, s = j?.steps.find((x) => x.id === id), [ask, setAsk] = useState(''), [raw, setRaw] = useState(null), [bad, setBad] = useState(''); if (!s) return null; const spec = assemble(j), part = s.kind === 'page' ? j.parts.pages[s.page] : s.kind === 'data' ? j.parts.data : s.kind === 'logic' ? j.parts.logic : null;
  const save = async () => { try { const v = JSON.parse(raw), { cleanPart } = await import('./clean.mjs'), { mend } = await import('./mend.mjs'), { value, dropped } = cleanPart(v), parts = s.kind === 'page' ? { ...j.parts, pages: { ...j.parts.pages, [s.page]: { page: value.page || {}, dialogs: value.dialogs || [], vars: value.vars || [] } } } : { ...j.parts, [s.kind]: value }, m = mend(assemble({ ...j, parts })); if (m.dropped.length || dropped.length) return setBad([...dropped, ...m.dropped].slice(0, 4).join('；')); patch({ parts, fixed: null, steps: j.steps.map((x) => (x.id === id ? { ...x, state: 'ok', note: '自己改過', dropped: [] } : x.kind === 'check' ? { ...x, state: 'todo' } : x)) }); close(); run(); } catch (e) { setBad(e instanceof SyntaxError ? `這不是正確的 JSON：${e.message}` : e.message); } };
  return html`<div class="ge-step">
    ${s.dropped?.length > 0 && html`<${Note} tone="warn"><b>這些沒做成，其他都能用</b><ul>${s.dropped.slice(0, 8).map((d) => html`<li key=${d}>${d}</li>`)}</ul></${Note}>`}
    ${s.kind === 'page' && part && html`<${Phone} spec=${spec} page=${s.page} />`}
    ${s.kind === 'data' && part && part.tables.map((t) => html`<div class="ge-table" key=${t.id}><h3><${Icon} n=${t.icon || 'database'} />${t.name}</h3><div class="cz-chips"><span class="cz-chip is-main">${t.titleName || '名稱'}</span>${t.fields.map((f) => html`<span class="cz-chip" key=${f.id}>${f.name}${f.options ? html`<small>${f.options.length} 種</small>` : ''}</span>`)}</div></div>`)}
    ${['logic', 'check', 'plan'].includes(s.kind) && html`<p>${s.note}</p>`}
    ${raw !== null ? html`<${Area} class="ge-code" rows=${10} max=${340} value=${raw} onInput=${setRaw} spellcheck="false" aria-label="這一步的規格" />${bad && html`<p class="cz-err">${bad}</p>`}<footer><${Btn} onClick=${() => setRaw(null)}>先不要</${Btn}><${Btn} kind="primary" onClick=${save}>用我改的</${Btn}></footer>` : html`${s.kind !== 'check' && s.kind !== 'plan' && html`<${Input} value=${ask} onInput=${setAsk} placeholder="想怎麼改？不寫就重做一次" aria-label="想怎麼改" />`}
    <footer>${part && html`<${Btn} kind="plain" icon="braces" onClick=${() => { setBad(''); setRaw(JSON.stringify(s.kind === 'page' ? { page: { children: part.page.children }, dialogs: part.dialogs, vars: part.vars } : part, null, 1)); }}>自己改</${Btn}>`}<span class="sp" />${s.past && html`<${Btn} icon="undo-2" onClick=${() => { undoRedo(id); close(); }}>換回上一個</${Btn}>`}${s.kind !== 'plan' && html`<${Btn} icon="rotate-cw" onClick=${() => { close(); redo(id, ask.trim()); }}>重做這一步</${Btn}>`}</footer>`}</div>`;
}
const openStep = (s, pane) => sheet(({ close }) => html`<${StepSheet} id=${s.id} close=${close} pane=${pane} />`, { title: s.title, size: 'm' });
const openLog = () => sheet(() => html`<ol class="ge-log">${(job.value?.log || []).map((l, i) => html`<li key=${i} class=${cx(l.warn && 'is-warn')}><time>${new Date(l.at).toLocaleTimeString('zh-TW', { hour: '2-digit', minute: '2-digit', second: '2-digit', hour12: false })}</time><span>${l.text}${l.ms ? html`<small>${secs(l.ms)}</small>` : ''}</span></li>`)}</ol>`, { title: '紀錄', size: 's' });
const pickModel = (e, j) => menu(e, [...choices().map((p) => ({ label: p.name, icon: 'cpu', hint: p.model, checked: p.id === j.provider, run: () => { useModel(p.id); if (job.peek()?.status === 'error') run(); else toast('從下一步開始換'); } })), '-', { label: '管理模型', icon: 'settings', run: () => goTo('#/agents/models') }], { title: '用哪個模型', width: 280 });
function Work({ j, pane }) {
  const running = j.status === 'run', left = estimate(costOf(j.steps, j.plan), modelFor(j.provider), j.use), now = j.steps.find((s) => s.state === 'run') || j.steps.find((s) => s.state === 'todo' || s.state === 'bad'), done = j.steps.filter((s) => ['ok', 'part'].includes(s.state)), last = done.filter((s) => s.kind === 'page').at(-1), who = modelFor(j.provider), planning = j.phase === 'plan';
  const foot = j.status === 'error' ? null : html`<div class="ge-foot"><p>${spentText(j.use) && html`用了 ${spentText(j.use)}`}${left.calls && spentText(j.use) ? html`<br />` : ''}${left.calls && !planning ? `還要約 ${left.calls} 次` : ''}</p><span class="sp" />${running ? html`<${Btn} onClick=${stop}>停下來</${Btn}>${!planning && html`<${Btn} icon="pause" disabled=${j.hold} onClick=${pause}>${j.hold ? '做完這步就停' : '暫停'}</${Btn}>`}` : html`<${Btn} onClick=${() => { discard(); pane.go('#/genesis'); }}>不要了</${Btn}><${Btn} kind="primary" icon="play" onClick=${run}>接著做</${Btn}>`}</div>`;
  return html`<${Frame} j=${j.plan ? j : { ...j, by: 'skeleton' }} pane=${pane} page=${now?.kind === 'page' ? undefined : last?.page} title=${j.plan ? `正在做「${j.name || j.plan.name}」` : '正在想'} foot=${foot} more=${[{ label: '看紀錄', icon: 'scroll-text', run: openLog }, { label: '換模型', icon: 'cpu', hint: who?.name, run: () => pickModel({ x: innerWidth - 40, y: 60 }, j) }, '-', { label: '不要了', icon: 'trash-2', run: () => { discard(); pane.go('#/genesis'); } }]}>
    ${j.said && html`<blockquote class="ge-said">${j.said}</blockquote>`}
    <ol class="ge-stages">${j.steps.map((s) => html`<${Stage} key=${s.id} s=${s} open=${() => (s.state === 'bad' ? run() : openStep(s, pane))} />`)}</ol>
    ${planning && running && html`<div class="ge-wait"><${Skeleton} lines=${4} /></div>`}
    ${j.status === 'error' && html`<${Note} tone="bad"><b>${j.error?.message}</b><p>做好的都還在。可以再試一次、換個模型，或把剩下的用簡單的版面補上。</p><footer><${Btn} size="s" icon="rotate-cw" onClick=${run}>再試一次</${Btn}>${choices().length > 1 && html`<${Btn} size="s" icon="cpu" onClick=${(e) => pickModel(e, j)}>換模型</${Btn}>`}${['none', 'auth', 'quota', 'limit'].includes(j.error?.code) && html`<${Btn} size="s" onClick=${() => pane.go('#/agents/models')}>看模型與額度</${Btn}>`}${j.plan ? html`<${Btn} size="s" onClick=${fillRest}>用簡單的補上</${Btn}>` : html`<${Btn} size="s" onClick=${() => switchTo('skeleton')}>改用現成骨架</${Btn}>`}</footer></${Note}>`}
    ${j.status === 'paused' && html`<p class="ge-hmm">停在這裡。做好的可以點開看，改了再接著做。</p>`}</${Frame}>`;
}

// ---------- 做好了 ----------
function Done({ j, pane, wide }) {
  const spec = specOfJob(j), needs = needsOf(spec), missed = [...new Set(j.steps.flatMap((s) => s.dropped || []))], [busy, setBusy] = useState(false), add = () => { setBusy(true); try { finish(pane); } catch (e) { console.error(e); toast(e.message, { tone: 'bad' }); setBusy(false); } };
  return html`<${Frame} j=${j} pane=${pane} title=${`「${spec.name}」做好了`} more=${[{ label: '看紀錄', icon: 'scroll-text', run: openLog }, { label: '不要了', icon: 'trash-2', run: () => { discard(); pane.go('#/genesis'); } }]} foot=${html`<div class="ge-foot"><p>${spentText(j.use) && `一共 ${spentText(j.use)}`}</p><span class="sp" /><${Btn} kind="primary" busy=${busy} onClick=${add}>放進我的應用</${Btn}></div>`}>
    <p class="ge-by is-ai"><${Icon} n="sparkles" /><span>模型照你的話設計的</span></p>
    ${!wide && html`<${Phone} spec=${spec} />`}
    ${missed.length > 0 && html`<${Note} tone="warn"><b>有 ${missed.length} 個地方沒做成，其他都能用</b><ul>${missed.slice(0, 6).map((d) => html`<li key=${d}>${d}</li>`)}</ul></${Note}>`}
    ${needs.length > 0 && html`<${Section} title="會用到的權限"><ul class="ge-list">${needs.map((n) => html`<li key=${n.id}><${Icon} n="shield-check" /><span><b>${n.name}</b><small>${n.why}。第一次用到時會先問你。</small></span></li>`)}</ul></${Section}>`}
    <${Section} title="每一步做了什麼"><ol class="ge-stages">${j.steps.map((s) => html`<${Stage} key=${s.id} s=${s} open=${() => openStep(s, pane)} />`)}</ol></${Section}>
    <${Tell} j=${j} />${j.extra?.length > 0 && html`<ul class="ge-list">${j.extra.map((c) => html`<li key=${c.id} class=${cx(c.off && 'is-off')}><${Icon} n=${c.icon} /><span><b>${c.title}</b></span><${Check} on=${!c.off} label=${c.title} onChange=${() => toggleChange(c.id)} /></li>`)}</ul>`}</${Frame}>`;
}

export default function Make({ query }) {
  const pane = usePane(), j = job.value, wide = pane.size === 'wide';
  // 從工具、連結進來：直接帶一句話或一個骨架
  useEffect(() => { if (query?.pick || query?.say) { start({ said: query.say || '', pick: query.pick || null, mode: query.mode || 'smart', look: query.look || null }).then(() => pane.go('#/genesis/make', { replace: true })); } else loadJob(); }, [query?.pick, query?.say]);
  usePlace({ title: j ? `正在做「${j.name || j.plan?.name || j.draft?.name}」` : '做一個應用', ids: [] });
  if (j === undefined || query?.pick || query?.say) return html`<${Page} title="做一個應用" back=${() => pane.go('#/genesis')}><${Skeleton} lines=${6} /></${Page}>`;
  if (!j) return html`<${Page} title="做一個應用" back=${() => pane.go('#/genesis')}><${Empty} icon="wand-sparkles" title="還沒開始" text="先說一句想做什麼，或挑一個現成的。" action=${html`<${Btn} onClick=${() => pane.go('#/genesis')}>說說看</${Btn}><${Btn} kind="plain" onClick=${() => pane.go('#/genesis/templates')}>看現成的</${Btn}>`} /></${Page}>`;
  if (j.phase === 'done') return html`<${Done} j=${j} pane=${pane} wide=${wide} />`; if (j.phase === 'plan' && j.status === 'wait') return html`<${Plan} j=${j} pane=${pane} wide=${wide} />`; return html`<${Work} j=${j} pane=${pane} />`;
}
