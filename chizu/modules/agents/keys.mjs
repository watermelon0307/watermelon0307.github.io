// 憑證：每一把鑰匙叫什麼、能送到哪裡、誰在用、多久沒用了。看不到內容，只有末四碼。
import { html, useState, useRef } from '../../core/lib.mjs';
import { secrets } from '../../core/secrets.mjs';
import { titleOf } from '../../core/registry.mjs';
import { usePane } from '../../core/router.mjs';
import { fmtAgo, diffDays, today } from '../../core/time.mjs';
import { Icon, Btn, Chip, Input, Field, Empty, sheet, menu, confirm, toast, cx } from '../../core/ui.mjs';
import { Frame, fail, useSecrets } from './kit.mjs';
import { store } from '../../core/store.mjs';
import { providers } from '../../ai/providers.mjs';
import { connections } from '../../connect/connections.mjs';

const IDLE = 60;                                                                    // 幾天沒用就提醒
const mentions = (v, name) => (typeof v === 'string' ? v === name || v.includes(`secret:${name}}`) || v.includes(`secret:${name} `) : Array.isArray(v) ? v.some((x) => mentions(x, name)) : v && typeof v === 'object' ? Object.values(v).some((x) => mentions(x, name)) : false);
/** 誰在用這把鑰匙 → [{ icon, title, sub, to }] */
export function usersOf(name, base = '#/agents') {
  return [...providers().filter((p) => p.secret === name).map((p) => ({ icon: 'brain', title: p.name, sub: '模型', to: base + '/models' })),
    ...connections.value.filter((c) => Object.values(c.secrets || {}).includes(name)).map((c) => ({ icon: 'plug', title: c.name, sub: '第三方連接', to: base + '/connect/' + c.id })),
    ...store.all('flow').filter((f) => mentions(f.trigger, name) || (f.nodes || []).some((n) => mentions(n.params, name)) || mentions(f.variables, name)).map((f) => ({ icon: 'workflow', title: titleOf(f), sub: '自動化', to: '#/flow/edit/' + f.id }))];
}
const hostList = (t) => [...new Set(String(t || '').split(/[\s,，、]+/).map((h) => h.trim().toLowerCase().replace(/^[a-z]+:\/\//, '').replace(/[/?#].*$/, '').replace(/:\d+$/, '')).filter(Boolean))];
const badHost = (h) => !/^(localhost|(\d{1,3}\.){3}\d{1,3}|([a-z0-9-]+\.)+[a-z]{2,})$/.test(h);

function Edit({ k, close }) {
  const [name, setName] = useState(k?.name || ''), [value, setValue] = useState(''), [hosts, setHosts] = useState((k?.hosts || []).join('、')), [note, setNote] = useState(k?.note || ''), [err, setErr] = useState({}), [busy, setBusy] = useState(false), now = useRef({ name, value, hosts, note });
  // 儲存時讀最新打的字：畫面還沒重畫就按下去，也不會漏掉剛填的主機限制
  const typing = (key, set) => (v) => { now.current[key] = v; set(v); };
  const save = async () => {
    const { name, value, hosts, note } = now.current;
    const list = hostList(hosts), bad = list.filter(badHost), e = {};
    if (!name.trim()) e.name = '取個名字，之後在流程裡用名字找它'; else if (/[{}\n]/.test(name)) e.name = '名稱不能有大括號或換行'; else if (!k && await secrets.has(name.trim())) e.name = '這個名稱已經有了。要換內容的話，用那一把的「換新」';
    if (!k && !value.trim()) e.value = '貼上金鑰、密碼或權杖'; if (bad.length) e.hosts = `「${bad[0]}」不像主機名稱，例如 api.example.com`;
    setErr(e); if (Object.keys(e).length) return; setBusy(true);
    try { if (k && !value.trim()) await secrets.edit(k.name, { hosts: list, note: note.trim() }); else await secrets.set(name.trim(), value.trim(), { hosts: list, note: note.trim() }); close(); toast(k ? (value.trim() ? `「${k.name}」換成新的了` : '已儲存') : `「${name.trim()}」存好了`, { icon: 'key-round' }); } catch (x) { fail(x); setBusy(false); }
  };
  return html`<div class="ag-form">${!k && html`<${Field} label="名稱" error=${err.name} hint="例如：天氣服務"><${Input} value=${name} onInput=${typing('name', setName)} auto /></${Field}>`}
    <${Field} label=${k ? '新的內容' : '內容'} error=${err.value} hint=${k ? `現在是 ••••${k.tail || ''}。只改下面的設定就不用填` : '金鑰、密碼或權杖。存好之後就看不到全部了，自己另外留一份'}><${Input} type="password" value=${value} onInput=${typing('value', setValue)} autocomplete="new-password" spellcheck="false" /></${Field}>
    <${Field} label="只能送到這些主機" error=${err.hosts} hint="用頓號或空白分開，子網域也算。填了之後，就算流程被改掉，也不會送去別的地方"><${Input} value=${hosts} onInput=${typing('hosts', setHosts)} placeholder="api.example.com" autocapitalize="off" spellcheck="false" /></${Field}>
    <${Field} label="備註"><${Input} value=${note} onInput=${typing('note', setNote)} placeholder="什麼時候會過期、在哪裡申請的" /></${Field}>
    <footer class="ag-foot"><${Btn} onClick=${() => close()}>取消</${Btn}><${Btn} kind="primary" busy=${busy} onClick=${save}>${k ? '儲存' : '存起來'}</${Btn}></footer></div>`;
}
const openKey = (k) => sheet(({ close }) => html`<${Edit} k=${k} close=${close} />`, { title: k ? `「${k.name}」` : '新增憑證', size: 'm' });

function Key({ k, base }) {
  const pane = usePane(), users = usersOf(k.name, base), age = diffDays((k.usedAt || k.at || today()).slice(0, 10), today()), idle = !users.length ? '沒有地方在用，可以刪掉' : age > IDLE ? `${age} 天沒用過了` : '';
  const drop = async () => { if (await confirm({ title: `刪除「${k.name}」？`, text: users.length ? `${users.map((u) => `「${u.title}」`).join('、')}會停止運作，要重新填一把才會恢復。刪掉後救不回來。` : '刪掉後救不回來，要用得重新貼一次。', ok: '刪除', danger: true })) { await secrets.remove(k.name); toast(`「${k.name}」已刪除`); } };
  return html`<li class="ag-key"><span class="ag-key-i"><${Icon} n="key-round" /></span><div class="ag-key-n"><b>${k.name}</b><code>${k.tail ? `•••• ${k.tail}` : '••••••••'}</code>${k.note && html`<small>${k.note}</small>`}</div>
    <div class="ag-key-h"><small>可以送到</small>${k.hosts?.length ? html`<span>${k.hosts.join('、')}</span>` : html`<button type="button" class="ag-warn" onClick=${() => openKey(k)}>沒有限制，指定主機</button>`}</div>
    <div class="ag-key-u"><small>誰在用</small><div class="cz-chips">${users.length ? users.map((u) => html`<${Chip} key=${u.sub + u.title} icon=${u.icon} title=${u.sub} onClick=${() => pane.go(u.to)}>${u.title}</${Chip}>`) : html`<span class="is-dim">沒有</span>`}</div></div>
    <div class="ag-key-t"><small>最後使用</small><span>${k.usedAt ? fmtAgo(k.usedAt) : '沒用過'}</span></div>
    <div class="ag-key-a"><${Btn} size="s" onClick=${() => openKey(k)}>換新</${Btn}><${Btn} size="s" kind="plain" class="is-icon" aria-label="更多" title="更多" icon="dots-three" onClick=${(e) => menu(e, [{ label: '改主機與備註', icon: 'pencil', run: () => openKey(k) }, { label: '刪除', icon: 'trash', danger: true, run: drop }])} /></div>
    ${idle && html`<p class=${cx('ag-key-w', !users.length && 'is-gone')}><${Icon} n="info" />${idle}${!users.length && html`<button type="button" class="cz-link" onClick=${drop}>刪除</button>`}</p>`}</li>`;
}
export default function Keys({ base = '#/agents' }) {
  const pane = usePane(), list = [...useSecrets()].sort((a, b) => ((b.usedAt || b.at || '') > (a.usedAt || a.at || '') ? 1 : -1)), add = () => openKey(null);
  return html`<${Frame} base=${base} title="憑證" wide actions=${html`<${Btn} kind="primary" icon="plus" onClick=${add}>新增</${Btn}>`}><div class="ag-gap">
    ${list.length ? html`<ul class="ag-keys">${list.map((k) => html`<${Key} key=${k.name} k=${k} base=${base} />`)}</ul>` : html`<${Empty} icon="key-round" title="還沒有存放憑證" text="接模型、連第三方服務、寫自動化要用的金鑰和密碼都放這裡。流程和匯出檔只會有名字，不會有內容。" action=${html`<${Btn} icon="plus" onClick=${add}>新增憑證</${Btn}>`} />`}
    <div class="ag-key-f"><${Icon} n="lock" /><div><b>只放在這台裝置</b><p>內容加密後存在這個瀏覽器，不會跟著同步、備份或分享出去。換一台裝置，或清掉瀏覽器資料之後，要重新填一次。MCP 服務的授權另外放在餘溫的憑證庫，到<button type="button" class="cz-link" onClick=${() => pane.go(base + '/mcp')}>MCP 工具</button>管理。</p></div></div></div></${Frame}>`;
}
