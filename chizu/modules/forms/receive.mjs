// 收回覆：貼上的代碼、檔案、QR 照片、以及開著 App 時從 ntfy 自動收。
import { store } from '../../core/store.mjs';
import { settings } from '../../core/settings.mjs';
import { secrets } from '../../core/secrets.mjs';
import { listenTopic } from '../../connect/index.mjs';
import { signal } from '../../core/lib.mjs';
import { ANSWER, findCodes, unpack, newKeys, unlock, joinParts, okTopic } from './fill/pack.mjs';
import { finalAnswers } from './fill/logic.mjs';
import { cleanAnswers, cleanParcel } from './clean.mjs';
import { take, formTitle, isClosed } from './model.mjs';

const calc = async (form) => (form.questions.some((q) => q.type === 'calc') ? (await import('../../calc/formula.mjs')).calculate : null);
/** 收下一包（已經解開的）。→ 'added' | 'again' | 'lost' | 'broken' */
async function keep(raw, via, out) {
  const p = cleanParcel(raw); if (!p) return 'broken'; const form = store.peek(p.f); if (!form || form.deletedAt || form.kind !== 'form') return 'lost';
  const rec = await take(form.id, { ...p, a: finalAnswers(form, cleanAnswers(form, p.a), { calculate: await calc(form), now: new Date(p.at) }) }, { via, undo: via !== 'ntfy' }); if (p.r) out.refs.push(p.r); if (!rec) return 'again'; out.ids.push(rec.id); out.forms.add(form.id); return 'added';
}
const empty = () => ({ added: 0, again: 0, lost: 0, broken: 0, ids: [], refs: [], forms: new Set() });
/** 一段文字裡的每個代碼都收進來，好幾個人的訊息貼在一起也可以 */
export async function receiveText(text, via = 'code', out = empty()) {
  const codes = findCodes(text); if (!codes.length && /CZ1[pz]/.test(text)) out.broken++;
  for (const c of codes) { let raw; try { raw = await unpack(ANSWER, c); } catch { out.broken++; continue; } out[await keep(raw, via, out)]++; }
  return out;
}
async function codesInPhoto(file) {
  const own = await import('../../ocr/codes.mjs').then((m) => m.readCodes(file)).catch(() => null); if (own) return own.map((x) => x.text);
  if ('BarcodeDetector' in globalThis) return (await new globalThis.BarcodeDetector({ formats: ['qr_code'] }).detect(await createImageBitmap(file))).map((x) => x.rawValue);
  throw new Error('這個瀏覽器讀不了照片裡的 QR。請對方按「複製回覆」或「存成檔案」再傳一次。');
}
export async function receiveFiles(files) {
  const out = empty(); for (const f of files) { if (f.type.startsWith('image/')) { const l = await codesInPhoto(f); if (l.length) await receiveText(l.join('\n'), 'file', out); else out.broken++; } else { if (f.size > 60 * 1048576) throw new Error(`「${f.name}」太大了，不像是回覆檔。`); const t = await f.text(), n = out.added + out.again + out.lost + out.broken; await receiveText(t, 'file', out); if (n === out.added + out.again + out.lost + out.broken) out.broken++; } }
  return out;
}
/** 收完之後說一句話 */
export function summary(r) {
  const more = [r.again && `${r.again} 份之前收過了`, r.lost && `${r.lost} 份不是這裡的表單`, r.broken && `${r.broken} 份讀不出來`].filter(Boolean).join('，');
  if (!r.added) return { ok: false, text: more ? more + '。' + (r.broken ? '請對方再傳一次，或改傳檔案。' : '') : '這段文字裡沒有回覆代碼。代碼是 CZ1 開頭的一長串，要整段貼上。' };
  return { ok: true, text: `收到 ${r.added} 份回覆${more ? '；' + more : ''}` };
}

// ---------- 自動收（ntfy） ----------
// 內容用表單自己的公鑰加密，經過的伺服器看不到；解開用的鑰匙只在這台裝置的 Secret Manager。
const secretName = (id) => 'form-key-' + id, hostOf = (url) => new URL(url).hostname, live = new Map();
export const boxes = signal({});                                                    // formId → 'open' | 'retry' | 'no-key' | 'bad'
const say = (id, s) => { if (boxes.peek()[id] !== s) boxes.value = { ...boxes.peek(), [id]: s }; };
const topic = () => 'chizu-f-' + [...crypto.getRandomValues(new Uint8Array(14))].map((b) => 'abcdefghjkmnpqrstuvwxyz23456789'[b % 31]).join('');
/** 幫一份表單開一個收件處。換伺服器或重開會換新的主題和鑰匙，舊的連結就送不進來了 */
export async function openBox(form, url = 'https://ntfy.sh') {
  const keys = await newKeys(), clean = String(new URL(url)).replace(/\/+$/, ''); await secrets.set(secretName(form.id), keys.key, { hosts: [hostOf(clean)], note: `《${formTitle(form)}》解開自動送回的回覆用` });
  store.update(form.id, { back: { way: 'ntfy', url: clean, topic: topic(), pub: keys.pub } }, { label: '改成自動送回' }); settings.set('forms.box.' + form.id, null); listen(store.peek(form.id));
}
/** 收下了就回一聲，填的人那一頁才會從「等你收下」變成完成。只送出 ok 兩個字；沒送到也沒關係，對方再開一次會再問 */
const tellOk = (url, refs) => { for (const r of refs) fetch(`${url.replace(/\/+$/, '')}/${okTopic(r)}`, { method: 'POST', body: 'ok' }).catch(() => {}); };
export const closeBox = (id) => { live.get(id)?.stop(); live.delete(id); const { [id]: _, ...rest } = boxes.peek(); boxes.value = rest; };
export async function listen(form) {
  const { back } = form; if (live.get(form.id)?.topic === back.topic) return; closeBox(form.id); const me = { topic: back.topic, stop: () => {} }; live.set(form.id, me);
  let key; try { key = await secrets.use(secretName(form.id), hostOf(back.url)); } catch { live.delete(form.id); say(form.id, 'no-key'); return; }
  const done = new Set(); let parts = [], line = Promise.resolve();
  const got = async (m) => {
    parts.push(m.message); const sets = joinParts(parts); for (const s of sets.filter((x) => x.whole)) { if (!done.has(s.id)) { done.add(s.id); try { const out = await receiveText(await unlock(key, s.box), 'ntfy'); tellOk(back.url, out.refs); if (out.added) dispatchEvent(new CustomEvent('chizu:form-answer', { detail: { form: form.id, ids: out.ids } })); } catch { /* 不是給這份表單的，或被改過：丟掉 */ } } parts = parts.filter((p) => !p.startsWith(`CE1.${s.id}.`)); }
    if (!sets.some((x) => !x.whole)) settings.set('forms.box.' + form.id, m.id);     // 還缺幾段的時候不往前記，下次打開才補得回來
  };
  try { me.stop = listenTopic({ url: back.url, topic: back.topic, since: settings.peek('forms.box.' + form.id) || '12h' }, (m) => { line = line.then(() => got(m)); }, (s) => say(form.id, s)); } catch { live.delete(form.id); say(form.id, 'bad'); }
}
/** 打開 App、改了設定、刪掉表單時都跑一次：該聽的聽，不該聽的停 */
export function listenAll() { const want = store.all('form', { archived: false }).filter((f) => f.back?.way === 'ntfy' && f.back.topic && !isClosed(f)); for (const id of [...live.keys()]) if (!want.some((f) => f.id === id)) closeBox(id); want.forEach(listen); return want.length; }

// ---------- 每收到一份就把結果存到自己的雲端 ----------
let waiting = new Map();
export function copyOut(formId) {
  clearTimeout(waiting.get(formId)); waiting.set(formId, setTimeout(async () => {
    const form = store.peek(formId); if (!form?.copy?.conn) return;
    try { const [{ filesOf }, { csvOf }] = await Promise.all([import('../../connect/index.mjs'), import('./export.mjs')]); await filesOf(form.copy.conn).put(`表單/${formTitle(form).replace(/[\\/:*?"<>|]/g, ' ').trim().slice(0, 60)}.csv`, new Blob([csvOf(form)], { type: 'text/csv' }), { type: 'text/csv', overwrite: true }); settings.set('forms.copied.' + formId, { at: new Date().toISOString() }); } catch (e) { settings.set('forms.copied.' + formId, { error: e.message }); }
  }, 2500));
}
