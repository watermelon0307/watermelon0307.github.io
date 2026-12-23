// 設定頁的「信件」。
import { html } from '../../core/lib.mjs';
import { settings } from '../../core/settings.mjs';
import { store } from '../../core/store.mjs';
import { usePane } from '../../core/router.mjs';
import { Area, Btn, Card, Field, List, Row, Section, Select, TagField, Toggle, confirm, menu, toast } from '../../core/ui.mjs';
import { addressOf, can, mailboxes, stale } from './data.mjs';

const ABLE = [['read', '收信'], ['update', '整理'], ['create', '存草稿'], ['external', '寄信']], AGES = [[90, '三個月前的'], [180, '半年前的'], [365, '一年前的']];
async function clean(days, label) { const old = stale(days); if (!old.length) return toast('沒有這麼舊的信'); if (await confirm({ title: `清掉 ${old.length} 串${label}信？`, text: '只刪芝芝裡的，信箱裡的不會動。加星號的和連到別的內容的會留著。', ok: '清掉', danger: true })) { store.remove(old.map((t) => t.id), { label: '清掉舊信' }); toast(`清掉 ${old.length} 串`, { undo: true }); } }
export default function MailSettings() {
  const pane = usePane(), boxes = mailboxes(), g = (k, d) => settings.get(k, d);
  return html`<div class="cz-form"><${Section} title="信箱"><${List}>${boxes.map((c) => html`<${Row} key=${c.id} icon="envelope-simple" title=${addressOf(c)} sub=${`可以${ABLE.filter(([k]) => can(c, k)).map(([, l]) => l).join('、')}`} href=${'#/agents/connect/' + c.id} />`)}<${Row} icon="plus" title=${boxes.length ? '接另一個 Gmail' : '接 Gmail'} onClick=${() => pane.go('#/agents/connect/gmail?need=read,create,update,external&back=' + encodeURIComponent('#/settings/mail'))} /></${List}></${Section}>
    <${Card}><div class="cz-form"><${Field} label="自動收信" hint="芝芝開著的時候，每 15 分鐘看一次" row><${Toggle} on=${g('mail.auto', true)} label="自動收信" onChange=${(v) => settings.set('mail.auto', v)} /></${Field}><${Field} label="信裡的外部圖片" hint="載入圖片，寄件人就會知道你打開過" row><${Select} value=${g('mail.images', 'ask')} label="外部圖片" options=${[{ v: 'ask', label: '先擋著' }, { v: 'always', label: '都載入' }]} onChange=${(v) => settings.set('mail.images', v)} /></${Field}></div></${Card}>
    <${Card}><div class="cz-form"><${Field} label="信末的署名"><${Area} value=${g('mail.sign', '')} rows=${2} placeholder="例如 王小明" onInput=${(v) => settings.set('mail.sign', v)} /></${Field}><${Field} label="我的其他 Email" hint="匯入信件時，用來分出哪些是你寄的"><${TagField} value=${g('mail.me', [])} placeholder="name@example.com" onChange=${(v) => settings.set('mail.me', v.map((x) => x.trim().toLowerCase()).filter((x) => x.includes('@')))} /></${Field}></div></${Card}>
    <${Card}><${Field} label="清掉舊信" hint="只刪芝芝裡的，信箱裡的不會動" row><${Btn} onClick=${(e) => menu(e.currentTarget, AGES.map(([d, label]) => ({ label, run: () => clean(d, label) })))}>選多舊</${Btn}></${Field}></${Card}></div>`;
}
