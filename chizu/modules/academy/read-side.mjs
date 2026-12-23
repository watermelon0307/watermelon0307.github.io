// 一段課文的講解：意思、句型、單字、自己的註解。沒有模型時列出查得到的句型與單字，照實說清楚。
import { html, useState } from '../../core/lib.mjs';
import { store } from '../../core/store.mjs';
import { aiReady, complete } from '../../ai/agent.mjs';
import { wrapData } from '../../ai/context.mjs';
import { Area, Btn, Field, IconBtn, Input, Spinner, cx, sheet, toast, useMore } from './kit.mjs';
import { Say, saveWords } from './bits.mjs';
import { LANGS, levelName } from './bank/index.mjs';
import { checkExplain, explainPrompt, offline, wordList } from './explain.mjs';

const has = (w, lang) => store.all('word').some((x) => x.lang === lang && x.title === w);
export const keep = async (list, lang) => { try { toast(await saveWords(list, lang), { undo: true }); return true; } catch (e) { toast(e.message, { tone: 'bad' }); return false; } };
export function WordRow({ w, lang }) { const inn = has(w.w, lang); return html`<div class="ac-w"><span><b lang=${lang}>${w.w}</b>${w.r && html`<i lang=${lang}>${w.r}</i>`}</span><p>${w.m}</p><${IconBtn} n=${inn ? 'check' : 'plus'} size="s" disabled=${inn} label=${inn ? '已經在詞庫裡' : `把「${w.w}」加進詞庫`} onClick=${() => keep([w], lang)} /></div>`; }

/** 點單字跳出的小卡。單字表裡沒有的字可以自己寫意思，或問模型 */
export function WordCard({ t, lang, text, close }) {
  const e = t.e, [s, set] = useState({ w: e?.w || t.t, r: e?.r || '', m: e?.m || '', p: e?.p || '' }), [busy, setBusy] = useState(false), inn = has(s.w, lang), example = ((text.match(/[^。！？!?.]+[。！？!?.]*/g) || []).find((x) => x.includes(t.t)) || text).trim().slice(0, 160);
  const ask = async () => { setBusy(true); try { const d = await complete({ use: 'write', json: true, prompt: `「${t.t}」在下面這段${LANGS[lang]?.name || ''}裡是什麼意思？輸出 { "w": "原形", "r": "讀音（日文寫假名，英文寫音標，韓文留空）", "m": "繁體中文意思，不超過 20 個字", "p": "詞性" }\n\n` + wrapData('課文', text) }); set({ w: d?.w || s.w, r: d?.r || '', m: d?.m || '', p: d?.p || '' }); } catch (x) { toast(x.message, { tone: 'bad' }); } setBusy(false); };
  return html`<div class="ac-wc"><header><b lang=${lang}>${s.w}</b><${Say} text=${s.w} lang=${lang} size="s" /></header>${(s.r || s.p) && html`<small>${[s.r, s.p, e?.lv && levelName(lang, String(e.lv))].filter(Boolean).join('・')}</small>`}
    ${e || s.m ? html`<p>${s.m}</p>` : html`<p class="cz-dim">單字表裡沒有這個字。</p>`}${!e && html`<${Input} value=${s.m} onInput=${(m) => set({ ...s, m })} placeholder="自己寫意思" aria-label="意思" />`}
    <footer>${!e && aiReady('write') && html`<${Btn} size="s" busy=${busy} onClick=${ask}>問芝芝</${Btn}>`}<${Btn} size="s" disabled=${inn || !s.m.trim()} onClick=${async () => { if (await keep([{ ...s, ex: example }], lang)) close(); }}>${inn ? '在詞庫裡了' : '加入詞庫'}</${Btn}></footer></div>`;
}
export function Side({ b, i, lookup, noDict, save, onRead, inSheet }) {
  const p = b.parts[i], lang = b.lang, zh = lang === 'zh', [busy, setBusy] = useState(false), ai = aiReady('write'), off = zh ? null : offline(p.text, lang, lookup), ex = p.ex, known = off ? wordList([p.text], lang, lookup).known : [];
  const ask = async () => { setBusy(true); try { const d = checkExplain(await complete({ use: 'write', json: true, prompt: explainPrompt(p.text, lang, off?.level?.level) + '\n\n' + wrapData('課文', p.text) }), p.text); save(i, { ex: d }, '請芝芝講解一段'); } catch (e) { toast(e.message, { tone: 'bad' }); } setBusy(false); };
  const words = ex?.words?.length ? ex.words : known.map((x) => x.e || x), points = ex?.points?.length ? ex.points : off?.patterns || [];
  return html`<div class="ac-side"><header><b>${inSheet ? '' : `第 ${i + 1} 段`}</b><${Say} text=${p.text} lang=${lang} id=${'side' + i} /><${Btn} size="s" kind=${p.read ? 'plain' : 'soft'} icon=${p.read ? 'check' : undefined} onClick=${() => onRead(!p.read)}>${p.read ? '讀過了' : '讀好了'}</${Btn}></header>
    ${ex?.meaning && html`<p class="ac-mean">${ex.meaning}</p>`}
    ${busy ? html`<p class="ac-busy"><${Spinner} size=${16} />正在看這一段…</p>` : ai ? html`<${Btn} size=${ex ? 's' : 'm'} class="ac-ai" kind=${ex ? 'plain' : 'soft'} icon="sparkles" onClick=${ask}>${ex ? '重新講解' : '請芝芝講解這一段'}</${Btn}>` : !ex && html`<p class="ac-from">${zh ? '接上模型後，芝芝可以整理這一段的重點。現在可以先寫自己的註解。' : '還沒接上模型，先列出查得到的句型和單字，沒有整段翻譯。'}</p>`}
    ${points.length > 0 && html`<section><h3>句型</h3>${points.map((x) => html`<div class="ac-pt" key=${x.form}><b lang=${lang}>${x.form}</b><p>${x.note}</p></div>`)}</section>`}
    ${!zh && html`<section><h3>單字${words.length > 1 && html`<${Btn} size="s" kind="plain" onClick=${() => keep(words.filter((w) => !has(w.w, lang)), lang)}>全部加入</${Btn}>`}</h3>${words.length ? words.map((w) => html`<${WordRow} key=${w.w} w=${w} lang=${lang} />`) : html`<p class="ac-none">${noDict ? '單字表沒有載入，連上網路再打開一次。' : '單字表裡查不到這一段的字，點課文裡的字可以自己寫意思。'}</p>`}</section>`}
    <${Field} label="我的註解"><${Area} rows=${3} value=${p.note || ''} onInput=${(note) => save(i, { note })} placeholder="自己的理解、老師說的重點" /></${Field}>
    ${ex && html`<p class="ac-from">講解由模型寫的，可能有錯。</p>`}</div>`;
}
/** 整篇的生字表：查得到的可以一次加入，查不到的列在後面 */
export function WordsSheet(b, lookup) {
  return sheet(() => {
    const { known, other } = wordList(b.parts.map((p) => p.text), b.lang, lookup), list = known.map((x) => ({ ...(x.e || x), n: x.n })), fresh = list.filter((w) => !has(w.w, b.lang)), [n, mark] = useMore(list.length, 60);
    return html`<div class="ac-side">${list.length ? html`<${Btn} block disabled=${!fresh.length} onClick=${() => keep(fresh, b.lang)}>${fresh.length ? `把 ${fresh.length} 個都加進詞庫` : '都在詞庫裡了'}</${Btn}><section>${list.slice(0, n).map((w) => html`<${WordRow} key=${w.w} w=${w} lang=${b.lang} />`)}${n < list.length && html`<div ref=${mark}></div>`}</section>` : html`<p class="ac-none">單字表裡查不到這篇的字。</p>`}${other.length > 0 && html`<section><h3>單字表裡沒有的</h3><p class=${cx('ac-other')} lang=${b.lang}>${other.slice(0, 80).map((x) => x.t).join('、')}</p></section>`}</div>`;
  }, { title: '生字表', sub: b.title });
}
