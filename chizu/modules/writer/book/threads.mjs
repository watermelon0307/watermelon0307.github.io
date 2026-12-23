// 時間線、出場、伏筆：三個都用「一章一格」的同一把尺，看得出哪裡斷了。
import { html, useState } from '../../../core/lib.mjs';
import { store } from '../../../core/store.mjs';
import { usePane } from '../../../core/router.mjs';
import { settings } from '../../../core/settings.mjs';
import { Btn, IconBtn, Empty, Seg, Avatar, prompt, toast, cx } from '../../../core/ui.mjs';
import { flat } from '../tree.mjs';
import { byStory, backSteps, whenKey } from '../when.mjs';
import { textOf } from '../count.mjs';
import { peopleOf, placesOf, partName, unitOf, urlOf, statusOf, chaptersOf, clueState, CLUE } from '../data.mjs';
import { seenIn, openPerson, findPeople, editClue, clueMenu } from '../side.mjs';

const colorOf = (c) => (!c ? undefined : /^[a-z]+$/.test(c) ? `var(--${c})` : c);
/** 每一章（連同底下的場景）的文字，拿來找誰出現過 */
export const chapterTexts = (book, parts) => chaptersOf(book.id).map(({ part, no }) => ({ part, no, name: partName(book, part, parts), text: textOf([part, ...parts.filter((p) => p.parentId === part.id && p.type === 'scene')].flatMap((p) => p.blocks)) }));
const timesOf = (p, text) => [...new Set([p.name, ...(p.aliases || [])])].filter((n) => n && ([...n].length > 1 || n === p.name)).reduce((n, w) => n + text.split(w).length - 1, 0);

// ── 時間線 ──
export function TimeLine({ book, parts }) {
  const pane = usePane(), mode = settings.get('writer.timeline', 'book'), rows = flat(parts).filter((r) => r.part.type === 'chapter' || (r.part.type === 'scene' && r.part.when)).map((r) => ({ id: r.part.id, part: r.part, when: r.part.when, name: partName(book, r.part, parts) })), back = backSteps(rows), order = mode === 'story' ? byStory(rows) : rows.map((item) => ({ item, key: whenKey(item.when) })), people = peopleOf(book), dated = rows.some((r) => r.when);
  const setWhen = async (p) => { const v = await prompt({ title: '故事裡的什麼時候', text: '照你習慣的寫法就好，看得懂先後的會自己排。', value: p.when || '', placeholder: '第三天傍晚、1987 年夏天', ok: '寫上去' }); if (v !== null) store.update(p.id, { when: v.trim() }, { label: '改時間' }); };
  if (!rows.length) return html`<${Empty} small icon="chart-gantt" title="還沒有章節" />`;
  let last = null;
  return html`<div class="wr-tl"><div class="wr-tl-h"><${Seg} size="s" label="怎麼排" value=${mode} onChange=${(v) => settings.set('writer.timeline', v)} options=${[{ v: 'book', label: '書的順序' }, { v: 'story', label: '故事的時間' }]} /></div>
    ${!dated && html`<p class="wr-quiet">點左邊的「什麼時候」，替每一${unitOf(book)}寫上故事裡的時間。</p>`}
    <ol>${order.map(({ item: r, key }) => { const same = r.when && r.when === last, text = textOf(r.part.blocks), who = people.filter((p) => seenIn(p, text)).slice(0, 6), flash = mode === 'book' && back.has(r.id); last = r.when; return html`<li key=${r.id} class=${cx(r.part.type === 'scene' && 'is-scene', flash && 'is-back', mode === 'story' && key == null && 'is-loose')}>
      <button type="button" class=${cx('wr-tl-w', !r.when && 'is-none')} onClick=${() => setWhen(r.part)} aria-label=${`${r.name}的時間`}>${same ? html`<span class="is-same">同一時間</span>` : r.when || '什麼時候'}</button><i class=${'wr-st is-' + statusOf(r.part).id} aria-hidden="true" />
      <button type="button" class="wr-tl-b" onClick=${() => pane.go(urlOf(book.id, r.id))}><b>${r.name}${flash && html`<em>回到之前</em>`}</b>${(r.part.line || r.part.place) && html`<p>${r.part.place && html`<span>${r.part.place}</span>`}${r.part.line}</p>`}${who.length > 0 && html`<small>${who.map((p) => p.name).join('、')}</small>`}</button></li>`; })}</ol></div>`;
}

// ── 一章一格 ──
const level = (n) => (!n ? 0 : n < 3 ? 1 : n < 8 ? 2 : 3);
function Axis({ cols }) { return cols.length < 2 ? null : html`<div class="wr-ax" aria-hidden="true"><span>${cols[0].no || 1}</span><span>${cols[cols.length - 1].no || cols.length}</span></div>`; }

// ── 出場 ──
function Row({ p, cols, unit, onOpen, onGo }) {
  const n = cols.map((c) => timesOf(p, c.text)), first = n.findIndex(Boolean), last = n.reduce((a, x, i) => (x ? i : a), -1), sum = n.reduce((a, b) => a + b, 0), gone = cols.length - 1 - last;
  const say = !sum ? '還沒有出現' : [`${n.filter(Boolean).length} ${unit}，${sum} 次`, gone >= 3 && `已經 ${gone} ${unit}沒出現`, first >= 3 && `第 ${cols[first].no || first + 1} ${unit}才出場`].filter(Boolean).join('・');
  const Name = onOpen ? 'button' : 'div'; return html`<li><${Name} type=${onOpen && 'button'} class="wr-cs-n" onClick=${onOpen}>${p.kind !== 'place' && html`<${Avatar} name=${p.name} src=${p.photo} color=${colorOf(p.color)} size=${32} />`}<span><b>${p.name}</b><small class=${gone >= 3 && sum ? 'is-gone' : ''}>${say}</small></span></${Name}>
    <div class="wr-cells">${n.map((x, i) => html`<button key=${i} type="button" class=${'is-' + level(x)} title=${`${cols[i].name}：${x ? x + ' 次' : '沒有出現'}`} aria-label=${`${cols[i].name}，${x ? x + ' 次' : '沒有出現'}`} onClick=${() => onGo(cols[i].part)} />`)}</div></li>`;
}
export function Cast({ book, parts }) {
  const pane = usePane(), [kind, setKind] = useState('people'), cols = chapterTexts(book, parts), people = peopleOf(book), places = placesOf(book).map((p) => ({ ...p, kind: 'place' })), list = kind === 'people' ? people : places, unit = unitOf(book), all = cols.map((c) => c.text).join('\n'), sorted = [...list].sort((a, b) => timesOf(b, all) - timesOf(a, all));
  const find = async () => { const n = await findPeople(book, parts); if (n === 0) toast('內文裡還看不出有哪些名字'); };
  return html`<div class="wr-cs">${places.length > 0 && html`<div class="wr-tl-h"><${Seg} size="s" label="看誰" value=${kind} onChange=${setKind} options=${[{ v: 'people', label: '人物' }, { v: 'places', label: '地點' }]} /></div>`}
    ${list.length ? html`<ul style=${{ '--n': cols.length }}>${sorted.map((p) => html`<${Row} key=${p.id} p=${p} cols=${cols} unit=${unit} onOpen=${p.kind === 'place' ? undefined : () => (p.from === 'creator' ? pane.go(`#/creator/who/${p.id}`) : openPerson(book, p))} onGo=${(part) => pane.go(urlOf(book.id, part.id))} />`)}</ul><${Axis} cols=${cols} />` : html`<${Empty} small icon="users-round" title="還沒有人物" text="加了人物，就看得到誰在哪幾章出現過。" action=${html`<${Btn} kind="primary" icon="users-round" onClick=${find}>從內文找出名字</${Btn}>`} />`}
    ${list.length > 0 && kind === 'people' && html`<div class="wr-sd-a"><${Btn} kind="plain" icon="users-round" onClick=${find}>從內文找出名字</${Btn}><${Btn} kind="plain" icon="plus" onClick=${() => openPerson(book)}>加人物</${Btn}></div>`}</div>`;
}

// ── 伏筆 ──
export function Clues({ book, parts }) {
  const pane = usePane(), cols = chaptersOf(book.id), at = (id) => cols.findIndex((c) => c.part.id === id), list = [...(book.clues || [])].sort((a, b) => (clueState(a) === 'open' ? 0 : 1) - (clueState(b) === 'open' ? 0 : 1) || at(a.plant) - at(b.plant)), unit = unitOf(book), name = (i) => (cols[i]?.no ? `第 ${cols[i].no} ${unit}` : cols[i] ? partName(book, cols[i].part, parts) : '');
  const add = html`<${Btn} kind=${list.length ? 'plain' : 'primary'} icon="plus" onClick=${() => editClue(book, null, null)}>記一個伏筆</${Btn}>`; if (!list.length) return html`<${Empty} small icon="sprout" title="還沒有伏筆" text="埋下去的時候記一筆，寫到後面就不會忘記收。" action=${add} />`;
  return html`<div class="wr-cl"><ul style=${{ '--n': cols.length }}>${list.map((c) => { const st = clueState(c), a = at(c.plant), z = st === 'paid' ? at(c.pay) : cols.length - 1, from = Math.min(a, z), to = Math.max(a, z), wait = cols.length - 1 - a; return html`<li key=${c.id} class=${'is-' + st}><div class="wr-cl-t"><button type="button" onClick=${(e) => clueMenu(e.currentTarget, book, c)}><b>${c.text}</b><small>${a < 0 ? '還沒說埋在哪裡' : `${name(a)}埋下`}${st === 'paid' ? (z < 0 ? '，收了' : `，${name(z)}收`) : st === 'open' && a >= 0 && wait > 0 ? `，過了 ${wait} ${unit}還沒收` : st === 'dropped' ? '，不用了' : ''}</small></button><${IconBtn} n="ellipsis" label=${`「${c.text}」的選單`} onClick=${(e) => clueMenu(e.currentTarget, book, c)} /></div>
      ${a >= 0 && cols.length > 1 && html`<div class="wr-track" role="img" aria-label=${CLUE[st].name}><i class="wr-tk-l" style=${{ left: `${(from + 0.5) / cols.length * 100}%`, width: `${Math.max(0, to - from) / cols.length * 100}%` }} /><button type="button" class="wr-tk-a" style=${{ left: `${(a + 0.5) / cols.length * 100}%` }} title=${`${name(a)}埋下`} aria-label=${`到${name(a)}`} onClick=${() => pane.go(urlOf(book.id, c.plant))} />${st === 'paid' && z >= 0 && html`<button type="button" class="wr-tk-z" style=${{ left: `${(z + 0.5) / cols.length * 100}%` }} title=${`${name(z)}收`} aria-label=${`到${name(z)}`} onClick=${() => pane.go(urlOf(book.id, c.pay))} />`}</div>`}</li>`; })}</ul><${Axis} cols=${cols} /><div class="wr-sd-a">${add}</div></div>`;
}
