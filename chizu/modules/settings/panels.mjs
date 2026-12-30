// 設定裡「芝芝本身」的幾節：語言、首頁、側邊欄、通知、語音、空間。個人資料在 jar.mjs，隱私在 safe.mjs，帳號在 account.mjs。
import { html, useState } from '../../core/lib.mjs';
import { settings } from '../../core/settings.mjs';
import { lang, setLang, LANGS as UI_LANGS } from '../../core/lang.mjs';
import { store } from '../../core/store.mjs';
import { db } from '../../core/db.mjs';
import { blobs } from '../../core/blobs.mjs';
import { kindInfo } from '../../core/registry.mjs';
import { go } from '../../core/router.mjs';
import { me } from '../../core/account.mjs';
import { permission, askPermission, whyNot, push, enablePush, disablePush, show } from '../../core/notify.mjs';
import { LANGS, voices, speak, stopSpeak, speaking, canSpeak, canListen } from '../../core/speech.mjs';
import { addSamples, hasSamples, removeSamples, samplesOf } from '../../core/samples.mjs';
import { barItems, setBar } from '../../shell/nav.mjs';
import { NAV_MODES, navKept, setNav, wide, waysHere, aiWay, setWay, kitOpen, showKit } from '../../shell/state.mjs';
import { NavEditor } from '../../shell/nav-edit.mjs';
import { entries } from '../../core/entries.mjs';
import { Section, List, Field, Row, Select, Slider, Toggle, Btn, Icon, Note, Progress, TimeField, ReminderField, menu, toast, useAsync, isPhone, cx } from '../../core/ui.mjs';

const S = (k, d) => settings.get(k, d), set = (k, d) => (v) => settings.set(k, v === d ? undefined : v);
const size = (n) => (n < 1024 ? `${n} B` : n < 1048576 ? `${Math.round(n / 1024)} KB` : n < 1073741824 ? `${(n / 1048576).toFixed(n < 10485760 ? 1 : 0)} MB` : `${(n / 1073741824).toFixed(1)} GB`);

export const Lang = () => html`<${Section} title="語言"><${List}><${Field} row label="介面語言" hint="與餘溫同步"><${Select} label="介面語言" value=${lang} options=${UI_LANGS} onChange=${setLang} /></${Field}></${List}></${Section}>`;

export function Home() {
  const [M] = useAsync(() => import('../today/layout.mjs'), []), auto = S('today.auto', false); if (!M) return null;
  return html`<${Section} title="首頁"><${List}><${Field} row label="佈局"><${Select} size="s" label="佈局" value=${M.currentLayout().id} disabled=${auto} options=${M.layouts().map((l) => ({ v: l.id, label: l.name }))} onChange=${M.useLayout} /></${Field}><${Field} row label="依時段切換" hint="早上、工作、晚上各用一套"><${Toggle} on=${auto} label="依時段切換" onChange=${set('today.auto', false)} /></${Field}><${Row} icon="pencil-simple" title="編輯佈局" sub="加入、移除、調整小工具" onClick=${() => go('#/today?edit=1')} end=${html`<${Icon} n="caret-right" />`} /></${List}></${Section}>`;
}

// 三種樣子各畫一張小圖，選了馬上換
const Look = ({ v }) => html`<span class=${cx('se-nm-p', 'is-' + v)} aria-hidden="true"><i>${[0, 1, 2, 3].map((k) => html`<b key=${k} />`)}</i><em /></span>`;
export function NavModes() {
  const at = navKept.value; return html`<div class="se-nm" role="radiogroup" aria-label="側邊欄的樣子">${NAV_MODES.map((m) => html`<button type="button" key=${m.v} role="radio" aria-checked=${at === m.v} class=${cx(at === m.v && 'is-on')} onClick=${() => setNav(m.v)}><${Look} v=${m.v} /><span>${m.label}</span></button>`)}</div>`;
}
export function Nav() {
  const bar = barItems(), swap = (e, i) => menu(e.currentTarget, entries().map((x) => ({ label: x.name, icon: x.icon, checked: bar[i].id === x.id, run: () => setBar(i, x.id) })), { title: '這一格放什麼' });
  const side = html`<${Section} key="s" title="側邊欄" note=${isPhone.value ? '電腦和平板；手機在抽屜裡' : wide.value ? '' : '平板分開記'}>${!isPhone.value && html`<${NavModes} />`}<${NavEditor} /></${Section}>`, foot = html`<${Section} key="b" title="底部導覽" note="手機，按一格就能換" action=${settings.get('nav.bar') && html`<${Btn} size="s" kind="plain" onClick=${() => settings.set('nav.bar', undefined)}>恢復預設</${Btn}>`}><div class="se-bar">${bar.map((x, i) => html`${i === 2 && html`<i key="plus"><${Icon} n="plus" /></i>`}<button type="button" key=${x.id} aria-label=${`底欄第 ${i + 1} 格：${x.name}，換一個`} onClick=${(e) => swap(e, i)}><${Icon} n=${x.icon} /><span>${x.short}</span></button>`)}</div></${Section}>`;
  return isPhone.value ? [foot, side] : [side, foot];
}

// 懸浮助手：要不要那顆按鈕，按一下打開哪一種
const Way = ({ v }) => html`<span class=${cx('se-nm-p is-way', 'is-' + v)} aria-hidden="true"><em /><u /></span>`;
export function Helper() {
  const on = S('ai.fab', true), pet = S('pet.on', false), at = aiWay(), l = waysHere(), hint = l.find((w) => w.v === at)?.hint;
  return html`<${Section} title="懸浮助手"><${List}><${Field} row label="顯示懸浮按鈕" hint=${pet ? '桌寵出來時由牠代替' : on ? '可以拖到兩側，長按換方式' : '關閉後從標題右側打開'}><${Toggle} on=${on} disabled=${pet} label="顯示懸浮按鈕" onChange=${set('ai.fab', true)} /></${Field}>${!isPhone.value && wide.value && html`<${Field} row label="右側小工具" hint="行程、待辦、番茄鐘放在旁邊"><${Toggle} on=${kitOpen.value} label="右側小工具" onChange=${showKit} /></${Field}>`}</${List}>
    <div class="se-nm is-ways" role="radiogroup" aria-label="點一下時打開">${l.map((w) => html`<button type="button" key=${w.v} role="radio" aria-checked=${at === w.v} class=${cx(at === w.v && 'is-on')} onClick=${() => setWay(w.v)}><${Way} v=${w.v} /><span>${w.label}</span></button>`)}</div><p class="cz-dim">${hint}</p></${Section}>`;
}

export function Alerts() {
  const [busy, setBusy] = useState(false), ok = permission.value === 'granted', why = whyNot(), p = push.value, u = me.value, quiet = S('remind.quiet', { on: true, from: '23:00', to: '07:30' }), q = (o) => settings.set('remind.quiet', { ...quiet, ...o }), mins = (k) => S(k, []).map((offsetMinutes) => ({ offsetMinutes })), keep = (k) => (l) => settings.set(k, l.length ? l.map((x) => x.offsetMinutes) : undefined);
  const ask = async () => { const r = await askPermission(); if (r === 'granted') { show({ title: '芝芝', body: '通知已開啟', tag: 'cz-hi' }); toast('通知已開啟', { tone: 'ok' }); } else toast('沒有開啟，之後可以再改'); }, bg = async (on) => { setBusy(true); try { await (on ? enablePush() : disablePush()); } catch (e) { toast(e.message, { tone: 'bad' }); } finally { setBusy(false); } };
  return html`${why && html`<${Note} tone="warn">${why}</${Note}>`}<${Section} title="通知"><${List}><${Field} row label="系統通知" hint=${ok || why ? '' : '目前只在芝芝的畫面上提醒'}>${ok ? html`<${Toggle} on=${S('remind.system', true)} label="系統通知" onChange=${set('remind.system', true)} />` : html`<${Btn} size="s" kind="primary" disabled=${!!why} onClick=${ask}>開啟通知</${Btn}>`}</${Field}><${Field} row label="提醒音效"><${Toggle} on=${S('remind.sound', true)} label="提醒音效" onChange=${set('remind.sound', true)} /></${Field}>
    <${Field} row label="關閉後仍提醒" hint=${u.signedIn || p.on ? '接下來兩天的提醒時間交給餘溫推播' : '登入後由餘溫推播'}><${Toggle} on=${p.on} disabled=${busy || (!u.signedIn && !p.on)} label="關閉後仍提醒" onChange=${bg} /></${Field}>${p.on && html`<${Field} row label="推播包含標題" hint="關閉時只顯示「芝芝提醒你」"><${Toggle} on=${S('push.detail', false)} label="推播包含標題" onChange=${set('push.detail', false)} /></${Field}>`}
    <${Field} row label="安靜時段" hint="重要提醒除外，其他等時段結束再顯示"><${Toggle} on=${quiet.on} label="安靜時段" onChange=${(on) => q({ on })} /></${Field}>${quiet.on && html`<${Field} row label="時間"><span class="se-span"><${TimeField} size="s" clear=${false} value=${quiet.from} onChange=${(from) => q({ from })} /><span>到</span><${TimeField} size="s" clear=${false} value=${quiet.to} onChange=${(to) => q({ to })} /></span></${Field}>`}</${List}>${p.on && p.state && html`<${Note} tone="bad">${p.state}</${Note}>`}</${Section}>
  <${Section} title="日程與待辦"><${List}><${Field} label="新日程的預設提醒"><${ReminderField} value=${mins('cal.remind')} onChange=${keep('cal.remind')} /></${Field}><${Field} label="有時間的待辦，預設提醒"><${ReminderField} value=${mins('tasks.remind')} onChange=${keep('tasks.remind')} /></${Field}></${List}></${Section}>`;
}

export function Voice() {
  const lang = S('voice.lang', 'zh-TW'), [all] = useAsync(() => voices(), []), say = speaking.value?.id === 'try', mine = (all || []).filter((v) => v.lang.replace('_', '-').slice(0, 2) === lang.slice(0, 2)), name = S('voice.name', {})[lang] || '';
  const tryVoice = () => {
    if (say) return stopSpeak();
    const text = { ja: 'こんにちは、チズです。', en: 'Hi, this is Chizu.', ko: '안녕하세요, 치즈예요.' }[lang.slice(0, 2)] || '你好，我是芝芝。今天過得怎麼樣？';
    speak(text, { id: 'try', lang, voice: name || undefined }).catch(e => toast(e.message, { tone: 'warn' }));
  };
  return html`<${Section} title="語音輸入"><${List}><${Field} row label="說話語言"><${Select} size="s" value=${lang} label="說話語言" options=${LANGS.map(([v, label]) => ({ v, label }))} onChange=${set('voice.lang', 'zh-TW')} /></${Field}></${List}><p class="cz-dim">${!canListen() ? '這個瀏覽器不支援語音辨識，可以用鍵盤的聽寫' : S('ai.localOnly',false) ? '純本機模式只使用裝置語音。' : '瀏覽器可能使用線上語音服務。'}</p></${Section}>
  <${Section} title="語音對話"><${List}>
    <${Field} row label="送出前確認" hint="說完後先核對文字，按送出才會傳送。"><${Toggle} on=${S('voice.review', false)} label="送出前確認" onChange=${set('voice.review', false)}/></${Field}>
    <${Field} row label="朗讀回覆"><${Toggle} on=${S('voice.chatRead', true)} label="朗讀回覆" onChange=${set('voice.chatRead', true)}/></${Field}>
  </${List}></${Section}>
  <${Section} title="朗讀">${canSpeak() ? html`<${List}>${mine.length > 0 && html`<${Field} row label="音色"><${Select} size="s" value=${name} label="音色" options=${[{ v: '', label: '自動' }, ...mine.map((v) => ({ v: v.voiceURI, label: v.name.replace(/\s*\(.*\)$/, '') }))]} onChange=${(v) => settings.set('voice.name', (o = {}) => ({ ...o, [lang]: v || undefined }))} /></${Field}>`}<${Field} label="速度"><${Slider} value=${S('voice.rate', 1)} min=${0.5} max=${2} step=${0.1} label="速度" format=${(v) => `${v} 倍`} onChange=${set('voice.rate', 1)} /></${Field}></${List}><${Btn} icon=${say ? 'square' : 'volume-2'} onClick=${tryVoice}>${say ? '停止' : '試聽'}</${Btn}>` : html`<p class="se-none">這個瀏覽器不支援朗讀</p>`}</${Section}>`;
}

export function Space() {
  const [n, again] = useState(0), [d] = useAsync(async () => { const [e, l] = await Promise.all([db.estimate(), blobs.all()]); return { ...e, files: l.reduce((a, b) => a + (b.size || 0), 0), nf: l.length }; }, [n]), all = store.everything(), by = new Map(); for (const o of all) by.set(o.kind, (by.get(o.kind) || 0) + 1); const top = [...by].sort((a, b) => b[1] - a[1]), had = hasSamples();
  const keep = async () => { const ok = await db.persist(); toast(ok ? '瀏覽器不會自動清除芝芝的資料' : '瀏覽器沒有同意。加到主畫面後再試，或定期備份', { tone: ok ? 'ok' : 'warn' }); again((x) => x + 1); };
  return html`<${Section} title="儲存空間">${d && html`<div class="se-use"><b>${size(d.used)}</b><span>${d.quota ? `還有 ${size(d.quota - d.used)}` : ''}</span></div><${Progress} value=${d.used} max=${d.quota || 1} label="用了多少空間" />`}<${List}><${Row} icon="squares-four" title=${`${all.length} 筆內容`} sub=${top.slice(0, 5).map(([k, c]) => `${kindInfo(k).name} ${c}`).join('・') || '還沒有內容'} /><${Row} icon="image" title=${`${d?.nf || 0} 個檔案`} sub=${d ? `圖片、錄音、附件，共 ${size(d.files)}` : ''} />
    <${Field} row label="防止自動清除" hint=${d?.persisted ? '' : '空間不足時，瀏覽器可能清掉久未開啟的網站'}>${d?.persisted ? html`<span class="se-ok"><${Icon} n="check" />已保護</span>` : html`<${Btn} size="s" onClick=${keep}>開啟保護</${Btn}>`}</${Field}>
    <${Field} row label="範例資料" hint=${had ? `${samplesOf().length} 筆，清除後 30 天內可找回` : '放一組示範的日程、待辦、筆記'}>${had ? html`<${Btn} size="s" onClick=${() => { removeSamples(); toast('已清除範例', { undo: true, icon: 'trash' }); }}>清除</${Btn}>` : html`<${Btn} size="s" onClick=${async () => { const c = await addSamples(); toast(`已放入 ${c} 筆範例`, { undo: true }); }}>放入</${Btn}>`}</${Field}></${List}></${Section}>`;
}
