// 靈感抽卡：四張牌湊一個開頭。喜歡哪張就鎖住，其他的再抽。
import { html, useEffect, useRef, useState } from '../../core/lib.mjs';
import { usePane } from '../../core/router.mjs';
import { settings } from '../../core/settings.mjs';
import { store } from '../../core/store.mjs';
import { Btn, Icon, IconBtn, Page, Seg, cx, copyText, menu, prompt, toast, useHotkey } from '../../core/ui.mjs';
import { newBlock } from '../../fmt/blocks.mjs';
import { usePlace } from '../../ai/context.mjs';
import { aiReady, complete } from '../../ai/agent.mjs';
import { newWork, people, workUrl } from './data.mjs';
import { addWho } from './who-edit.mjs';
import { DECKS, TASTES, callIt, drawAll, drawOne, sayIt } from './spark-words.mjs';

const ownCards = () => settings.get('creator.spark.own', {});
const PLAN = '你是陪創作者想故事的朋友。用繁體中文、台灣的說法。只寫內容，不要開場白，不要用條列符號以外的格式。';
export function Spark() {
  const pane = usePane(), taste = settings.get('creator.spark.taste', ''), [hand, setHand] = useState(() => settings.get('creator.spark.last', null) || drawAll({ taste, own: ownCards() })), [locks, setLocks] = useState({}), [past, setPast] = useState([]), [turn, setTurn] = useState(0), [more, setMore] = useState(''), [busy, setBusy] = useState(false), stop = useRef(null), line = sayIt(hand);
  const put = (next) => { setPast((l) => [hand, ...l].slice(0, 12)); setHand(next); settings.set('creator.spark.last', next); setMore(''); stop.current?.abort(); }, avoid = past.flatMap((h) => Object.values(h)).concat(Object.values(hand));
  const all = (t = taste) => { setTurn((n) => n + 1); put(drawAll({ taste: t, own: ownCards(), avoid }, Object.fromEntries(DECKS.filter((d) => locks[d.id]).map((d) => [d.id, hand[d.id]])))); }, one = (id) => put({ ...hand, [id]: drawOne(id, { taste, avoid, own: ownCards()[id] || [] }) });
  useHotkey('space', (e) => { if (e.target.closest?.('button, input, textarea')) return; e.preventDefault(); all(); }); useEffect(() => () => stop.current?.abort(), []);
  usePlace({ title: '靈感抽卡', ids: [], text: () => line });
  const asNote = () => { const n = store.create('note', { title: `${callIt(hand.who)}的故事`, blocks: [newBlock('quote', { content: line }), ...more.split('\n').filter((x) => x.trim()).map((x) => newBlock('paragraph', { content: x.trim() })), newBlock('paragraph')], tags: ['靈感'] }, { label: '收下靈感' }); toast('收進筆記', { undo: true, action: { label: '打開', run: () => pane.go('#/notes/' + n.id) } }); };
  const asWho = async () => { const p = await addWho({ workId: null, title: callIt(hand.who) }); if (!p) return; people.save(p.id, { line: hand.who, persona: `想${hand.want}。可是${hand.but}${/[。！？」]$/.test(hand.but) ? '' : '。'}` }, { undo: false }); pane.go('#/creator/who/' + p.id); }, asWork = () => { const w = newWork({ title: `${callIt(hand.who)}的故事`, type: 'novel', line }); pane.go(workUrl(w.id)); };
  const take = (e) => menu(e.currentTarget, [{ label: '變成一個角色', icon: 'user-round', run: asWho }, { label: '開一個新作品', icon: 'book-image', run: asWork }, { label: '收進筆記', icon: 'notebook-pen', run: asNote }, { label: '複製這段話', icon: 'copy', run: async () => { await copyText(line); toast('複製好了'); } }], { title: '收下來' });
  const add = async (d) => { const t = await prompt({ title: `加一張「${d.name}」`, text: { who: '像是「會修時鐘的外星人」', want: '接在「想」後面，像是「把信送完」', place: '像是「沒有屋頂的學校」', but: '接在「可是」後面，像是「他忘了密碼」' }[d.id], placeholder: '寫一句' }); const s = String(t || '').trim(); if (!s) return; const own = ownCards(); settings.set('creator.spark.own', { ...own, [d.id]: [...new Set([...(own[d.id] || []), s])] }); put({ ...hand, [d.id]: s }); toast('放進牌堆了'); };
  const think = async () => { const ctl = stop.current = new AbortController(); setBusy(true); setMore(''); try { const text = await complete({ use: 'write', system: PLAN, prompt: `這是抽卡抽到的故事開頭：\n${line}\n\n往下想三個不同方向，每個方向一段、六十字以內，開頭用「一、」「二、」「三、」。要具體：第一場戲發生什麼、他會失去什麼、結局可能的轉折。`, signal: ctl.signal, onText: (t) => setMore(t) }); if (!ctl.signal.aborted) setMore(typeof text === 'string' ? text : text?.text || ''); } catch (e) { if (!ctl.signal.aborted) toast(e.code === 'none' ? '還沒有設定可以用的模型' : e.message, { tone: 'warn' }); } finally { setBusy(false); } };
  return html`<${Page} title="靈感抽卡" back=${() => pane.go('#/creator', { replace: true })} class="cr cr-spark" actions=${html`<${Btn} icon="bookmark" onClick=${take}>收下</${Btn}>`} tabs=${html`<${Seg} size="s" label="味道" value=${taste} onChange=${(v) => { settings.set('creator.spark.taste', v); all(v); }} options=${TASTES.map(([v, label]) => ({ v, label }))} />`}>
    <div class="cr-deck" key=${turn}>${DECKS.map((d, i) => html`<div key=${d.id + hand[d.id]} class=${cx('cr-card t-' + d.color, locks[d.id] && 'is-lock')} style=${{ '--i': i }}><header><b>${d.name}</b><${IconBtn} n=${locks[d.id] ? 'lock' : 'lock-open'} size="s" on=${!!locks[d.id]} label=${locks[d.id] ? `放開${d.name}` : `留住${d.name}`} onClick=${() => setLocks({ ...locks, [d.id]: !locks[d.id] })} /></header><p>${hand[d.id]}</p><footer><${IconBtn} n="refresh-cw" size="s" label=${`只重抽${d.name}`} disabled=${!!locks[d.id]} onClick=${() => one(d.id)} /><${IconBtn} n="plus" size="s" label=${`加一張自己的${d.name}`} onClick=${() => add(d)} /></footer></div>`)}</div>
    <p class="cr-spark-l">${line}</p><div class="cr-spark-b"><${Btn} kind="primary" size="l" icon="dices" onClick=${() => all()}>${Object.values(locks).some(Boolean) ? '抽其他的' : '全部重抽'}</${Btn}>${aiReady('write') && html`<${Btn} size="l" kind="ai" icon="sparkles" busy=${busy} onClick=${think}>往下想</${Btn}>`}</div>
    ${more && html`<section class="cr-think" aria-live="polite">${more.split('\n').filter((x) => x.trim()).map((x, i) => html`<p key=${i}>${x}</p>`)}</section>`}
    ${past.length > 0 && html`<section class="cr-past"><h2>剛才抽過的</h2><ul>${past.map((h, i) => html`<li key=${i}><button type="button" onClick=${() => { setPast(past.filter((x) => x !== h)); put(h); }}><${Icon} n="undo-2" /><span>${sayIt(h)}</span></button></li>`)}</ul></section>`}</${Page}>`;
}
