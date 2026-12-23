// 分享用的檔案：給朋友的、公開模板、網頁、原始規格。每一種都只帶該帶的東西。
import { store } from '../../../core/store.mjs';
import { download } from '../../../core/ui.mjs';
import { exportApp, specOf } from '../../../genesis/install.mjs';
import { withoutSamples } from '../templates/index.mjs';

export const safeName = (s) => String(s || '應用').replace(/[\\/:*?"<>|\n\r\t]+/g, ' ').trim().slice(0, 60) || '應用';
export const EXT = '.chizu-app.json';
const TEXTS = [[/[\w.+-]+@[\w-]+\.[\w.-]+/, 'Email'], [/(?:\+?886[- ]?|0)9\d{2}[- ]?\d{3}[- ]?\d{3}/, '手機號碼'], [/\b[A-Z][12]\d{8}\b/, '身分證字號'], [/\b(?:sk|pk|ghp|gho|xox[abp])[-_][A-Za-z0-9_-]{12,}/, '像金鑰的字串']];
/** 公開之前找一下有沒有個人資料：[{ what, text }] */
export function personalIn(spec) { const out = [], seen = new Set(), look = (v) => { if (typeof v === 'string') { if (v.length < 20000) for (const [re, what] of TEXTS) { const m = v.match(re); if (m && !seen.has(m[0])) { seen.add(m[0]); out.push({ what, text: m[0] }); } } } else if (v && typeof v === 'object') Object.values(v).forEach(look); }; look(spec); return out; }
/** 公開模板：不帶資料；助手的私人交代要不要留由人決定 */
export function toPublic(spec, { author = '', prompt = false } = {}) { const s = withoutSamples(spec); return { ...s, author, ...(s.assistant ? { assistant: { ...s.assistant, prompt: prompt ? s.assistant.prompt : '' } } : null) }; }
export async function build(id, as, { data = false, ...more } = {}) {
  const app = store.peek(id), name = safeName(app.title), json = (o) => new Blob([JSON.stringify(o, null, 2)], { type: 'application/json' });
  if (as === 'html' || as === 'pwa') { const m = await import('./solo.mjs'); return as === 'html' ? { name: name + '.html', blob: await m.packFile(id, { data }) } : { name: name + '-網頁.zip', blob: await m.packFolder(id, { data }) }; }
  const raw = await exportApp(id, { data, as: 'object' }), spec = data ? raw : withoutSamples(raw); return as === 'public' ? { name: name + '-模板' + EXT, blob: json(toPublic(spec, more)) } : { name: name + (as === 'spec' ? '-規格.json' : EXT), blob: json(spec) };
}
export async function save(id, as, o) { const r = await build(id, as, o); download(r.blob, r.name); return r.name; }
export const publicOf = (id, o) => toPublic(specOf(store.peek(id)), o);
