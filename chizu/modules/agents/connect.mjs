// 連接：MCP 服務。和餘溫的「萬物互聯」同一份清單、憑證與權限，這裡加的那邊也有。
import { html, useState, useEffect } from '../../core/lib.mjs';
import {ToolList} from './mcp-check.mjs';
import { mcp, restoreOn, setRestore, mcpSig, addServer, refreshServer, toggleServer, dropServer, syncTools } from '../../ai/mcp.mjs';
import { openWarmth } from '../../core/account.mjs';
import { online } from '../../shell/state.mjs';
import { Section, List, Row, Field, Input, Toggle, Btn, IconBtn, Note, Empty, Skeleton, Brand, sheet, toast, confirm, cx } from '../../core/ui.mjs';

const hostOf = (u) => { try { return new URL(u).hostname; } catch { return ''; } };
const say = (s) => (s.err ? s.err : s.on === false ? '已關閉' : `${(s.tools || []).length} 個工具`);
function StartSetting() {
  return html`<${List}><${Row} icon="plug-2" title="啟動時載入工具" sub="只讀這台裝置上已授權的清單，不會自動呼叫服務。"
    end=${html`<${Toggle} label="啟動時載入工具" on=${restoreOn()} onChange=${setRestore}/>`}/></${List}>`;
}

export function Connect() {
  const m = mcpSig.value, [busy, setBusy] = useState(''), connected = online.value;
  useEffect(() => { if (connected) mcp().then(syncTools, () => {}); }, [connected]);
  const work = async (id, fn) => { setBusy(id); try { await fn(); } catch (e) { toast(e.message, { tone: 'bad' }); } setBusy(''); };
  // 離線包沒有餘溫的連接程式。保留本機開關，重連後只讀已授權的清單，不自動執行工具。
  if (!connected && m.state !== 'ready') return html`<${Section} title="MCP 服務">
    <${Note}>目前離線。連網後會載入服務清單，現在仍可瀏覽 MCP 市集。</${Note}>
    <${StartSetting} />
  </${Section}>`;
  if (m.state === 'error') return html`<${Note} tone="bad" action=${html`<${Btn} size="s" onClick=${() => mcp().catch(() => {})}>再試一次</${Btn}>`}>${m.error}</${Note}>`;
  if (m.state !== 'ready') return html`<${Skeleton} lines=${4} />`;
  return html`${m.reason&&html`<${Note}>${m.reason}</${Note}>`}
  <${Section} title="MCP 服務"  note=${m.servers.length ? `可用 ${m.tools} 個工具` : ''} action=${html`<${Btn} size="s" icon="plus" onClick=${add}>新增</${Btn}>`}>${m.servers.length ? html`<${List}>${m.servers.map((s) => html`<${Row} key=${s.id} class=${cx(s.on === false && 'is-dim')} lead=${html`<span class="ag-logo"><${Brand} id="mcp" name=${s.name} size=${22} /></span>`} title=${s.name || hostOf(s.url)} sub=${html`${hostOf(s.url)}・<i class=${cx('ag-s', s.err ? 'is-bad' : s.on !== false && 'is-ok')}>${say(s)}</i>`} onClick=${() => detail(s)} end=${html`<${IconBtn} n="arrow-clockwise" label=${`重新連接${s.name}`} disabled=${!!m.reason||busy===s.id||s.locked} onClick=${() => work(s.id, async () => { await refreshServer(s); toast('更新了', { tone: 'ok' }); })} /><${Toggle} on=${s.on !== false} label=${`打開${s.name}`} onChange=${(on) => work('', () => toggleServer(s.id, on))} />`} />`)}</${List}>` : html`<${Empty} small icon="plug-2" title="還沒有連接服務" text="接上後，助手就能使用它的工具。" action=${html`<${Btn} icon="plus" onClick=${add}>新增 MCP 服務</${Btn}>`} />`}</${Section}>
  <${StartSetting} />
  <${Section} title="更多連接"><${List}><${Row} icon="plugs-connected" title="萬物互聯" sub="工具市集、外賣、QQ 與角色權限" onClick=${() => openWarmth('Connect.html')} /><${Row} icon="shield-check" title="工具權限" sub="哪一類工具可以用" onClick=${() => openWarmth('Connect.html', '#perm')} /><${Row} lead=${html`<span class="cz-row-ic"><${Brand} id="github" name="GitHub" size=${20} /></span>`} title="GitHub" sub="帶倉庫進來改" onClick=${() => openWarmth('GitHub.html')} /></${List}></${Section}>`;
}
const add = () => addFromMarket('');
export const addFromMarket = name => sheet(({ close }) => html`<${Form} name=${name} close=${close} />`, { title: '新增 MCP 服務', size: 'm' });
function Form({ close, name }) {
  const [s, set] = useState({ name, url: '', auth: '' }), [busy, setBusy] = useState(false), [bad, setBad] = useState(''), up = (x) => { set((o) => ({ ...o, ...x })); setBad(''); };
  const go = async () => { setBusy(true); try { const r = await addServer({ ...s, name: s.name.trim(), url: s.url.trim(), auth: s.auth.trim() }); toast(`接上了，有 ${(r.tools || []).length} 個工具`, { tone: 'ok' }); close(); } catch (e) { setBad(/URL/.test(e.message) ? '網址不完整' : e.message); setBusy(false); } };
  return html`<div class="cz-form"><${Field} label="服務網址"><${Input} type="url" value=${s.url} placeholder="https://" aria-label="服務網址" onInput=${(url) => up({ url })} /></${Field}><${Field} label="名稱"><${Input} value=${s.name} placeholder=${hostOf(s.url) || '可以不填'} aria-label="名稱" onInput=${(name) => up({ name })} /></${Field}><${Field} label="存取權杖" hint="選填，加密保存在這台裝置"><${Input} type="password" autocomplete="off" value=${s.auth} aria-label="存取權杖" onInput=${(auth) => up({ auth })} /></${Field}>${bad && html`<${Note} tone="bad">${bad}</${Note}>`}<footer class="cz-out-f"><span class="sp" /><${Btn} kind="primary" busy=${busy} disabled=${!hostOf(s.url)} onClick=${go}>連接</${Btn}></footer></div>`;
}
const detail = (s) => sheet(({ close }) => html`<div class="ag-mcp"><${ToolList} id=${s.id}/><footer class="cz-out-f"><${Btn} kind="plain" onClick=${async () => { if (await confirm({ title: `移除「${s.name}」？`, text: '萬物互聯那邊也會一起移除。', ok: '移除', danger: true })) { try{await dropServer(s.id);close();}catch(e){toast(e.message);} } }}>移除</${Btn}><span class="sp" /><${Btn} onClick=${() => close()}>完成</${Btn}></footer></div>`, { title: s.name, sub: hostOf(s.url), size: 'm' });
