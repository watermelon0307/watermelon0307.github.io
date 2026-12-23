// 名片夾：左邊找人，右邊看一個人。
//   #/contacts 清單　/me 自己的名片　/<編號> 一個人
import { html, useMemo, useRef, useState } from '../../core/lib.mjs';
import { titleOf } from '../../core/registry.mjs';
import { openSplit, usePane } from '../../core/router.mjs';
import { has } from '../../core/find.mjs';
import { Avatar, Btn, Check, Chip, Duo, Empty, Icon, IconBtn, Page, Search, cx, menu, usePress } from '../../core/ui.mjs';
import { Chizu } from '../../mascot/index.mjs';
import { useDupes } from '../objects/merge-page.mjs';
import { digits, groupsOf, lineOf, listOf, mine, people, sections, telUrl, val } from './data.mjs';
import { openPerson } from './form.mjs';
import { Lately, Near } from './near.mjs';
import { PersonPage, personMenu } from './person.mjs';
import { MyCard } from './card.mjs';
import { openExport, openGroup, openImport, removeMany } from './io.mjs';
import { openScan } from './scan.mjs';

export default function Contacts({ path }) {
  const id = path[0] || '', anyone = people().length > 0;
  if (id === 'me') return html`<${MyCard} />`;
  if (!id && !anyone) return html`<${First} />`;
  return html`<${Duo} id="contacts" width=${348} min=${300} open=${!!id} list=${html`<${PeopleList} on=${id} />`} detail=${id ? html`<${PersonPage} key=${id} id=${id} />` : html`<${Lately} />`} />`;
}

const adds = (pane) => [{ label: '拍名片', icon: 'camera', run: openScan }, { label: '匯入通訊錄', icon: 'upload', run: () => openImport() }, { label: '我的名片', icon: 'qr-code', run: () => pane.go('#/contacts/me') }];
function First() {
  const pane = usePane();
  return html`<${Page} title="名片夾" more=${adds(pane)}><${Empty} art=${html`<${Chizu} state="wave" size=${132} label="" />`} title="把常聯絡的人放進來" text="電話、生日、聊過什麼都記在這裡，日程和筆記提到他時也會連過來。" action=${html`<div class="ct-first"><${Btn} kind="primary" icon="upload" onClick=${() => openImport()}>匯入通訊錄</${Btn}><${Btn} icon="camera" onClick=${openScan}>拍名片</${Btn}><${Btn} icon="user-plus" onClick=${() => openPerson()}>自己填</${Btn}></div>`} /></${Page}>`;
}

const textsOf = (p) => [titleOf(p), p.nick, p.company, p.role, p.met, p.likes, p.next, p.note, ...(p.tags || []), ...listOf(p.emails).map(val), ...listOf(p.socials).map(val), ...listOf(p.addresses).map(val)];
const matches = (p, q) => { const n = digits(q); return (n.length > 2 && listOf(p.phones).some((x) => digits(val(x)).includes(n))) || has(textsOf(p), q); };

function PeopleList({ on }) {
  const pane = usePane(), all = people(), me = mine(), dupes = useDupes('person'), box = useRef(), [q, setQ] = useState(''), [want, setGroup] = useState(''), [picked, setPicked] = useState(null), key = q.trim();
  const groups = groupsOf(all), group = groups.some(([g]) => g === want) ? want : '', list = useMemo(() => all.filter((p) => (!group || p.tags?.includes(group)) && (!key || matches(p, key))), [all, group, key]), parts = useMemo(() => (key ? [{ key: '', items: list }] : sections(list)), [list, key]);
  const toggle = (id) => setPicked((s) => { const n = new Set(s); if (!n.delete(id)) n.add(id); return n; }), chosen = picked ? list.filter((p) => picked.has(p.id)) : [], done = (fn) => async () => { if (await fn(chosen)) setPicked(null); };
  const more = () => [...adds(pane), { label: '匯出', icon: 'download', run: () => openExport(group) }, '-', { label: '一次選好幾位', icon: 'list-checks', run: () => setPicked(new Set()) }, dupes.length > 0 && { label: `整理重複的（${dupes.length}）`, icon: 'arrows-merge', run: () => pane.go('#/objects/merge') }, { label: '生日與提醒設定', icon: 'gear-six', run: () => pane.go('#/settings/contacts') }];
  const foot = picked && html`<div class="ct-pick"><b>${chosen.length ? `選了 ${chosen.length} 位` : '點名字來選'}</b><${Btn} size="s" icon="tag" disabled=${!chosen.length} onClick=${done(openGroup)}>群組</${Btn}><${Btn} size="s" icon="download" disabled=${!chosen.length} onClick=${done((l) => openExport('', l))}>匯出</${Btn}><${IconBtn} n="trash" label="移到垃圾桶" disabled=${!chosen.length} onClick=${done(removeMany)} /></div>`;
  const jump = (k) => box.current?.querySelector(`[data-sec="${k}"]`)?.scrollIntoView({ block: 'start' }), rail = !key && !picked && parts.length > 7;
  return html`<div class=${cx('ct-l', rail && 'has-rail')} ref=${box}><${Page} title=${picked ? '選取' : '名片夾'} foot=${foot} actions=${picked ? html`<${Btn} kind="plain" onClick=${() => setPicked(null)}>完成</${Btn}>` : html`<${Btn} kind="primary" icon="plus" onClick=${() => openPerson()}>新增</${Btn}>`} more=${picked ? undefined : more}>
      <${Search} value=${q} onInput=${setQ} placeholder="名字、公司、電話" />
      ${groups.length > 0 && html`<div class="ct-groups" role="group" aria-label="群組"><${Chip} on=${!group} onClick=${() => setGroup('')}>全部 ${all.length}</${Chip}>${groups.map(([g, n]) => html`<${Chip} key=${g} on=${group === g} onClick=${() => setGroup(group === g ? '' : g)}>${g} ${n}</${Chip}>`)}</div>`}
      ${!key && !group && !picked && html`${pane.size === 'narrow' && html`<${Near} />`}<a class="ct-mine" href="#/contacts/me" onClick=${(e) => { e.preventDefault(); pane.go('#/contacts/me'); }}><${Avatar} name=${me ? titleOf(me) : ''} src=${me?.avatar} size=${36} /><span><b>${me ? titleOf(me) : '做一張自己的名片'}</b><small>${me ? '我的名片' : '讓人掃一下就能加你'}</small></span><${Icon} n="qr-code" /></a>`}
      ${parts.map((s) => html`<section key=${s.key || 'q'} class="ct-sec" data-sec=${s.key} style=${{ '--n': s.items.length }}>${s.key && html`<h2>${s.key}</h2>`}${s.items.map((p) => html`<${PersonRow} key=${p.id} p=${p} on=${p.id === on} picked=${picked} toggle=${toggle} />`)}</section>`)}
      ${!list.length && html`<${Empty} small icon="magnifying-glass" title=${key ? `沒有找到「${key}」` : '這一組還沒有人'} action=${key && html`<${Btn} icon="user-plus" onClick=${() => openPerson(null, /^[\d\s+()-]{6,}$/.test(key) ? { phones: [{ label: '手機', value: key }] } : { title: key })}>新增「${key.slice(0, 14)}」</${Btn}>`} />`}
    </${Page}>${rail && html`<nav class="ct-rail" aria-label="跳到">${parts.map((s) => html`<button type="button" key=${s.key} onClick=${() => jump(s.key)}>${s.key.replace(/ 畫$/, '')}</button>`)}</nav>`}</div>`;
}

function PersonRow({ p, on, picked, toggle }) {
  const pane = usePane(), href = '#/contacts/' + p.id, tel = val(listOf(p.phones)[0]), sub = lineOf(p), name = titleOf(p);
  const press = usePress((at) => !picked && menu(at, personMenu(p), { title: name }), (e) => { if (e.metaKey || e.ctrlKey) return; e.preventDefault(); if (picked) toggle(p.id); else if (e.altKey) openSplit(href); else pane.go(href); });
  return html`<div class=${cx('cz-row is-tap', on && 'is-on')}><a class="cz-row-main" href=${href} ...${press}>${picked ? html`<${Check} on=${picked.has(p.id)} onChange=${() => toggle(p.id)} label=${`選取${name}`} />` : html`<${Avatar} name=${name} src=${p.avatar} size=${38} />`}<span class="cz-row-tx"><b>${name}${p.pinned && html`<${Icon} n="star" class="ct-star" />`}</b>${sub && html`<small>${sub}</small>`}</span></a>${!picked && tel && html`<div class="cz-row-end ct-call"><a class="cz-ib is-plain sz-m" href=${telUrl(tel)} aria-label=${`打電話給${name}`}><${Icon} n="phone" /></a></div>`}</div>`;
}
