// 時間戳、編碼、雜湊、UUID 與密碼。
import { html, useState, useEffect, useMemo } from '../../../core/lib.mjs';
import { Btn, IconBtn, Icon, Seg, Input, Select, Slider, Stepper, Field, Check, useNow, pickFiles, toast, cx } from '../../../core/ui.mjs';
import { localTz } from '../../../core/time.mjs';
import { CITIES, cityOf } from '../../calc/cities.mjs';
import { Two, Pane, Code, Values, CopyBtn, Bad, DropZone, useKept, copy, sizeText, openTool } from '../parts.mjs';
import { readTime, timeForms, agoText } from '../logic/time.mjs';
import { CODECS, guessCodec, bytesToBase64 } from '../logic/encode.mjs';
import { HASHES, hashOf, sameHash } from '../logic/hash.mjs';
import { uuid4, uuid7, shortId, password, strength, numbers } from '../logic/chance.mjs';

// ---------- 時間戳 ----------
export function Time() {
  const now = useNow(1000), [text, setText] = useKept('time.text', ''), [tz, setTz] = useKept('time.tz', localTz()), read = text.trim() ? readTime(text, tz) : { ms: Math.floor(+now / 1000) * 1000, kind: 'now' };
  const zones = [...new Set([localTz(), 'UTC', ...CITIES.map((c) => c.tz)])];
  return html`<div class="tb-one"><div class="tb-line"><${Input} value=${text} onInput=${setText} clear auto class="tb-mono" placeholder="貼上 1766458800 或 2026-12-23 10:00" aria-label="時間" /><${Select} label="時區" value=${tz} options=${zones.map((z) => ({ v: z, label: cityOf(z).name, sub: z }))} onChange=${setTz} /></div>
    ${read ? html`<p class="tb-ok">${read.kind === 'now' ? html`<${Icon} n="clock" />現在` : html`<${Icon} n="check" />當作${read.kind}讀・${agoText(read.ms, +now)}`}</p><${Values} rows=${timeForms(read.ms, tz)} />` : html`<${Bad}>看不懂這個時間。可以貼 Unix 秒或毫秒、ISO，或寫 2026/12/23 10:00。</${Bad}>`}</div>`;
}

// ---------- 編碼 ----------
export function Encode() {
  const [id, setId] = useKept('encode.id', 'base64'), [plain, setPlain] = useKept('encode.plain', ''), [coded, setCoded] = useKept('encode.coded', ''), [bad, setBad] = useState(''), codec = CODECS.find((c) => c.id === id), guess = coded.trim() ? guessCodec(coded) : null;
  const encode = (t, c = codec) => { setPlain(t); setBad(''); if (c.enc) setCoded(t ? c.enc(t) : ''); }, decode = (t, c = codec) => { setCoded(t); setBad(''); if (!t.trim()) return setPlain(''); try { setPlain(c.dec(t)); } catch (e) { setPlain(''); setBad(e.message); } };
  const pick = (v) => { const c = CODECS.find((x) => x.id === v); setId(v); if (c.enc && plain) encode(plain, c); else if (coded) decode(coded, c); };
  const file = async () => { const [f] = await pickFiles() || []; if (!f) return; if (f.size > 8e6) return toast('檔案超過 8 MB，轉成文字會太長', { tone: 'warn' }); setCoded(`data:${f.type || 'application/octet-stream'};base64,${bytesToBase64(new Uint8Array(await f.arrayBuffer()))}`); setPlain(''); setBad(''); };
  return html`<div class="tb-seg"><${Seg} label="哪一種編碼" value=${id} onChange=${pick} options=${CODECS.map((c) => ({ v: c.id, label: c.name }))} /></div>
    <${Two}><${Pane} title=${id === 'jwt' ? '裡面寫的' : '原本的字'} actions=${html`<${CopyBtn} text=${plain} />`}><${Code} plain=${id !== 'jwt'} readonly=${!codec.enc} rows=${10} value=${plain} onInput=${encode} label="原本的字" placeholder=${codec.enc ? '在這裡打字，右邊就會編好' : '右邊貼上 JWT'} />${id === 'jwt' && html`<p class="tb-hint">只解開來看，沒有驗證簽章是不是真的。</p>`}</${Pane}>
      <${Pane} title="編碼後" actions=${html`${id === 'base64' && html`<${Btn} size="s" kind="plain" icon="file-up" onClick=${file}>從檔案</${Btn}>`}<${CopyBtn} text=${coded} />`}><${Code} rows=${10} value=${coded} onInput=${decode} label="編碼後" placeholder="貼上編碼過的字，左邊就會解開" />${bad && html`<${Bad}>${bad}</${Bad}>`}${guess && guess !== id && !(guess === 'base64' && id === 'base64url') && html`<p class="tb-hint">看起來是${CODECS.find((c) => c.id === guess).name}。<button type="button" onClick=${() => { const c = CODECS.find((x) => x.id === guess); setId(guess); decode(coded, c); }}>用這種解開</button></p>`}</${Pane}></${Two}>`;
}

// ---------- 雜湊 ----------
export function Hash() {
  const [from, setFrom] = useKept('hash.from', 'text'), [text, setText] = useKept('hash.text', ''), [file, setFile] = useState(null), [want, setWant] = useKept('hash.want', ''), [list, setList] = useState([]), [bad, setBad] = useState(''), [busy, setBusy] = useState(false);
  useEffect(() => {
    let on = true; const source = from === 'file' ? file : text; if (!source) { setList([]); return; } setBusy(from === 'file');
    (async () => { try { const bytes = from === 'file' ? new Uint8Array(await file.arrayBuffer()) : new TextEncoder().encode(text), out = []; for (const name of HASHES) { out.push({ name, value: await hashOf(name, bytes) }); if (!on) return; } setList(out); setBad(''); } catch (e) { if (on) setBad(e.message || '這個檔案讀不了，可能太大。'); } finally { if (on) setBusy(false); } })();
    return () => { on = false; };
  }, [from, text, file]);
  const hit = want.trim() && list.find((h) => sameHash(h.value, want));
  return html`<div class="tb-one"><${Seg} label="算什麼" value=${from} onChange=${setFrom} options=${[{ v: 'text', label: '文字' }, { v: 'file', label: '檔案' }]} />
    ${from === 'text' ? html`<${Code} plain rows=${5} value=${text} onInput=${setText} onDrop=${(f) => { setFrom('file'); setFile(f[0]); }} label="文字" placeholder="打字，或把檔案拖進來" />` : html`<${DropZone} icon="file-text" title=${file ? file.name : '選一個檔案'} sub=${file ? sizeText(file.size) : '只在這台裝置上算，不會上傳'} onFiles=${(f) => setFile(f[0])} />`}
    ${bad ? html`<${Bad}>${bad}</${Bad}>` : busy ? html`<p class="tb-hint">算著…</p>` : list.length > 0 && html`<${Values} rows=${list} /><${Field} label="對對看"><${Input} class="tb-mono" value=${want} onInput=${setWant} clear placeholder="貼上網站寫的檢查碼" /></${Field}>${want.trim() && html`<p class=${cx('tb-ok', !hit && 'is-no')}><${Icon} n=${hit ? 'check' : 'x'} />${hit ? `一樣（${hit.name}）` : '跟上面每一個都不一樣，檔案可能沒下載完整或被改過'}</p>`}`}</div>`;
}

// ---------- UUID 與密碼 ----------
const KINDS = [{ v: 'uuid', label: 'UUID' }, { v: 'password', label: '密碼' }, { v: 'short', label: '短代號' }, { v: 'number', label: '數字' }], MIXES = [['lower', '小寫'], ['upper', '大寫'], ['digit', '數字'], ['sign', '符號']];
export function Ids() {
  const [kind, setKind] = useKept('id.kind', 'uuid'), [count, setCount] = useKept('id.count', 5), [seven, setSeven] = useKept('id.seven', false), [length, setLength] = useKept('id.length', 16), [mix, setMix] = useKept('id.mix', ['lower', 'upper', 'digit', 'sign']), [range, setRange] = useKept('id.range', { from: 1, to: 100, unique: true }), [seed, again] = useState(0);
  const made = useMemo(() => { try { const n = kind === 'password' ? Math.min(count, 20) : count; if (kind === 'number') return { list: numbers(Number(range.from) || 0, Number(range.to) || 0, n, range.unique) }; return { list: Array.from({ length: n }, () => (kind === 'uuid' ? (seven ? uuid7(Date.now()) : uuid4()) : kind === 'password' ? password(length, mix) : shortId(length))) }; } catch (e) { return { list: [], error: e.message }; } }, [kind, count, seven, length, mix, range, seed]);
  const bits = strength(length, mix), word = bits < 50 ? '太短，容易被猜到' : bits < 75 ? '一般網站夠用' : '很強';
  return html`<div class="tb-cron"><div class="tb-form"><${Seg} block label="要什麼" value=${kind} onChange=${setKind} options=${KINDS} />
      ${kind === 'uuid' && html`<${Check} on=${seven} onChange=${setSeven} label="照時間排序（v7）" />`}
      ${(kind === 'password' || kind === 'short') && html`<${Field} label=${`長度 ${length}`}><${Slider} label="長度" min=${kind === 'password' ? 8 : 4} max=${kind === 'password' ? 48 : 32} value=${length} onChange=${setLength} /></${Field}>`}
      ${kind === 'password' && html`<div class="tb-checks">${MIXES.map(([k, name]) => html`<${Check} key=${k} on=${mix.includes(k)} label=${name} onChange=${(on) => { const next = on ? [...mix, k] : mix.filter((x) => x !== k); if (next.length) setMix(next); }} />`)}</div><p class="tb-hint">${word}。不會出現 l、1、O、0 這種看不清楚的字。</p>`}
      ${kind === 'number' && html`<div class="cz-form-2"><${Field} label="從"><${Input} inputmode="numeric" value=${String(range.from)} onInput=${(from) => setRange({ ...range, from })} /></${Field}><${Field} label="到"><${Input} inputmode="numeric" value=${String(range.to)} onInput=${(to) => setRange({ ...range, to })} /></${Field}></div><${Check} on=${range.unique} onChange=${(unique) => setRange({ ...range, unique })} label="不要重複" />`}
      <${Field} label="幾個" row><${Stepper} label="幾個" value=${count} min=${1} max=${100} onChange=${setCount} /></${Field}></div>
    <section class="tb-cron-o"><header class="tb-gen"><${Btn} icon="rotate-cw" onClick=${() => again((n) => n + 1)}>換一批</${Btn}><${Btn} kind="plain" icon="copy" disabled=${!made.list.length} onClick=${() => copy(made.list.join('\n'))}>全部複製</${Btn}></header>${made.error ? html`<${Bad}>${made.error}</${Bad}>` : html`<ul class="tb-ids">${made.list.map((x, i) => html`<li key=${i + ':' + x}><button type="button" title="複製" onClick=${() => copy(String(x))}><code>${x}</code><${Icon} n="copy" /></button></li>`)}</ul>`}</section></div>`;
}
