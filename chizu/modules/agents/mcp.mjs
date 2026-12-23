// MCP 工具控制台：和《餘溫》的「萬物互聯」共用同一份服務、權限與紀錄（ai/mcp.mjs）。
// 一台服務一列；點進去看工具，填好資料、先看會送出什麼，再真的試一次。連不上時說是哪個原因、怎麼修。
import { html, useState, useEffect, useRef } from '../../core/lib.mjs';
import { usePane } from '../../core/router.mjs';
import { me } from '../../core/account.mjs';
import { fmtAgo, nowISO } from '../../core/time.mjs';
import { Icon, Btn, IconBtn, Field, Input, Seg, Toggle, Section, Search, Empty, Note, Skeleton, Md, sheet, confirm, toast, copyText, cx } from '../../core/ui.mjs';
import { mcp, mcpSig, syncTools, refreshServer, toggleServer, dropServer } from '../../ai/mcp.mjs';
import { localOnly, isLocal } from '../../ai/providers.mjs';
import { Frame, fail } from './kit.mjs';
import { SchemaForm, start, verify } from './schema-form.mjs';
import { hostName } from './model-edit.mjs';

const iso = (ms) => (ms ? nowISO().replace(/^.*$/, new Date(ms).toISOString()) : ''), nameOf = (s) => s.name || s.info?.name || hostName(s.url) || 'MCP 服務';
const RISK = ['ok', 'warn', 'bad'], needInfo = (w, k) => w.PERMS.find((p) => p.k === k) || { k, n: '沒有分類', d: '重新整理工具清單後再試', risk: 2 };

// ---------- 連不上是哪個原因 ----------
/** 錯誤訊息 → { why 一句話, steps 照著做, relay 可以改走轉送, resume 是因為全部停止中 } */
export function diagnose(e, { url = '', via = 'direct', auth = '' } = {}) {
  const m = String(e?.message || e || ''), local = isLocal({ base: url }), R = (why, ...steps) => ({ why, steps, relay: false });
  // 緊急停止的訊息裡也有「帳號已切換」幾個字，要先判斷
  if (/MCP 已停用/.test(m)) return { ...R('MCP 現在全部停止中', '要用的話先恢復；恢復之後，每一類動作的開關還是照你設的。'), resume: true };
  if (/工具已停用或移除/.test(m)) return R('那邊已經沒有這個工具了', '回到這台服務按「重新整理」，拿最新的工具清單。');
  if (/拒絕存取|HTTP 40[13]|未授權|unauthori[sz]ed|forbidden/i.test(m)) return R(auth ? '服務說授權不對，或已經過期' : '這台服務需要授權', auth ? '到服務的網站重新拿一把，貼上完整內容，不要多空白。' : '選「權杖」或「X-API-Key」，貼上服務給你的那一把。', '確認那一把有開通你要用的功能。');
  if (/HTTP 404/.test(m)) return R('網址對，但那裡沒有 MCP', '看網址最後面是不是少了 /mcp 或 /sse。', '到服務的說明頁複製完整網址。');
  if (/HTTP (400|405|406|415)/.test(m)) return R('對方聽不懂這種連線方式', '它可能是舊版的 SSE 服務：把「連線方式」改成 SSE 再試。', '確認網址是 MCP 專用的，不是一般 API。');
  if (/429|過多/.test(m)) return R('問得太頻繁，對方要你等一下', '等一分鐘再試。');
  if (/HTTP 5\d\d/.test(m)) return R('是那台服務自己出錯，不是你的設定', '晚一點再試。', '如果是自己架的，看一下它的執行視窗有沒有錯誤。');
  if (/逾時|timeout/i.test(m)) return R('等太久沒有回應', local ? '確認那個程式還開著，而且沒有卡在等你確認的畫面。' : '服務可能剛醒來，等十秒再試一次。', '還是不行的話，換個網路試試。');
  if (/JSON-RPC|看不懂|編號|沒有傳回|有效結果/.test(m)) return R('那個網址有回應，但不是 MCP', '確認複製的是 MCP 的網址，不是網站首頁。');
  if (/登入|帳號已/.test(m)) return R('要先登入餘溫帳號', '登入後回到這裡再按一次。');
  if (/https/i.test(m) && /只能|僅接受/.test(m)) return R('網址要用 https', '只有這台電腦上的服務可以用 http://localhost。');
  if (/無法連線|fetch|network|TypeError|連不到/i.test(m)) return local ? R('連不到這台電腦上的服務', '確認它正在執行，連接埠號碼也對。', `在它的設定裡允許 ${location.origin} 連線（CORS）。`, '手機上的 localhost 是手機自己，要改填電腦的位址。') : { ...R(via === 'direct' ? '對方沒有允許網頁直接連線，或網址打錯了' : '轉送也連不到，網址可能打錯了', '在瀏覽器打開那個網址，看有沒有回應。', via === 'direct' ? '改用「經由餘溫轉送」：由餘溫的伺服器代替瀏覽器連過去，內容和授權會經過它。' : '確認那台服務是公開的，不是只能在公司或家裡連。'), relay: via === 'direct' };
  return R(m || '沒有連上', '再試一次；還是不行的話，把這段訊息給服務的提供者看。');
}
export function Broken({ d, onRelay, onResume }) {
  return html`<div class="ag-trouble" role="alert"><p><${Icon} n="circle-alert" />${d.why}</p><ul>${d.steps.map((s) => html`<li key=${s}>${s}</li>`)}</ul>${d.relay && onRelay && html`<${Btn} size="s" onClick=${onRelay}>改用餘溫轉送再試</${Btn}>`}${d.resume && onResume && html`<${Btn} size="s" onClick=${() => { window.WMCP.stop(false); syncTools(); onResume(); }}>恢復並再試一次</${Btn}>`}</div>`;
}

// ---------- 加一台、改授權 ----------
const AUTHS = [{ v: 'none', label: '不用授權' }, { v: 'bearer', label: '權杖' }, { v: 'apikey', label: 'X-API-Key' }];
function Form({ s, close, onDone }) {
  const [v, set] = useState({ name: s?.name || '', url: s?.url || '', authType: s?.authType || 'none', auth: '', via: s?.via || 'direct', transport: s?.transport || 'http' }), [more, setMore] = useState(false), [busy, setBusy] = useState(false), [bad, setBad] = useState(null), stop = useRef();
  const put = (patch) => { set((x) => ({ ...x, ...patch })); setBad(null); }, local = isLocal({ base: v.url });
  useEffect(() => () => stop.current?.abort(), []);
  const go = async (patch) => {
    const n = { ...v, ...patch }; let u; try { u = new URL(n.url.trim()); if (!/^https?:$/.test(u.protocol)) throw 0; } catch { return setBad({ why: '網址不完整', steps: ['要像 https://example.com/mcp 這樣，從 https 開始。'] }); }
    if (u.protocol === 'http:' && !isLocal({ base: u.href })) return setBad(diagnose(new Error('只能連 https')));
    if (n.authType !== 'none' && !n.auth.trim() && !s?.auth) return setBad({ why: '還沒填授權', steps: ['貼上服務給你的權杖，或改成「不用授權」。'] });
    if (patch) set(n); setBusy(true); setBad(null); stop.current = new AbortController();
    const { id, ...old } = s || {}, srv = { ...old, ...(id ? { id } : null), name: n.name.trim() || u.hostname, url: u.href, auth: n.authType === 'none' ? '' : n.auth.trim() || s?.auth || '', authType: n.authType, via: n.via, transport: n.transport, protocol: 'auto', on: true };
    try { const r = await refreshServer(srv, { signal: stop.current.signal }); close(); toast(`「${nameOf(r)}」連上了，有 ${r.tools?.length || 0} 個工具`, { icon: 'plug' }); onDone?.(r); } catch (e) { if (e.name !== 'AbortError') setBad(diagnose(e, { url: u.href, via: n.via, auth: srv.auth })); } finally { setBusy(false); }
  };
  return html`<div class="ag-form"><${Field} label="網址" hint="服務的說明頁會寫，通常以 /mcp 結尾"><${Input} value=${v.url} onInput=${(url) => put({ url })} onEnter=${() => go()} inputmode="url" autocapitalize="off" spellcheck="false" placeholder="https://example.com/mcp" auto=${!s} /></${Field}>
    <${Field} label="名稱"><${Input} value=${v.name} onInput=${(name) => put({ name })} placeholder="空著就用網站名稱" /></${Field}>
    <${Field} label="授權"><${Seg} label="授權方式" value=${v.authType} options=${AUTHS} onChange=${(authType) => put({ authType })} />${v.authType !== 'none' && html`<div class="ag-under"><${Input} type="password" value=${v.auth} onInput=${(auth) => put({ auth })} autocomplete="new-password" placeholder=${s?.auth ? '已經存好，要換才填' : '貼上服務給你的那一把'} /></div>`}</${Field}>
    <button type="button" class="ag-more" aria-expanded=${more} onClick=${() => setMore(!more)}><${Icon} n=${more ? 'caret-down' : 'caret-right'} />怎麼連</button>
    ${more && html`<div class="ag-form-m"><${Field} label="路線" hint=${v.via === 'relay' ? '餘溫的伺服器代替瀏覽器連過去，內容和授權會經過它' : '從這個瀏覽器直接連，不經過別人'}><${Seg} label="路線" value=${v.via} options=${[{ v: 'direct', label: '直接連' }, { v: 'relay', label: '經由餘溫轉送' }]} onChange=${(via) => put({ via })} /></${Field}><${Field} label="連線方式"><${Seg} label="連線方式" value=${v.transport} options=${[{ v: 'http', label: '一般' }, { v: 'sse', label: '舊版 SSE' }]} onChange=${(transport) => put({ transport })} /></${Field}></div>`}
    ${bad ? html`<${Broken} d=${bad} onRelay=${local ? null : () => go({ via: 'relay' })} onResume=${() => go()} />` : !s && html`<p class="cz-dim">連上後先看有哪些工具。每一類動作都要你另外開放，付款、下單、發訊息每次都會問你。</p>`}
    <footer class="ag-foot"><${Btn} onClick=${() => close()}>取消</${Btn}><${Btn} kind="primary" busy=${busy} onClick=${() => go()}>${s ? '重新連線' : '連上'}</${Btn}></footer></div>`;
}
export const editServer = (s, onDone) => sheet(({ close }) => html`<${Form} s=${s} close=${close} onDone=${onDone} />`, { title: s ? `「${nameOf(s)}」的連線` : '加一台 MCP 服務', size: 'm' });

// ---------- 總覽 ----------
const stateOf = (s) => (s.on === false ? ['gray', '已關閉'] : s.locked ? ['warn', '授權鎖住了，要重新填'] : s.err ? ['bad', '上次沒有連上'] : ['ok', `${s.tools?.length || 0} 個工具`]);
function Servers({ list, base }) {
  const pane = usePane();
  return html`<ul class="ag-srvs">${list.map((s) => { const [tone, text] = stateOf(s); return html`<li key=${s.id} class=${cx(s.on === false && 'is-off')}><button type="button" onClick=${() => pane.go(`${base}/mcp/${s.id}`)}><span class="ag-srv-i"><${Icon} n=${isLocal({ base: s.url }) ? 'laptop' : 'server'} /></span><span class="ag-srv-n"><b>${nameOf(s)}</b><small>${hostName(s.url)}</small></span><span class=${'ag-dot t-' + tone}>${text}</span></button><${Toggle} on=${s.on !== false} label=${`使用「${nameOf(s)}」`} onChange=${(on) => toggleServer(s.id, on).catch(fail)} /></li>`; })}</ul>`;
}
// 十類動作的開關，所有服務共用；每次確認的寫清楚，免得以為開了就會自己付款
function Shared({ w, again }) {
  const p = w.perms();
  return html`<${Section} title="它們可以做什麼" note="所有服務共用"><ul class="ag-mp">${w.PERMS.map((x) => html`<li key=${x.k}><i class=${'ag-risk t-' + RISK[x.risk]} title=${['看看而已', '會建立東西', '會影響帳號或花錢'][x.risk]} /><div><b>${x.n}</b><small>${x.d}</small></div>${w.ALWAYS[x.k] && p[x.k] && html`<em>每次問</em>`}<${Toggle} on=${!!p[x.k]} label=${x.n} onChange=${(on) => { w.setPerm(x.k, on); syncTools(); again(); }} /></li>`)}</ul></${Section}>`;
}
const KIND = { call: ['zap', '用了'], perm: ['shield-check', '改了權限'], blocked: ['prohibit', '擋下'], ask: ['hand', '問過你'] };
function Calls({ w, sid, again }) {
  const list = w.logs().filter((l) => !sid || l.sid === sid).slice(0, sid ? 12 : 20);
  return html`<${Section} title="最近的紀錄" action=${list.length && !sid ? html`<${Btn} size="s" kind="plain" onClick=${() => { w.clearLogs(); again(); }}>清掉</${Btn}>` : null}>${list.length ? html`<ul class="ag-calls">${list.map((l, i) => html`<li key=${l.id || i} class=${cx(l.ok === false && 'is-bad')}><${Icon} n=${(KIND[l.kind] || KIND.call)[0]} /><div><b>${l.tool || (KIND[l.kind] || KIND.call)[1]}</b>${l.note && html`<small>${l.note}</small>`}</div><time>${fmtAgo(iso(l.at))}</time></li>`)}</ul>` : html`<p class="ag-quiet">還沒有呼叫過。</p>`}</${Section}>`;
}

// ---------- 一台服務 ----------
function Try({ w, s, t, again, close }) {
  const [v, set] = useState(() => start(t.schema)), [errors, setErrors] = useState({}), [ready, setReady] = useState(null), [busy, setBusy] = useState(false), [out, setOut] = useState(null), ctl = useRef(), g = w.gate(t.need), need = needInfo(w, t.need);
  useEffect(() => () => ctl.current?.abort(), []);
  const look = () => { const r = verify(t.schema, v); setErrors(r.errors); if (!Object.keys(r.errors).length) setReady(w.argsFor(t, r.value)); };
  const send = async () => {
    if (localOnly() && !isLocal({ base: s.url })) return setOut({ ok: false, text: '純本機模式開著，不會連到外面的服務。到模型頁關掉再試。' });
    ctl.current = new AbortController(); setBusy(true); const t0 = performance.now();
    try { const r = await w.run(s.id, t.name, ready, { confirmed: true, signal: ctl.current.signal }); setOut({ ...r, ms: performance.now() - t0 }); } catch (e) { const d = diagnose(e, s); setOut({ ok: false, text: d.why === e.message ? d.why : `${d.why}（${e.message}）` }); } finally { setBusy(false); again(); }
  };
  if (!g.ok) return html`<div class="ag-gap"><${Note} tone="warn" icon="shield-alert">${need.n}還沒開放。${need.d}</${Note}><footer class="ag-foot"><${Btn} onClick=${() => close()}>先不要</${Btn}><${Btn} kind="primary" onClick=${() => { w.setPerm(t.need, true); syncTools(); again(); set({ ...v }); }}>開放「${need.n}」</${Btn}></footer></div>`;
  return html`<div class="ag-gap">${t.desc && html`<${Md} text=${t.desc} />`}
    ${ready ? html`<div class="ag-send"><h4>會送到 ${hostName(s.url)}</h4><pre>${JSON.stringify(ready, null, 2)}</pre>${(w.actionWarning(t) || need.risk > 1) && html`<${Note} tone="warn">${w.actionWarning(t) || '這一步會真的改到那邊的資料，送出後不一定能復原。'}</${Note}>`}</div>` : html`<${SchemaForm} schema=${t.schema} value=${v} errors=${errors} onChange=${(x) => { set(x); setErrors({}); }} />`}
    ${out && html`<div class=${cx('ag-out', !out.ok && 'is-bad')}><header><${Icon} n=${out.ok ? 'circle-check' : 'circle-alert'} /><b>${out.ok ? '回來了' : '沒有成功'}</b>${out.ms && html`<small>${out.ms < 1000 ? `${Math.round(out.ms)} 毫秒` : `${(out.ms / 1000).toFixed(1)} 秒`}</small>`}<span class="sp" />${out.text && html`<${IconBtn} n="copy" size="s" label="複製結果" onClick=${async () => (await copyText(out.text)) && toast('已複製')} />`}</header><pre>${out.text || (out.structured ? JSON.stringify(out.structured, null, 2) : '沒有內容')}</pre></div>`}
    <footer class="ag-foot">${ready ? html`<${Btn} disabled=${busy} onClick=${() => { setReady(null); setOut(null); }}>回去改</${Btn}>${busy ? html`<${Btn} icon="square" onClick=${() => ctl.current?.abort()}>停止</${Btn}>` : html`<${Btn} kind="primary" icon="send" onClick=${send}>${out ? '再送一次' : '送出'}</${Btn}>`}` : html`<${Btn} kind="primary" onClick=${look}>先看會送出什麼</${Btn}>`}</footer></div>`;
}
function Server({ s, w, base, again }) {
  const pane = usePane(), [q, setQ] = useState(''), [busy, setBusy] = useState(false), [bad, setBad] = useState(null), p = w.perms(), t = q.trim().toLowerCase(), list = (s.tools || []).filter((x) => !t || [x.name, x.title, x.desc].join(' ').toLowerCase().includes(t)), [tone, text] = stateOf(s);
  const refresh = async (patch) => { setBusy(true); setBad(null); try { const r = await refreshServer({ ...s, ...patch }); toast(`有 ${r.tools.length} 個工具`, { icon: 'check' }); } catch (e) { setBad(diagnose(e, { ...s, ...patch })); } finally { setBusy(false); } };
  const remove = async () => { if (await confirm({ title: `移除「${nameOf(s)}」？`, text: '餘溫那邊也會一起移除，授權會刪掉。用到它的自動化會停在那一步。', ok: '移除', danger: true })) { await dropServer(s.id).catch(fail); pane.go(base + '/mcp'); toast('已移除'); } };
  const open = (x) => sheet(({ close }) => html`<${Try} w=${w} s=${s} t=${x} again=${again} close=${close} />`, { title: x.title || x.name, sub: x.title ? x.name : nameOf(s), size: 'm' });
  return html`<${Frame} base=${base} up=${base + '/mcp'} title=${nameOf(s)} class="ag-mcp" actions=${pane.size === 'narrow' ? html`<${IconBtn} n="refresh-cw" label="重新整理工具清單" disabled=${busy} onClick=${() => refresh()} />` : html`<${Btn} icon="refresh-cw" busy=${busy} onClick=${() => refresh()}>重新整理</${Btn}>`} more=${() => [{ label: '改網址與授權', icon: 'pencil', run: () => editServer(s) }, { label: s.on === false ? '打開' : '關閉', icon: 'power', run: () => toggleServer(s.id, s.on === false).catch(fail) }, '-', { label: '移除', icon: 'trash', danger: true, run: remove }]}>
    <div class="ag-stack"><div class="ag-gap"><p class="ag-srv-f"><span class=${'ag-dot t-' + tone}>${text}</span><span>${s.url.replace(/([?&](?:key|token|ak|api_key)=)[^&]+/gi, '$1••••')}</span><span>${s.via === 'relay' ? '經由餘溫轉送' : '直接連'}</span>${s.at && html`<span>${fmtAgo(iso(s.at))}加入</span>`}</p>
      ${bad ? html`<${Broken} d=${bad} onRelay=${() => refresh({ via: 'relay' })} onResume=${() => refresh()} />` : w.stopped() ? html`<${Broken} d=${diagnose('MCP 已停用')} onResume=${() => refresh()} />` : s.locked ? html`<${Note} tone="warn" icon="lock" action=${html`<${Btn} size="s" onClick=${() => editServer({ ...s, auth: '' })}>重新填</${Btn}>`}>授權只放在原本那台裝置，這裡要重新填一次。</${Note}>` : s.err && html`<${Broken} d=${diagnose(s.err, s)} onRelay=${() => refresh({ via: 'relay' })} />`}
      ${(s.tools?.length || 0) > 8 && html`<${Search} value=${q} onInput=${setQ} placeholder="找工具" />`}
      ${list.length ? html`<ul class="ag-tools">${list.map((x) => { const n = needInfo(w, x.need), on = p[x.need]; return html`<li key=${x.name}><button type="button" onClick=${() => open(x)}><span><b>${x.title || x.name}</b><small>${x.desc || x.name}</small></span><em class=${'t-' + (on ? RISK[n.risk] : 'gray')}>${on ? n.n : html`<${Icon} n="lock" />${n.n}`}</em><${Icon} n="caret-right" class="ag-go" /></button></li>`; })}</ul>` : html`<p class="ag-quiet">${q ? '沒有這個工具。' : s.tools ? '這台服務沒有提供工具。' : '還沒讀過工具清單，按「重新整理」。'}</p>`}</div>
      <${Calls} w=${w} sid=${s.id} again=${again} /></div></${Frame}>`;
}
export default function Mcp({ route, base = '#/agents' }) {
  const M = mcpSig.value, [, tick] = useState(0), again = () => tick((n) => n + 1), id = route?.path[1], w = window.WMCP, pane = usePane(); useEffect(() => { mcp().catch(() => {}); }, []);
  const add = () => editServer(null, (s) => pane.go(`${base}/mcp/${s.id}`)), on = M.state === 'ready' && w;
  if (on && id) { const s = w.server(id); if (s) return html`<${Server} key=${id} s=${s} w=${w} base=${base} again=${again} />`; }
  const halted = on && w.stopped(), halt = () => { w.stop(!halted); syncTools(); again(); toast(halted ? 'MCP 恢復了' : 'MCP 已全部停下，正在跑的也中斷了', { icon: halted ? 'check' : 'octagon-x' }); };
  return html`<${Frame} base=${base} title="MCP 工具" wide class="ag-mcp" actions=${on && html`<${Btn} kind="primary" icon="plus" onClick=${add}>加服務</${Btn}>`}>
    ${M.state === 'error' ? html`<${Empty} icon="cloud-off" title="目前讀不到 MCP" text=${`${M.error || '可能是網路斷了'}。這部分和餘溫共用，要連上網路才能打開。`} action=${html`<${Btn} icon="refresh-cw" onClick=${() => mcp().catch(() => {})}>再試一次</${Btn}>`} />`
      : !on ? html`<${Skeleton} lines=${5} />`
      : html`<div class=${cx('ag-mcp-g', pane.size)}><div class="ag-stack"><section class=${cx('ag-halt', halted && 'is-on')}><${Icon} n=${halted ? 'octagon-x' : 'circle-check'} /><div><b>${halted ? '全部停止了' : '運作中'}</b><p>${halted ? '芝芝、自動化和餘溫都不能用任何 MCP 工具，直到你恢復。' : '覺得不對勁時按「緊急停止」，正在跑的會中斷，之後的都擋下來。'}</p></div><${Btn} kind=${halted ? 'soft' : 'danger'} onClick=${halt}>${halted ? '恢復' : '緊急停止'}</${Btn}></section>
        <${Section} title="服務" note=${[M.servers.length && `${M.servers.length} 台`, me.value.signedIn ? '和餘溫的萬物互聯共用' : '還沒登入，只存在這台裝置'].filter(Boolean).join('，')}>${M.servers.length ? html`<${Servers} list=${M.servers} base=${base} />` : html`<${Empty} small icon="blocks" title="還沒加服務" text="加一台 MCP 服務，芝芝和自動化就能用它的工具，例如查地圖、管理專案、讀公司文件。" action=${html`<${Btn} icon="plus" onClick=${add}>加服務</${Btn}>`} />`}</${Section}>
        <${Calls} w=${w} again=${again} /></div><${Shared} w=${w} again=${again} /></div>`}</${Frame}>`;
}
