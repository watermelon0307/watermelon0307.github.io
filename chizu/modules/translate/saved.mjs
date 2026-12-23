// 收藏與最近翻過的。
import { html, useState } from '../../core/lib.mjs';
import { store } from '../../core/store.mjs';
import { settings } from '../../core/settings.mjs';
import { tools } from '../../core/registry.mjs';
import { Btn, IconBtn, Seg, Search, Empty, menu, confirm, copyText, toast, useMore } from '../../core/ui.mjs';
import { openText } from './state.mjs';
import { Shell, Pair, SpeakBtn, addWord, isWordy, wordOf } from './parts.mjs';
import { has } from '../../core/find.mjs';
export default function Saved() {
  const [tab, setTab] = useState(() => (store.all('phrase').length ? 'star' : 'past')), [q, setQ] = useState(''), stars = store.all('phrase').map((p) => ({ id: p.id, text: p.title, result: p.result, from: p.from, to: p.to, reading: p.reading, at: p.createdAt })).sort((a, b) => (a.at < b.at ? 1 : -1)), past = settings.get('translate.past', []), w = q.trim().toLowerCase(), list = (tab === 'star' ? stars : past).filter((x) => !w || has([x.text, x.result], w)), [n, mark] = useMore(list.length, 40);
  const drop = (x) => (x.id ? store.remove(x.id, { label: '拿掉收藏' }) : settings.set('translate.past', (l = []) => l.filter((y) => y.at !== x.at || y.text !== x.text)));
  const more = (e, x) => menu(e, [{ label: '複製譯文', icon: 'copy', run: async () => { if (await copyText(x.result)) toast('複製好了'); } }, tab === 'past' && { label: '收藏', icon: 'star', run: () => { store.create('phrase', { title: x.text, result: x.result, from: x.from, to: x.to, reading: '' }, { label: '收藏翻譯' }); toast('收藏好了'); } }, tools.has('add_word') && isWordy(wordOf(x).word) && { label: '加進詞庫', icon: 'book-a', run: () => addWord({ ...wordOf(x), reading: x.reading || '' }) }, '-', { label: '拿掉', icon: 'trash-2', danger: true, run: () => drop(x) }].filter(Boolean));
  const clear = async () => { if (await confirm({ title: '清掉翻過的紀錄？', text: '收藏的不受影響。', ok: '清掉', danger: true })) settings.set('translate.past', undefined); };
  return html`<${Shell} tab="saved"><div class="tr-saved"><div class="tr-line"><${Seg} size="s" label="看哪些" value=${tab} onChange=${setTab} options=${[{ v: 'star', label: '收藏', count: stars.length || undefined }, { v: 'past', label: '最近' }]} /><span class="sp" />${tab === 'past' && past.length > 0 && html`<${Btn} size="s" kind="plain" onClick=${clear}>清掉紀錄</${Btn}>`}</div>${(tab === 'star' ? stars : past).length > 8 && html`<${Search} value=${q} onInput=${setQ} placeholder="找翻過的字" />`}
    ${list.length ? html`<ul class="tr-list">${list.slice(0, n).map((x) => html`<li key=${x.id || x.at + x.text}><button type="button" onClick=${() => openText({ ...x, out: { text: x.result, from: x.from, to: x.to, by: { way: 'past' }, coins: 0, missed: [] } })}><span>${x.text}</span><b lang=${x.to}>${x.result}</b><${Pair} from=${x.from} to=${x.to} /></button><${SpeakBtn} text=${wordOf(x).word} lang=${wordOf(x).lang} id=${'sv' + (x.id || x.at)} /><${IconBtn} n="ellipsis" label="更多" onClick=${(e) => more(e, x)} /></li>`)}</ul>${mark}` : html`<${Empty} icon="star" title=${w ? '沒有找到' : tab === 'star' ? '還沒有收藏' : '還沒有翻過'} text=${w ? '換個字找找。' : tab === 'star' ? '翻好之後按星星，常用的句子就留在這裡。' : ''} />`}</div></${Shell}>`;
}
