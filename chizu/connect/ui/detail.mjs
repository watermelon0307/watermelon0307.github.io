// 一個連線：狀態、可以做什麼、誰在用、試一次、設定、中斷。
import { html, useState } from '../../core/lib.mjs';
import { usePane } from '../../core/router.mjs';
import { Page, Section, List, Row, Btn, Icon, Empty, EditText, Note, sheet, toast, useAsync, cx } from '../../core/ui.mjs';
import { secrets, secretsSig } from '../../core/secrets.mjs';
import { fmtAgo } from '../../core/time.mjs';
import { serviceOf, fieldsOf, LEVEL_NAMES } from '../registry.mjs';
import { connection, updateConnection, confirmConnection, testConnection, usesOf, handle, asConnectError } from '../connections.mjs';
import { signIn, keepTokens, PROVIDERS } from '../oauth.mjs';
import { pickFolder, folderReady } from '../folder.mjs';
import { ConnectError } from '../errors.mjs';
import { Mark, Trouble, val, stateOf, openTo } from './parts.mjs';
import { Levels, Fields, Choice, choiceOf, configOf, missing } from './setup.mjs';
import { retest } from './list.mjs';
import { askDrop } from './drop.mjs';
import { tryAction } from './try.mjs';
import { importFrom } from './import.mjs';

const LATER = new Set(['unreachable', 'timeout', 'offline', 'server']);                 // 不是設定錯，是對方現在連不到
// 改設定：和連接時同一張表單。機密不會顯示出來，要換才重新填
function Edit({ c, s, base, close }) {
  const [values, setValues] = useState(() => ({ ...c.config })), [more, setMore] = useState(false), [busy, setBusy] = useState(false), [error, setError] = useState(null), [miss, setMiss] = useState([]);
  const set = (id, v) => { setValues((o) => ({ ...o, [id]: v })); setMiss([]); }, choice = choiceOf(s);
  // 先測過才存；對方剛好沒開機時，也可以先存起來
  const save = async (test) => {
    const lack = missing(s, values, c.secrets); setMiss(lack); if (lack.length) return;
    const { config, secret } = configOf(s, values); setBusy(true); setError(null);
    try { await updateConnection(c.id, { config, secrets: secret, test }); toast(test ? '改好了，測試也通過' : '改好了，還沒測試', { tone: test ? 'ok' : undefined }); close(); } catch (e) { setError(asConnectError(e)); } finally { setBusy(false); }
  };
  return html`<div class="cn-sheet"><div class="cn-form">${choice && html`<${Choice} f=${choice} value=${values[choice.id]} onChange=${(v) => set(choice.id, v)} />`}<${Fields} ...${{ s, values, set, stored: c.secrets || {}, miss, base, more, setMore }} /></div>${error && html`<${Trouble} error=${error} s=${s} base=${base}>${LATER.has(error.code) && html`<${Btn} onClick=${() => save(false)}>先存起來，之後再測</${Btn}>`}</${Trouble}>`}<div class="cn-acts"><${Btn} onClick=${() => close()}>取消</${Btn}><${Btn} kind="primary" busy=${busy} onClick=${() => save(true)}>測試並儲存</${Btn}></div></div>`;
}
function Config({ c, s }) {
  const [kept] = useAsync(() => secrets.list(), [secretsSig.value]), tail = (id) => kept?.find((k) => k.name === c.secrets?.[id])?.tail;
  const rows = fieldsOf(s, c.config).map((f) => { const v = c.config[f.id]; return [f, f.secret ? (c.secrets?.[f.id] ? `已存好${tail(f.id) ? `，結尾是 ${tail(f.id)}` : ''}` : '') : f.type === 'select' ? (val(f.options, c.config) || []).find((o) => o.v === (v ?? val(f.default)))?.label : f.type === 'map' ? Object.keys(v || {}).join('、') : f.type === 'mcp' ? (v ? '已選好' : '') : v]; }).filter(([, v]) => v);
  if (c.config.relay) rows.push([{ id: 'relay', label: '連線方式' }, '經過自己的轉接']);
  return rows.length > 0 && html`<dl class="cn-dl">${rows.map(([f, v]) => html`<div key=${f.id}><dt>${f.label}</dt><dd>${String(v)}</dd></div>`)}</dl>`;
}
function Health({ c, busy, onTest }) {
  const st = stateOf(c), x = c.status, flows = [x?.at && `${fmtAgo(x.at)}測過`, c.usedAt ? `${fmtAgo(c.usedAt)}用過` : '還沒用過'].filter(Boolean).join('・');
  return html`<div class=${`cn-health t-${st.tone}`}><${Icon} n=${st.icon} /><span><b>${{ ok: '連線正常', warn: '連得上，有一件事要留意' }[st.tone] || '還沒測試過'}</b><small>${[x?.ok && x.note, flows].filter(Boolean).join('・')}</small></span><${Btn} busy=${busy} onClick=${onTest}>測試</${Btn}></div>`;
}

export function Detail({ id, base, back, from }) {
  const pane = usePane(), c = connection(id), s = c && serviceOf(c.service), [busy, setBusy] = useState(false), [level, setLevel] = useState(''), [fresh, setFresh] = useState(null);
  const [, resumed] = useState(() => { if (back?.resume?.id === id) (back.error ? Promise.reject(back.error) : takeTokens(id, back.tokens, back.resume.allow)).catch((e) => setFresh(asConnectError(e))); return 0; });
  if (!c || !s) return html`<${Page} title="應用連接" back=${() => pane.go(base + '/connect')} class="cn"><${Empty} icon="unplug" title="這個連線已經不在了" text="可能已經中斷，或是在別的裝置建立的。" action=${html`<${Btn} onClick=${() => pane.go(base + '/connect')}>回應用連接</${Btn}>`} /></${Page}>`;
  const o = s.auth.oauth, folder = val(s.auth.folder, c.config), flows = usesOf(id), wrong = fresh || (c.status?.ok === false ? new ConnectError(c.status.message, { code: c.status.code, steps: c.status.steps || [], open: c.status.open }) : null);
  const test = async () => { setFresh(null); const r = await retest(c, setBusy); if (!r.ok) setFresh(r.error); };
  const settle = async (p) => { try { await p; setFresh(null); await test(); } catch (e) { const x = asConnectError(e); if (x.code !== 'stopped') setFresh(x); } };
  // 要在按下的當下開視窗，所以 signIn 前面不能等任何東西
  const again = (allow = c.allow) => signIn(o.provider, { clientId: c.config.clientId, scopes: o.scopes({ ...c.config, allow }), loginHint: c.config.account || '', resume: { id, allow } }).then((t) => takeTokens(id, t, allow));
  const setAllow = (allow, l, on) => {
    const more = on && o && o.scopes({ ...c.config, allow }).some((x) => !o.scopes({ ...c.config, allow: c.allow }).includes(x));
    if (!more) { updateConnection(id, { allow }).catch((e) => toast(e.message, { tone: 'bad' })); return; }
    setLevel(l); toast(`要再登入一次 ${PROVIDERS[o.provider].name}，多給「${LEVEL_NAMES[l]}」這項權限`); again(allow).catch((e) => toast(e.message, { tone: 'bad' })).finally(() => setLevel(''));
  };
  const edit = () => sheet(({ close }) => html`<${Edit} c=${c} s=${s} base=${base} close=${close} />`, { title: `${c.name}${/[\w)]$/.test(c.name) ? ' ' : ''}的設定`, size: 'm' });
  const change = async () => { const f = await pickFolder(); if (f) await updateConnection(id, { folder: f }); };
  const fix = o ? html`<${Btn} icon="sign-in" onClick=${() => settle(again())}>重新授權</${Btn}>` : folder ? html`<${Btn} onClick=${() => settle(handle(c).folder().then((h) => folderReady(h, { ask: true })))}>重新允許</${Btn}><${Btn} onClick=${() => settle(change())}>換一個資料夾</${Btn}>` : html`<${Btn} onClick=${edit}>改設定</${Btn}>`;
  const run = async (fn, ok) => { setBusy(true); try { toast((await fn(handle(c)), ok), { tone: 'ok' }); } catch (e) { setFresh(asConnectError(e)); } finally { setBusy(false); } };
  const extra = async () => { setBusy(true); try { toast(await s.extra.run(handle(c)), { tone: 'ok', action: s.extra.page && { label: '去看看', run: () => openTo(pane, base, s.extra.page) } }); } catch (e) { setFresh(asConnectError(e)); } finally { setBusy(false); } };

  return html`<${Page} class="cn" back=${() => pane.go(from || base + '/connect')} title=${html`<div class=${cx('cn-title', [...c.name].length > 14 && 'is-long')}><${Mark} s=${s} /><${EditText} tag="h1" value=${c.name} onSave=${(name) => updateConnection(id, { name })} /></div>`} sub=${[s.name !== c.name && s.name, c.status?.who !== c.name && c.status?.who].filter(Boolean).join('・') || s.desc}>
    ${wrong ? html`<${Trouble} error=${wrong} s=${s} base=${base}>${fix}<${Btn} busy=${busy} onClick=${test}>再測一次</${Btn}></${Trouble}>` : html`<${Health} ...${{ c, busy, onTest: test }} />${c.status?.warn && html`<${Note} tone="warn">${c.status.warn}</${Note}>`}`}
    ${!wrong && c.status?.ask && html`<${Note} tone="info" action=${html`<${Btn} size="s" onClick=${() => confirmConnection(id)}>有收到</${Btn}>`}>${c.status.ask}</${Note}>`}
    <${Section} title="芝芝可以做什麼"><${Levels} s=${s} allow=${c.allow} busy=${level} onChange=${setAllow} /></${Section}>
    <${Section} title="誰在用" note=${flows.length ? `${flows.length} 個` : ''}>${flows.length ? html`<${List}>${flows.map((f) => html`<${Row} key=${f.id} icon=${f.icon || 'workflow'} title=${f.title || '未命名的流程'} sub=${f.steps?.join('、')} meta=${f.enabled === false ? '沒有開' : ''} onClick=${() => pane.go(f.route)} />`)}</${List}>` : html`<div class="cn-aside is-flat"><span><small>還沒有流程用到它。</small></span><${Btn} icon="workflow" onClick=${() => pane.go('#/flow/new')}>做一個自動化</${Btn}></div>`}</${Section}>
    ${(s.actions.length > 0 || s.extra) && html`<${Section} title="試一次" note="看看它給你什麼"><${List}>
      ${s.tryIt && html`<${Row} icon="send" title=${s.tryIt.label} sub="確認真的收得到" onClick=${() => run(s.tryIt.run, '已經送出，去看看有沒有收到')} end=${html`<${Icon} n="caret-right" />`} />`}
      ${s.extra && html`<${Row} icon="brain" title=${s.extra.label} sub=${s.extra.hint} onClick=${extra} end=${html`<${Icon} n="caret-right" />`} />`}
      ${s.actions.map((a) => { const on = c.allow.includes(a.level); return html`<${Row} key=${a.id} icon=${a.icon} title=${a.name} sub=${on ? a.desc : `先在上面打開「${LEVEL_NAMES[a.level]}」`} class=${on ? '' : 'cn-off'} onClick=${on ? () => tryAction(c, s, a, base) : undefined} end=${on && html`<${Icon} n="caret-right" />`} />`; })}</${List}></${Section}>`}
    ${s.importer === 'flomo' && html`<div class="cn-aside"><span><b>把以前的記錄搬進來</b><small>在 flomo 匯出所有內容，選那個 zip。</small></span><${Btn} icon="upload" onClick=${() => importFrom('flomo')}>選匯出檔</${Btn}></div>`}
    <${Section} title="設定" action=${folder ? html`<${Btn} size="s" onClick=${() => settle(change())}>換一個資料夾</${Btn}>` : html`${o && html`<${Btn} size="s" onClick=${() => settle(again())}>重新授權</${Btn}>`}<${Btn} size="s" onClick=${edit}>修改</${Btn}>`}><${Config} c=${c} s=${s} /></${Section}>
    <div class="cn-end"><${Btn} kind="danger" icon="unplug" onClick=${async () => { if (await askDrop(c)) pane.go(base + '/connect'); }}>中斷連線</${Btn}><small>${flows.length ? `${flows.length} 個流程會受影響，按下去會先列給你看。` : '會先請你確認。'}</small></div>
  </${Page}>`;
}
// 授權回來：先存權杖和新的權限，再測一次
async function takeTokens(id, tokens, allow) { await keepTokens(handle(connection(id)), tokens); if (allow) await updateConnection(id, { allow }); return testConnection(id).then((r) => { if (!r.ok) throw r.error; toast('授權好了', { tone: 'ok' }); return r; }); }
