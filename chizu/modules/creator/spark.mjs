// 靈感抽卡：故事、角色、主題、構圖，各是四張牌。喜歡哪張就鎖住，其他的再抽。
import { html, useEffect, useRef, useState } from '../../core/lib.mjs';
import { usePane } from '../../core/router.mjs';
import { settings } from '../../core/settings.mjs';
import { store } from '../../core/store.mjs';
import { Btn, Chip, Icon, IconBtn, Page, Seg, cx, copyText, menu, prompt, toast, useHotkey } from '../../core/ui.mjs';
import { newBlock } from '../../fmt/blocks.mjs';
import { usePlace } from '../../ai/context.mjs';
import { aiReady, complete } from '../../ai/agent.mjs';
import { newWork, people, workUrl } from './data.mjs';
import { addWho } from './who-edit.mjs';
import { FrameArt } from './muse-art.mjs';
import { TYPES, frameOf, keyOf, museOf, pickAll, pickCard } from './muse-words.mjs';
import { callIt } from './spark-words.mjs';

const ownCards = () => settings.get('creator.spark.own', {}), HINT = { who: '像是「會修時鐘的外星人」', want: '接在「想」後面，像是「把信送完」', place: '像是「沒有屋頂的學校」', but: '接在「可是」後面，像是「他忘了密碼」' };
const PLAN = '你是陪創作者想點子的朋友。用繁體中文、台灣的說法。只寫內容，不要開場白，不要用條列符號以外的格式。';
const nameFor = (at, h) => (at.id === 'story' ? `${callIt(h.who)}的故事` : at.id === 'who' ? callIt(h.who) : at.id === 'theme' ? h.motif : `${h.frame}構圖`);
export const Spark = ({ path = [] }) => { const at = museOf(path[0]); return html`<${Table} key=${at.id} at=${at} />`; };

function Table({ at }) {
  const pane = usePane(), taste = settings.get(keyOf(at.id, 'taste'), ''), [hand, setHand] = useState(() => { const was = settings.get(keyOf(at.id, 'last'), null); return was && at.decks.every((d) => was[d.id]) ? was : pickAll(at.id, { taste, own: ownCards() }); }), [locks, setLocks] = useState({}), [past, setPast] = useState([]), [turn, setTurn] = useState(0), [more, setMore] = useState(''), [busy, setBusy] = useState(false), stop = useRef(null), line = at.say(hand);
  const put = (next) => { setPast((l) => [hand, ...l].slice(0, 12)); setHand(next); settings.set(keyOf(at.id, 'last'), next); setMore(''); stop.current?.abort(); }, avoid = past.flatMap((h) => Object.values(h)).concat(Object.values(hand));
  const all = (t = taste) => { setTurn((n) => n + 1); put(pickAll(at.id, { taste: t, own: ownCards(), avoid }, Object.fromEntries(at.decks.filter((d) => locks[d.id]).map((d) => [d.id, hand[d.id]])))); }, one = (id) => put({ ...hand, [id]: pickCard(at.id, id, { taste, avoid, own: ownCards()[id] || [] }) });
  useHotkey('space', (e) => { if (e.target.closest?.('button, input, textarea')) return; e.preventDefault(); all(); }); useEffect(() => () => stop.current?.abort(), []);
  usePlace({ title: `靈感抽卡：${at.name}`, ids: [], text: () => line });
  const rest = () => more.split('\n').filter((x) => x.trim()).map((x) => newBlock('paragraph', { content: x.trim() }));
  const asNote = () => { const n = store.create('note', { title: nameFor(at, hand), blocks: [newBlock('quote', { content: line }), ...rest(), newBlock('paragraph')], tags: ['靈感'] }, { label: '收下靈感' }); toast('收進筆記', { undo: true, action: { label: '打開', run: () => pane.go('#/notes/' + n.id) } }); };
  const asWho = async () => { const p = await addWho({ workId: null, title: callIt(hand.who) }); if (!p) return; people.save(p.id, at.id === 'who' ? { line: hand.who, look: hand.look, persona: `${hand.habit}。沒有人知道，這個人${hand.secret}。` } : { line: hand.who, persona: `想${hand.want}。可是${hand.but}${/[。！？」]$/.test(hand.but) ? '' : '。'}` }, { undo: false }); pane.go('#/creator/who/' + p.id); }, asWork = () => { const w = newWork({ title: nameFor(at, hand), type: at.id === 'story' ? 'novel' : 'comic', line }); pane.go(workUrl(w.id)); };
  const asShot = async (el) => { const S = await import('../story/data.mjs'), boards = S.list('shots'), put = (b) => { S.save(b.id, { shots: [...(b.shots || []), S.newShot({ act: line })] }, '加一格構圖'); toast(`放進「${b.title}」`, { undo: true, action: { label: '打開', run: () => pane.go(S.urlOf(b)) } }); }; if (!boards.length) return put(S.create('shots', { title: '構圖練習', shots: [] })); return menu(el, boards.slice(0, 12).map((b) => ({ label: b.title, icon: 'clapperboard', run: () => put(b) })), { title: '放進哪一份分鏡' }); };
  const take = ({ currentTarget: el }) => menu(el, [(at.id === 'story' || at.id === 'who') && { label: '變成一個角色', icon: 'user-round', run: asWho }, (at.id === 'story' || at.id === 'theme') && { label: '開一個新作品', icon: 'book-image', run: asWork }, at.id === 'frame' && { label: '放進分鏡', icon: 'clapperboard', run: () => asShot(el) }, { label: '收進筆記', icon: 'notebook-pen', run: asNote }, { label: '複製這段話', icon: 'copy', run: async () => { await copyText(line); toast('複製好了'); } }].filter(Boolean), { title: '收下來' });
  const add = async (d) => { const t = await prompt({ title: `加一張「${d.name}」`, text: d.hint || HINT[d.id], placeholder: '寫一句' }); const s = String(t || '').trim(); if (!s) return; const own = ownCards(); settings.set('creator.spark.own', { ...own, [d.id]: [...new Set([...(own[d.id] || []), s])] }); put({ ...hand, [d.id]: s }); toast('放進牌堆了'); };
  const think = async () => { const ctl = stop.current = new AbortController(); setBusy(true); setMore(''); try { const text = await complete({ use: 'write', system: PLAN, prompt: `這是抽卡抽到的${at.name}：\n${line}\n\n${at.more}`, signal: ctl.signal, onText: (t) => setMore(t) }); if (!ctl.signal.aborted) setMore(typeof text === 'string' ? text : text?.text || ''); } catch (e) { if (!ctl.signal.aborted) toast(e.code === 'none' ? '還沒有設定可以用的模型' : e.message, { tone: 'warn' }); } finally { setBusy(false); } };
  return html`<${Page} title="靈感抽卡" back=${() => pane.go('#/creator', { replace: true })} class="cr cr-spark" actions=${html`<${Btn} icon="bookmark" onClick=${take}>收下</${Btn}>`} tabs=${html`<${Seg} label="抽什麼" value=${at.id} onChange=${(v) => pane.go('#/creator/spark' + (v === 'story' ? '' : '/' + v), { replace: true })} options=${TYPES.map((t) => ({ v: t.id, label: t.name }))} />`}>
    <div class="cr-chips cr-taste" role="group" aria-label=${at.id === 'frame' ? '用在哪裡' : '味道'}>${at.tastes.map(([v, label]) => html`<${Chip} key=${v || 'all'} size="s" on=${taste === v} onClick=${() => { settings.set(keyOf(at.id, 'taste'), v); all(v); }}>${label}</${Chip}>`)}</div>
    <div class="cr-deck" key=${turn}>${at.decks.map((d, i) => html`<div key=${d.id + hand[d.id]} class=${cx('cr-card t-' + d.color, locks[d.id] && 'is-lock')} style=${{ '--i': i }}><header><b>${d.name}</b><${IconBtn} n=${locks[d.id] ? 'lock' : 'lock-open'} size="s" on=${!!locks[d.id]} label=${locks[d.id] ? `放開${d.name}` : `留住${d.name}`} onClick=${() => setLocks({ ...locks, [d.id]: !locks[d.id] })} /></header>${d.art ? html`<div class="cr-card-a"><${FrameArt} id=${frameOf(hand[d.id])?.id} label=${`${hand[d.id]}的示意圖`} /><p>${hand[d.id]}</p></div>` : html`<p>${hand[d.id]}</p>`}<footer><${IconBtn} n="refresh-cw" size="s" label=${`只重抽${d.name}`} disabled=${!!locks[d.id]} onClick=${() => one(d.id)} />${!d.art && html`<${IconBtn} n="plus" size="s" label=${`加一張自己的${d.name}`} onClick=${() => add(d)} />`}</footer></div>`)}</div>
    <p class="cr-spark-l">${line}</p><div class="cr-spark-b"><${Btn} kind="primary" size="l" icon="dices" onClick=${() => all()}>${Object.values(locks).some(Boolean) ? '抽其他的' : '全部重抽'}</${Btn}>${aiReady('write') && html`<${Btn} size="l" kind="ai" icon="sparkles" busy=${busy} onClick=${think}>往下想</${Btn}>`}</div>
    ${more && html`<section class="cr-think" aria-live="polite">${more.split('\n').filter((x) => x.trim()).map((x, i) => html`<p key=${i}>${x}</p>`)}</section>`}
    ${past.length > 0 && html`<section class="cr-past"><h2>剛才抽過的</h2><ul>${past.map((h, i) => html`<li key=${i}><button type="button" onClick=${() => { setPast(past.filter((x) => x !== h)); put(h); }}><${Icon} n="undo-2" /><span>${at.say(h)}</span></button></li>`)}</ul></section>`}</${Page}>`;
}
