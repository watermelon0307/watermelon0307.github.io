// 隱私與安全：純本機模式、AI 資料權限、金鑰。
import { html, useState } from '../../core/lib.mjs';
import { settings } from '../../core/settings.mjs';
import { secrets, secretsSig } from '../../core/secrets.mjs';
import { fmtAgo } from '../../core/time.mjs';
import { Section, List, Field, Row, Toggle, Btn, IconBtn, Note, Input, sheet, toast, confirm, useAsync } from '../../core/ui.mjs';
import { AreaTable } from './areas.mjs';

export default function Safe() {
  const local = settings.get('ai.localOnly', false), v = secretsSig.value, [keys] = useAsync(() => secrets.list(), [v]);
  const drop = async (k) => { if (await confirm({ title: `刪除「${k.name}」？`, text: '用到它的自動化和 AI 會連不上。刪除後無法找回，要重新申請。', ok: '刪除', danger: true })) { await secrets.remove(k.name); toast('已刪除'); } };
  return html`<${Section} title="AI 資料權限"><${AreaTable} /><p class="cz-dim">新增不另外詢問，隨時可以復原；刪除、分享與外部連線一律先問。敏感資料每次都會再確認。</p></${Section}>
  <${Section} title="金鑰" action=${html`<${Btn} size="s" icon="plus" onClick=${() => editKey()}>新增</${Btn}>`}>${keys?.length ? html`<${List}>${keys.map((k) => html`<${Row} key=${k.name} icon="key-round" title=${k.name} sub=${[k.tail && `結尾 ${k.tail}`, k.hosts?.length ? `只送到 ${k.hosts.join('、')}` : '未限制網站', k.usedAt ? `${fmtAgo(k.usedAt)}用過` : '還沒用過'].filter(Boolean).join('・')} onClick=${() => editKey(k)} end=${html`<${IconBtn} n="trash" size="s" label=${`刪除 ${k.name}`} onClick=${() => drop(k)} />`} />`)}</${List}>` : html`<p class="se-none">還沒有金鑰</p>`}<p class="cz-dim">加密後只存在這台裝置，不會出現在備份、匯出檔和紀錄裡。</p></${Section}>
  <${Section} title="本機模式"><${List}><${Field} row label="純本機模式" hint=${local ? '雲端 AI、推播、線上語音已停用' : '開啟後，內容不會離開這台裝置'}><${Toggle} on=${local} label="純本機模式" onChange=${(on) => settings.set('ai.localOnly', on || undefined)} /></${Field}></${List}><p class="cz-dim">內容存在這台裝置，沒有追蹤。使用雲端 AI、同步或自己接的服務時，才送出那一次需要的內容。</p></${Section}>`;
}
export const editKey = (k) => sheet(({ close }) => html`<${KeyForm} k=${k} close=${close} />`, { title: k ? k.name : '新增金鑰', size: 's', center: true });
function KeyForm({ k, close }) {
  const [name, setName] = useState(k?.name || ''), [val, setVal] = useState(''), [hosts, setHosts] = useState((k?.hosts || []).join('、')), [err, setErr] = useState(''), hs = hosts.split(/[\s,，、]+/).map((h) => h.replace(/^https?:\/\//, '').replace(/\/.*$/, '').trim()).filter(Boolean);
  const save = async () => { try { if (val) await secrets.set(name, val.trim(), { hosts: hs, note: k?.note }); else if (k) await secrets.edit(k.name, { hosts: hs }); else throw new Error('請貼上金鑰'); close(); toast('已儲存'); } catch (e) { setErr(e.message); } };
  return html`<form class="cz-form" autocomplete="off" onSubmit=${(e) => { e.preventDefault(); save(); }}>${!k && html`<${Field} label="名稱"><${Input} value=${name} onInput=${setName} placeholder="例如：天氣服務" aria-label="名稱" /></${Field}>`}<${Field} label=${k ? '新的金鑰' : '金鑰'} hint=${k ? '留空就不改' : ''}><${Input} type="password" value=${val} onInput=${setVal} aria-label="金鑰" autocomplete="new-password" spellcheck="false" /></${Field}><${Field} label="限定網站" hint="留空表示不限；填了，貼錯網址時不會送出"><${Input} value=${hosts} onInput=${setHosts} placeholder="api.example.com" aria-label="限定網站" /></${Field}>${err && html`<${Note} tone="bad">${err}</${Note}>`}<${Btn} type="submit" kind="primary" block>儲存</${Btn}></form>`;
}
