// 連結打開的那一頁，和傳出去的單一檔案，都從這裡開始。題目在網址 # 後面（不會送到任何伺服器）或寫在檔案裡。
import { html, render, useState, useEffect } from '../../../core/lib.mjs';
import { FORM, unpack } from './pack.mjs';
import { Player } from './player.mjs';
import { Deliver, parcel, isOpen } from './deliver.mjs';

const box = document.getElementById('fill'), seedOf = (id) => { const k = 'chizu-fill-seed'; try { return sessionStorage.getItem(k + id) || (sessionStorage.setItem(k + id, Math.random().toString(36).slice(2)), sessionStorage.getItem(k + id)); } catch { return id; } };
const Say = ({ title, text }) => html`<div class="ff-lost"><h1>${title}</h1><p>${text}</p></div>`;
// 填到一半關掉也能接著填；只記在自己的瀏覽器，送出就清掉。檔案太大不記
const drafts = { key: (f) => `chizu-fill-${f.id}`, read(f) { try { return JSON.parse(localStorage.getItem(this.key(f)) || 'null') || {}; } catch { return {}; } }, save(f, a) { try { const small = Object.fromEntries(Object.entries(a).filter(([, v]) => !(Array.isArray(v) && v[0]?.data))); if (Object.keys(small).length) localStorage.setItem(this.key(f), JSON.stringify(small)); else localStorage.removeItem(this.key(f)); } catch { /* 無痕模式存不了，不影響填寫 */ } } };
// 填好了、還沒交到對方手上的那一份：關掉再打開還在，才不會以為已經報名了。檔案太大存不下就算了
const waiting = {
  key: (f) => `chizu-fill-wait-${f.id}`,
  read(f) { try { const w = JSON.parse(localStorage.getItem(this.key(f)) || 'null'); return w?.more ? { ...w, step: w.step === 'left' && Date.now() - w.at < 12 * 3600e3 ? 'left' : '' } : null; } catch { return null; } },
  save(f, v) { try { if (v) localStorage.setItem(this.key(f), JSON.stringify({ ...v, at: Date.now() })); else localStorage.removeItem(this.key(f)); } catch { this.save(f, null); } }
};
async function read() { if (globalThis.CHIZU_FORM) return globalThis.CHIZU_FORM; const code = decodeURIComponent(location.hash.slice(1)); if (!code) throw new Error('none'); return unpack(FORM, code); }
const FONT = { round: ['latin.css', 'huninn.css'], hand: ['iansui.css'] };
function Page() {
  const [s, set] = useState({}), [draft] = useState({ v: null, held: null });
  useEffect(() => { read().then(async (form) => {
    document.title = form.title || '表單'; draft.v = drafts.read(form); draft.held = waiting.read(form); if (!globalThis.CHIZU_FORM) for (const f of FONT[form.look?.font] || []) document.head.append(Object.assign(document.createElement('link'), { rel: 'stylesheet', href: new URL('../../../fonts/' + f, import.meta.url).href }));
    const calculate = form.questions.some((q) => q.type === 'calc') ? (await import('../../../calc/formula.mjs')).calculate : null; set({ form, calculate });
  }).catch((e) => set({ bad: e.message })); }, []);
  useEffect(() => { const f = () => location.reload(); addEventListener('hashchange', f); return () => removeEventListener('hashchange', f); }, []);
  if (s.bad) return html`<${Say} title=${s.bad === 'none' ? '這裡是空的' : '這個連結打不開'} text=${s.bad === 'none' ? '填表單要用對方傳給你的完整連結打開。' : '連結可能少了一段。請對方整條再傳一次，或改傳檔案。'} />`; if (!s.form) return null;
  const { form } = s, { held } = draft, again = (restart) => () => { waiting.save(form, null); draft.held = null; restart(); };
  if (!held && form.until && new Date().toISOString() > form.until) return html`<${Say} title="已經截止了" text=${`「${form.title}」不再收回覆。`} />`;
  return html`<${Player} form=${form} ctx=${{ seed: seedOf(form.id), calculate: s.calculate }} start=${draft.v} held=${held} handOver onAnswer=${(a) => drafts.save(form, a)} onSend=${async (a, info) => { const p = parcel(form, a, info); drafts.save(form, {}); return p; }}
    after=${({ answers, more, restart, edit, ...parts }) => html`<${Deliver} key=${more?.r} form=${form} answers=${answers} more=${more} ...${parts} step=${more === held?.more ? held?.step : ''} onStep=${(step) => waiting.save(form, isOpen(step) ? { answers, more, step } : null)} onEdit=${() => { waiting.save(form, null); draft.held = null; drafts.save(form, answers); edit(); }} onAgain=${form.again !== false && again(restart)} />`} />`;
}
render(html`<${Page} />`, box);
