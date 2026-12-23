// 把聲音送去使用者自己設定的語音模型，拿回附時間的文字（相容 /audio/transcriptions）。
// 哪個模型會聽：先看使用者填的，再從模型清單的名稱找。純本機模式只用自己電腦上的服務。
import { settings } from '../../../core/settings.mjs';
import { secrets } from '../../../core/secrets.mjs';
import { providers, isLocal, localOnly, listModels } from '../../../ai/providers.mjs';
import { oops } from './bytes.mjs';

export const MAX_BYTES = 24e6;
const HEARS = /transcri|speech[-_ ]?to[-_ ]?text|(?:^|[-_/])(?:asr|stt)(?:$|[-_/])/i,
  found = new Map();
export const HOW = [
  '到 AI 中心加一個支援「語音轉文字」的連線（相容 /audio/transcriptions，也可以是自己電腦上的服務）',
  '在這一步的「語音模型」填上那個服務寫的模型名稱',
  '或先用錄音功能的即時字幕，再把文字交給後面的步驟'
];
export const HEAR_LANGS = [
  { v: '', label: '自動判斷' },
  { v: 'zh', label: '中文' },
  { v: 'en', label: '英文' },
  { v: 'ja', label: '日文' },
  { v: 'ko', label: '韓文' },
  { v: 'yue', label: '粵語' }
];
export const earsOf = () => providers().filter((x) => x.type === 'openai' && x.base && !(localOnly() && !isLocal(x)));

/** 用哪個連線、哪個模型。own 是指定的連線，name 是指定的模型名稱；找不到丟 code 'none' 並附 steps */
export async function earOf({ own = null, name = '' } = {}) {
  const list = earsOf(),
    saved = settings.peek('ai.speech', {}),
    order = own ? [own] : [...list.filter((x) => x.id === saved.provider), ...list.filter((x) => x.id !== saved.provider)];
  if (!order.length) throw oops('還沒有可以把聲音轉成文字的連線。', 'none', { steps: HOW });
  if (name) return { provider: order[0], model: name };
  if (saved.model && order[0].id === saved.provider) return { provider: order[0], model: saved.model };
  for (const x of order) {
    if (!found.get(x.id))
      found.set(
        x.id,
        await listModels(x).then(
          (l) => l.find((m) => HEARS.test(`${m.id} ${m.name}`))?.id || null,
          () => null
        )
      );
    if (found.get(x.id)) return { provider: x, model: found.get(x.id) };
  }
  throw oops(
    `「${order
      .map((x) => x.name)
      .slice(0, 3)
      .join('」「')}」裡找不到會聽聲音的模型。`,
    'none',
    { steps: HOW }
  );
}
export const rememberEar = (ear) => settings.set('ai.speech', { provider: ear.provider.id, model: ear.model });

/** 送一段出去 → 服務回的 { text, segments?, duration? }。file = { blob, name } */
export async function hear({ provider: p, model }, file, { lang, signal } = {}) {
  const url = p.base.replace(/\/+$/, '') + '/audio/transcriptions',
    key = p.secret ? await secrets.use(p.secret, new URL(url).host) : '';
  const send = async (format) => {
    const form = new FormData();
    form.append('file', file.blob, file.name);
    form.append('model', model);
    form.append('response_format', format);
    if (format === 'verbose_json') form.append('timestamp_granularities[]', 'segment');
    if (lang) form.append('language', lang);
    return fetch(url, { method: 'POST', body: form, signal, headers: key ? { Authorization: 'Bearer ' + key } : {} }).catch((e) => {
      if (e.name === 'AbortError') throw e;
      throw oops(`連不到「${p.name}」，或它不允許網頁直接傳檔案。`, 'unreachable');
    });
  };
  let r = await send('verbose_json');
  if (r.status === 400 || r.status === 422) r = await send('json'); // 有些模型不給時間，只有文字
  if (!r.ok) {
    const why = await r.text().then(
        (t) => {
          try {
            return JSON.parse(t).error?.message || t;
          } catch {
            return t;
          }
        },
        () => ''
      ),
      clip = [...secrets.redact(why).trim()].slice(0, 120).join('');
    throw oops(
      r.status === 401
        ? `「${p.name}」說金鑰不對。`
        : r.status === 404
          ? `「${p.name}」沒有語音轉文字的功能，或模型名稱「${model}」不對。`
          : r.status === 413
            ? '這段錄音太大，服務不收。'
            : `「${p.name}」沒有轉成功：${clip || r.status}`,
      r.status === 401 ? 'auth' : r.status === 404 ? 'notfound' : r.status === 429 ? 'rate' : r.status >= 500 ? 'server' : 'bad',
      { status: r.status, steps: r.status === 404 ? HOW : undefined }
    );
  }
  return r.json();
}
