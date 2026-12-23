// 證件夾：一疊證件，碰一張就抽出來放大，可以翻面；下面的欄位一碰就複製。跟密碼箱同一把鎖、同一份資料。
//   #/idcards 一疊　#/idcards/<編號> 抽出來的那一張　#/idcards/new 新增　#/idcards/<編號>/edit 修改
import { html, useState, useEffect, useLayoutEffect, useRef } from '../../core/lib.mjs';
import { usePane } from '../../core/router.mjs';
import { today } from '../../core/time.mjs';
import { Page, Btn, IconBtn, Icon, toast, cx } from '../../core/ui.mjs';
import * as safe from '../vault/safe.mjs';
import { IDS, idKind, titleOf, untilOf } from '../vault/kinds.mjs';
import { Gate, paper } from '../vault/gate.mjs';
import { Editor } from '../vault/edit.mjs';
import { Fields, removeItem } from '../vault/detail.mjs';
import { tried } from '../vault/parts.mjs';
import { IdCard } from './face.mjs';

const ORDER = Object.keys(IDS), rank = (it) => (it.fav ? -100 : 0) + ORDER.indexOf(it.f.kind);
const sorted = (list) => list.filter((it) => it.type === 'id').sort((a, b) => rank(a) - rank(b) || (a.createdAt < b.createdAt ? -1 : 1));
const STRIP = 62;                                                                   // 疊著時每張露出來的高度，剛好看得到是哪一張
const SHADE = 24;                                                                   // 下面多留一點給影子；其他卡片往下收時到這裡就看不見，像收進口袋

const Slot = ({ onClick }) => html`<div class="idc-none"><button type="button" onClick=${onClick}><${Icon} n="plus" /><b>放第一張證件</b><span>身分證、護照、會員卡都可以，照片也會加密</span></button></div>`;
const copyMade = (it) => import('./stamp.mjs').then((m) => m.openStamp(it), () => toast('現在離線，連上網路再試一次'));
function useActions(it, home) {
  const pane = usePane(); if (!it) return {};
  return { actions: html`<${IconBtn} n="pencil" label="編輯" onClick=${() => pane.go(`#/idcards/${it.id}/edit`)} />`,
    more: () => [{ label: it.fav ? '不放最前面' : '放最前面', icon: 'star', checked: it.fav, run: () => tried(() => safe.star(it.id, !it.fav)) }, (it.photos.front || it.photos.back) && { label: '做一份加註的影本', icon: 'stamp', run: () => copyMade(it) }, '-', { label: '刪除', icon: 'trash-2', danger: true, run: () => removeItem(it, home) }].filter(Boolean) };
}

// ---------- 手機：同一疊卡片，抽出來的滑到最上面，其他的往下收 ----------
function Stack({ list, openId, onOpen, width }) {
  const [back, flip] = useState(false), at = list.findIndex((it) => it.id === openId); useEffect(() => flip(false), [openId]);
  const tall = (it) => width / idKind(it).ratio, top = at >= 0 ? tall(list[at]) : 0, height = SHADE + (at >= 0 ? top : (list.length - 1) * STRIP + tall(list.at(-1)));
  return html`<div class=${cx('idc-stack', at >= 0 && 'is-open')} style=${{ height: height + 'px' }}>${list.map((it, i) => {
    const on = i === at, y = at < 0 ? i * STRIP : on ? 0 : i < at ? -40 : top + 40 + (i - at) * 14;
    return html`<div key=${it.id} class=${cx('idc-c', on && 'is-on', at >= 0 && !on && 'is-away')} style=${{ transform: `translateY(${y}px)`, zIndex: on ? 99 : i }} inert=${at >= 0 && !on}><${IdCard} it=${it} flat=${!on} back=${on && back} label=${on ? undefined : `${titleOf(it)}${it.f.name ? '，' + it.f.name : ''}`} onFlip=${() => (on ? flip(!back) : onOpen(it.id))} /></div>`;
  })}</div>`;
}
function useWidth() { const ref = useRef(), [w, set] = useState(0); useLayoutEffect(() => { const el = ref.current; if (!el) return; const read = () => set(el.clientWidth); read(); const ro = new ResizeObserver(read); ro.observe(el); return () => ro.disconnect(); }, []); return [ref, w]; }
const lockBtn = html`<${IconBtn} n="lock" label="上鎖" onClick=${() => safe.lock('', { tell: true })} />`;
function Pocket({ list, id }) {
  const pane = usePane(), it = list.find((x) => x.id === id), home = () => pane.go('#/idcards'), [ref, w] = useWidth(), acts = useActions(it, home);
  const head = it ? { title: titleOf(it), back: home, ...acts } : { title: '證件夾', actions: html`${lockBtn}<${IconBtn} n="plus" label="新增證件" kind="primary" onClick=${() => pane.go('#/idcards/new')} />` };
  return html`<${Page} ...${head} class=${cx('idc-p', !list.length && 'is-none')}><div ref=${ref}>${!list.length ? html`<${Slot} onClick=${() => pane.go('#/idcards/new')} />` : w > 0 && html`<${Stack} list=${list} openId=${it?.id} width=${w} onOpen=${(x) => pane.go('#/idcards/' + x)} />`}${it && html`<div class="idc-info" key=${it.id}><${Fields} it=${it} /></div>`}</div></${Page}>`;
}

// ---------- 平板與電腦：左邊一疊，右邊是抽出來的那一張 ----------
function Desk({ list, id, editor }) {
  const pane = usePane(), it = editor ? list.find((x) => x.id === id) : list.find((x) => x.id === id) || list[0], home = () => pane.go('#/idcards'), [ref, w] = useWidth(), [back, flip] = useState(false), acts = useActions(it, home); useEffect(() => flip(false), [it?.id]);
  return html`<div class="idc-desk"><${Page} title="證件夾" actions=${html`${lockBtn}<${IconBtn} n="plus" label="新增證件" kind=${editor ? 'plain' : 'primary'} onClick=${() => pane.go('#/idcards/new')} />`}><div ref=${ref} class="idc-pile" style=${{ paddingBottom: w ? w / 1.42 - STRIP + 'px' : 0 }}>${w > 0 && list.map((x) => html`<div key=${x.id} class=${cx('idc-t', x === it && 'is-on')} style=${{ height: STRIP + 'px' }}><${IdCard} it=${x} flat label=${`${titleOf(x)}${x.f.name ? '，' + x.f.name : ''}`} onFlip=${() => pane.go('#/idcards/' + x.id)} /></div>`)}${!list.length && html`<${Slot} onClick=${() => pane.go('#/idcards/new')} />`}</div></${Page}>
    ${editor || (it ? html`<${Page} class="idc-big" title=${titleOf(it)} ...${acts}><div key=${it.id}><div class="idc-hold"><${IdCard} it=${it} back=${back} onFlip=${() => flip(!back)} /><p>${back ? '背面' : '正面'}，碰一下翻面</p></div><div class="idc-info"><${Fields} it=${it} /></div></div></${Page}>` : html`<div />`)}</div>`;
}

export default function IdCards({ path }) {
  const pane = usePane(); useEffect(() => { safe.boot().catch((e) => toast(e.message, { tone: 'bad' })); return safe.hold(); }, []);
  if (safe.state.value !== 'open' || paper.value) return html`<div class="vt"><${Gate} title="證件夾" /></div>`;
  const [a = '', b = ''] = path, list = sorted(safe.live.value), editor = (a === 'new' || b === 'edit') && html`<${Editor} key=${a} id=${a === 'new' ? undefined : a} base="idcards" />`;
  return html`<div class="vt vt-cover">${pane.size === 'narrow' || (!list.length && !editor) ? editor || html`<${Pocket} list=${list} id=${a} />` : html`<${Desk} list=${list} id=${a} editor=${editor} />`}</div>`;
}
