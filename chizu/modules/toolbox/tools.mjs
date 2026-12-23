// 給芝芝和自動化用的工具：整理 JSON、試正規表示式、做 QR、排 cron。
import { nowISO, localTz, fmtDate, timeOf } from '../../core/time.mjs';
import { readSchedule } from './logic/when.mjs';

const must = (v, text) => { if (v === undefined || v === null || v === '') throw new Error(text); return v; }, clip = (s, n = 600) => (s.length > n ? s.slice(0, n) + '…' : s);
export const formatJson = {
  name: 'format_json', title: '整理 JSON', icon: 'braces', perm: 'read', desc: '檢查並整理 JSON；可以取出一部分、照字母排，或轉成 YAML、CSV、TypeScript 型別。小錯（單引號、多的逗號）會自動修。',
  params: { type: 'object', required: ['text'], properties: { text: { type: 'string', description: 'JSON 原文' }, to: { type: 'string', enum: ['json', 'yaml', 'csv', 'types'], description: '轉成什麼，預設 json' }, path: { type: 'string', description: '只取這個路徑，例如 items[0].name' }, sort: { type: 'boolean', description: '欄位照字母排' }, indent: { type: 'integer', description: '縮排幾格，0 是壓成一行' } } },
  brief: (a) => clip(String(a.text || ''), 60), match: (t) => { const m = /^(?:幫我)?(?:整理|格式化|檢查)(?:一下)?\s*(?:這段|這個)?\s*json[：:\s]*([\s\S]+)$/i.exec(t.trim()); return m ? { args: { text: m[1] }, score: .95 } : null; },
  async run({ text, to = 'json', path = '', sort = false, indent = 2 }) {
    must(String(text || '').trim(), '要給我一段 JSON。'); const [{ readJson, jsonToCsv, jsonToYaml }, { queryJson, readLoose, sortKeys, toTypes }] = await Promise.all([import('../../calc/data.mjs'), import('./logic/json.mjs')]); let r = readJson(text), fixed = false; if (!r.ok) { try { r = { ok: true, value: readLoose(text) }; fixed = true; } catch { throw new Error(r.error); } }
    let value = r.value; if (path) { const hits = queryJson(value, path); if (!hits.length) throw new Error(`「${path}」這個路徑沒有東西。`); value = hits.length === 1 ? hits[0].value : hits.map((h) => h.value); } if (sort) value = sortKeys(value);
    const out = to === 'yaml' ? jsonToYaml(value) : to === 'csv' ? jsonToCsv(value, { guard: true }) : to === 'types' ? toTypes(value) : JSON.stringify(value, null, Math.max(0, Math.min(8, indent)));
    return { message: `${fixed ? '原本有小錯，修好了。' : '格式正確。'}\n\`\`\`\n${clip(out)}\n\`\`\``, data: { text: out, value, fixed }, open: '#/toolbox/json' };
  }
};
export const testRegexTool = {
  name: 'test_regex', title: '試正規表示式', icon: 'regex', perm: 'read', desc: '用正規表示式找一段文字，回傳配到的內容、位置與群組；給 replacement 就一起取代。跑太久會自動停。',
  params: { type: 'object', required: ['pattern', 'text'], properties: { pattern: { type: 'string', description: '正規表示式，不要前後的斜線' }, flags: { type: 'string', description: '例如 gi，預設 g' }, text: { type: 'string' }, replacement: { type: 'string', description: '換成什麼，$1 是第一組' } } }, brief: (a) => `/${a.pattern || ''}/${a.flags ?? 'g'}`,
  async run({ pattern, flags = 'g', text, replacement }) {
    must(pattern, '要給我正規表示式。'); const { runRegex, replaceRegex } = await import('../../calc/regex.mjs'), r = await runRegex(pattern, flags, String(text ?? ''), { timeout: 1000 }); if (!r.ok) throw new Error(r.error);
    const matches = r.matches.map((m) => ({ text: m.text, index: m.index, groups: m.groups.map((g) => ({ name: g.name || null, text: g.text ?? null })) })), out = replacement === undefined ? null : await replaceRegex(pattern, flags, String(text ?? ''), replacement); if (out && !out.ok) throw new Error(out.error);
    return { message: matches.length ? `配到 ${matches.length} 個：${matches.slice(0, 8).map((m) => `「${clip(m.text, 40)}」`).join('、')}${matches.length > 8 ? '…' : ''}${out ? `\n取代後：${clip(out.text)}` : ''}` : '沒有配到。', data: { count: matches.length, matches, ...(out ? { text: out.text } : {}) }, open: '#/toolbox/regex' };
  }
};
const URL_LIKE = /(https?:\/\/[^\s「」]+|(?:[\w-]+\.)+[a-z]{2,}(?:\/[^\s「」]*)?)/i;
export const makeQr = {
  name: 'make_qr', title: '做 QR Code', icon: 'qr-code', perm: 'read', desc: '把文字、網址或 Wi-Fi 變成 QR Code，回傳 SVG。',
  params: { type: 'object', properties: { text: { type: 'string', description: '文字或網址' }, wifi: { type: 'object', description: '做成連 Wi-Fi 的 QR', properties: { ssid: { type: 'string' }, password: { type: 'string' }, hidden: { type: 'boolean' } } } } }, brief: (a) => a.text || (a.wifi?.ssid ? `Wi‑Fi「${a.wifi.ssid}」` : ''),
  match: (t) => { if (!/qr\s*-?\s*code|\bqr\b|二維碼|行動條碼/i.test(t) || !/做|產生|生成|變成|轉成|給我|make|create/i.test(t)) return null; const text = URL_LIKE.exec(t)?.[1] || /「([^」]+)」/.exec(t)?.[1] || /^(?:幫我)?(?:把|用)\s*(.+?)\s*(?:做|變|轉|產生)成?/.exec(t)?.[1]; return text ? { args: { text }, score: .95 } : { args: {}, score: .6, ask: [{ field: 'text', text: '要放什麼進 QR Code？貼上網址或一段文字', type: 'text' }] }; },
  async run({ text, wifi }) {
    const [{ qrCells, qrPath, qrSVG }, { wifiText }] = await Promise.all([import('./logic/qr.mjs'), import('./logic/small.mjs')]), content = wifi?.ssid ? wifiText({ ssid: wifi.ssid, pass: wifi.password || '', type: 'WPA', hidden: !!wifi.hidden }) : must(String(text || '').trim(), '要放什麼進 QR？給我網址或一段文字。'), svg = qrSVG(qrPath(await qrCells(content)));
    if (wifi?.ssid) (await import('./parts.mjs')).keep('qr', { kind: 'wifi', wifi: { ssid: wifi.ssid, pass: wifi.password || '', type: 'WPA', hidden: !!wifi.hidden } }); else (await import('./parts.mjs')).keep('qr', { kind: 'text', text: content });
    return { message: `QR 做好了：${wifi?.ssid ? `Wi‑Fi「${wifi.ssid}」` : clip(content, 80)}。打開就能下載。`, data: { svg, text: wifi?.ssid ? null : content }, open: '#/toolbox/qr' };
  }
};
export const buildCronTool = {
  name: 'build_cron', title: '排 cron', icon: 'calendar-clock', perm: 'read', desc: '把「每週一早上 9 點」這種說法變成 cron 五個欄位，或說明一段 cron 是什麼意思，附接下來五次的時間。',
  params: { type: 'object', properties: { text: { type: 'string', description: '白話，例如 每個平日 18:30' }, cron: { type: 'string', description: '已經有 cron，只要解釋' }, tz: { type: 'string', description: '時區，預設這台裝置的' } } }, brief: (a) => a.cron || a.text || '',
  match: (t) => { if (!/cron/i.test(t)) return null; const raw = /((?:[\d*/,\-?]+\s+){4}[\w*/,\-?#]+)/.exec(t)?.[1]; if (raw) return { args: { cron: raw.trim() }, score: .95 }; const f = readSchedule(t); return f ? { args: { text: t.replace(/的?\s*cron.*$/i, '').trim() }, score: .95 } : null; },
  async run({ text, cron, tz = localTz() }) {
    const form = cron ? null : readSchedule(must(text, '說一下多久執行一次，例如「每天早上 9 點」。')); if (!cron && !form) throw new Error('看不懂這個時間。換個說法，例如「每週一早上 9 點」「每 15 分鐘」「每月 1 號 10:00」。');
    const { buildCron, checkCron } = await import('../../calc/cron.mjs'), value = cron || buildCron(form), r = checkCron(value, { from: nowISO(), tz, count: 5 }); if (!r.ok) throw new Error(r.error); (await import('./parts.mjs')).keep('cron', { form: form || { kind: 'custom', cron: value } });
    return { message: `\`${value}\`　${r.description}。${r.next.length ? `下一次 ${fmtDate(r.next[0])} ${timeOf(r.next[0])}` : '這個日子不會出現'}`, data: { cron: value, description: r.description, next: r.next }, open: '#/toolbox/cron' };
  }
};
export const boxTools = [formatJson, testRegexTool, makeQr, buildCronTool];
