// 知識卡片的首頁：先看到今天要複習的，再看到牌組。其他頁面用到才載入。
import { html, useState, useEffect } from '../../core/lib.mjs';
import { store } from '../../core/store.mjs';
import { usePane } from '../../core/router.mjs';
import { today, weekday, WEEK, nowISO, addDays } from '../../core/time.mjs';
import { Page, Btn, IconBtn, Icon, Section, Empty, Skeleton, Note, menu, prompt, toast, useNow, cx } from '../../core/ui.mjs';
import { BarChart } from '../../charts/bar.mjs';
import { Chizu } from '../../mascot/index.mjs';
import { tree, cards, todayQueue, ahead, countByDeck, totalByDeck, newDeck, colorOf } from './data.mjs';
import { countOf, reviewDays, keepRate, secondsPer } from './plan.mjs';
import { openReview } from './session.mjs';
import { openEditor } from './edit.mjs';
import { Face } from './face.mjs';

// 用到才載入的頁面；載入失敗（離線又沒存過）要說得出來
const later = (load) => { let C = null; return function Later(p) { const [, set] = useState(0), [bad, setBad] = useState(false), get = () => { setBad(false); load().then((f) => { C = f; set((n) => n + 1); }, () => setBad(true)); }; useEffect(() => { if (!C) get(); }, []); return C ? html`<${C} ...${p} />` : bad ? html`<${Page} title="知識卡" back><${Note} tone="warn" action=${html`<${Btn} size="s" onClick=${get}>再試一次</${Btn}>`}>這一頁沒有載入，確認網路後再試一次。</${Note}></${Page}>` : html`<${Page} title="" back><${Skeleton} lines=${5} /></${Page}>`; }; };
const Deck = later(() => import('./deck.mjs').then((m) => m.DeckPage)), Make = later(() => import('./make.mjs').then((m) => m.default)), Import = later(() => import('./import.mjs').then((m) => m.default)), Stats = later(() => import('./stats.mjs').then((m) => m.default)), Dupes = later(() => import('./dupes.mjs').then((m) => m.default)), Test = later(() => import('./test.mjs').then((m) => m.default)), Run = later(() => import('./run.mjs').then((m) => m.default)), New = later(() => import('./edit.mjs').then((m) => m.NewPage));

export default function View({ path = [], query = {}, route }) {
  const pane = usePane(), q = route?.query || query, p = route?.path || path;
  switch (p[0]) {
    case undefined: case '': return html`<${Home} pane=${pane} />`;
    case 'review': return pane.id === 'main' ? null : html`<${Run} query=${q} inPane />`;   // 主畫面的複習蓋住整個 App（overlay.mjs），這裡不用再畫一次
    case 'new': return html`<${New} query=${q} />`; case 'make': return html`<${Make} query=${q} />`; case 'import': return html`<${Import} query=${q} />`; case 'stats': return html`<${Stats} query=${q} />`; case 'dupes': return html`<${Dupes} query=${q} />`; case 'test': return html`<${Test} query=${q} />`;
    default: return html`<${Deck} key=${p[0]} id=${p[0]} cardId=${p[1]} query=${q} />`;
  }
}

export const askDeck = async (parentId = null) => { const title = await prompt({ title: parentId ? '在裡面加一副' : '新的牌組', placeholder: '例如：日文 N3', ok: '建立', validate: (v) => (v.trim() ? null : '取個名字') }); return title ? newDeck({ title, parentId }) : null; };
export const addMenu = (e, { deckId, pane } = {}) => menu(e.currentTarget, [{ label: '新卡片', icon: 'square-plus', keys: 'n', run: () => openEditor(null, { deckId }) }, { label: '從筆記或文字出卡', icon: 'wand-sparkles', run: () => pane.go('#/cards/make' + (deckId ? '?deck=' + deckId : '')) }, { label: '匯入', icon: 'file-down', run: () => pane.go('#/cards/import' + (deckId ? '?deck=' + deckId : '')) }, '-', { label: deckId ? '在裡面加一副牌組' : '新的牌組', icon: 'folder-plus', run: async () => { const d = await askDeck(deckId || null); if (d) pane.go('#/cards/' + d.id); } }]);
export const minutes = (n) => { const m = Math.max(1, Math.round((n * secondsPer(reviewDays(cards(), nowISO()))) / 60)); return `大約 ${m} 分鐘`; };

function Home({ pane }) {
  useNow(60000); const t = tree(), q = todayQueue(), n = countOf(q), by = countByDeck(q, t), all = totalByDeck(t), top = t.kids(null), total = cards().length;
  const more = () => [{ label: '從筆記或文字出卡', icon: 'wand-sparkles', run: () => pane.go('#/cards/make') }, { label: '匯入', icon: 'file-down', run: () => pane.go('#/cards/import') }, total > 0 && { label: '匯出', icon: 'file-up', run: () => import('./export.mjs').then((m) => m.openExport({ ids: cards().map((c) => c.id), name: '全部卡片' })) }, '-', total > 0 && { label: '考考我', icon: 'graduation-cap', run: () => pane.go('#/cards/test') }, { label: '記得住嗎', icon: 'chart-column', run: () => pane.go('#/cards/stats') }, total > 1 && { label: '找重複的卡片', icon: 'copy-check', run: () => pane.go('#/cards/dupes') }, '-', { label: '設定', icon: 'settings', run: () => pane.go('#/settings/cards') }].filter(Boolean);
  if (!total && !top.length) return html`<${Page} title="知識卡" more=${more} class="kc"><${Empty} art=${html`<${Chizu} state="read" size=${132} label="" />`} title="還沒有卡片" text="做一張，或把以前的牌組搬過來。" action=${html`<div class="kc-first"><${Btn} kind="primary" size="l" icon="plus" onClick=${() => openEditor()}>做第一張</${Btn}><${Btn} size="l" onClick=${() => pane.go('#/cards/import')}>匯入牌組</${Btn}></div>`} /></${Page}>`;
  return html`<${Page} title="知識卡" class="kc kc-home" actions=${html`<${IconBtn} n="plus" label="新增" onClick=${(e) => addMenu(e, { pane })} />`} more=${more}>
    <div class="kc-cols"><div class="kc-main"><${Now} q=${q} n=${n} total=${total} />
      <${Section} title="牌組"><div class="kc-decks">${top.map((d) => html`<${DeckTile} key=${d.id} d=${d} n=${by.get(d.id) || 0} total=${all.get(d.id) || 0} kids=${t.kids(d.id).length} />`)}<button type="button" class="kc-add" onClick=${async () => { const d = await askDeck(); if (d) pane.go('#/cards/' + d.id); }}><${Icon} n="plus" />新的牌組</button></div></${Section}></div>
      ${total > 0 && html`<aside class="kc-side"><${Week} /><${Keep} /></aside>`}</div>
  </${Page}>`;
}

// 今天：一疊卡，最上面那張就是等一下會看到的第一張
function Now({ q, n, total }) {
  if (!n) { const next = ahead({ days: 2 })[1], m = next.due + next.fresh; return html`<section class="kc-now is-rest"><${Chizu} state="rest" size=${108} label="" /><div><h2>${!total ? '加幾張卡片就能開始' : q.done ? '今天的看完了' : '今天沒有要複習的'}</h2><p>${total ? `${q.done ? `看了 ${q.done} 張。` : ''}${m ? `明天有 ${m} 張。` : '明天也沒有。'}` : ''}</p><div class="kc-now-more">${q.rest.fresh > 0 && html`<${Btn} onClick=${() => openReview({ more: Math.min(10, q.rest.fresh) })}>再學 ${Math.min(10, q.rest.fresh)} 張新的</${Btn}>`}${m > 0 && html`<${Btn} kind="plain" onClick=${() => openReview({ ahead: 1 })}>先看明天的</${Btn}>`}</div></div></section>`; }
  const first = q.list[0] || q.waiting[0], old = q.counts.old + q.counts.steps, parts = [q.counts.fresh && `新的 ${q.counts.fresh}`, old && `看過的 ${old}`].filter(Boolean).join('、');
  return html`<section class="kc-now"><button type="button" class=${cx('kc-stack', n > 1 && 'has-1', n > 2 && 'has-2')} aria-label="開始複習" onClick=${() => openReview()}><span><${Face} card=${first.type === 'listen' ? { ...first, type: 'basic', front: '聽音' } : first} side="q" /></span></button>
    <div><h2>${q.done ? '還有' : '今天'} <b>${n}</b> 張</h2><p>${parts}，${minutes(n)}</p><${Btn} kind="primary" size="l" block onClick=${() => openReview()}>${q.done ? '繼續複習' : '開始複習'}</${Btn}></div></section>`;
}
export function DeckTile({ d, n, total, kids }) {
  const note = d.paused ? '暫停中' : d.exam && d.exam >= today() ? `${d.exam === today() ? '今天考試' : `${Math.round((Date.parse(d.exam) - Date.parse(today())) / 86400000)} 天後考試`}` : `${total} 張${kids ? `・${kids} 副` : ''}`;
  return html`<a class=${cx('kc-deck t-taro', total > 1 && 'has-1', total > 9 && 'has-2', d.paused && 'is-off')} style=${{ '--tc': colorOf(d) }} href=${'#/cards/' + d.id}><b>${d.title || '未命名'}</b><span><small>${note}</small>${n > 0 && html`<em>${n}</em>`}</span></a>`;
}
// 接下來一週：今天那條是還剩的
export function Week({ deckId, days = 7, height = 168, title = '接下來一週' }) {
  const list = ahead({ days, deckId }), sum = list.reduce((a, d) => a + d.due + d.fresh, 0), most = list.reduce((a, d) => (d.due + d.fresh > a.due + a.fresh ? d : a), list[0]), name = (d, i) => (i === 0 ? '今天' : i === 1 ? '明天' : '週' + WEEK[weekday(d.date) % 7]);
  return html`<${Section} title=${title}>${sum ? html`<${BarChart} data=${list.map((d, i) => ({ name: name(d, i), 看過的: d.due, 新的: d.fresh }))} x="name" stacked height=${height} unit="張" label="接下來每天要複習幾張" />` : html`<p class="kc-quiet">這幾天都沒有要複習的。</p>`}${sum > 0 && html`<p class="kc-quiet">最多的是${name(most, list.indexOf(most))}，${most.due + most.fresh} 張。</p>`}</${Section}>`;
}
function Keep() {
  const days = reviewDays(cards(), nowISO()), r = keepRate(days, addDays(today(), -29), today()); return html`<${Section} title="記得住嗎" action=${html`<a class="cz-btn is-plain sz-s" href="#/cards/stats"><span>看更多</span></a>`}>${r.asked >= 5 ? html`<p class="kc-keep"><b>${Math.round(r.rate * 100)}<small>%</small></b><span>最近一個月，隔天以後再看到的 ${r.asked} 次裡記得 ${r.kept} 次</span></p>` : html`<p class="kc-quiet">再複習幾天，這裡就會告訴你記得幾成。</p>`}</${Section}>`;
}
export { store, toast };
