// 正規表示式：上面寫樣式，左邊的字馬上標出配到的地方；右邊看結果、取代、白話解釋。跑太久會自動停（在 Worker 裡跑）。
import { html, useState, useEffect, useMemo, useRef } from '../../../core/lib.mjs';
import { Btn, IconBtn, Icon, Seg, Input, Chip, menu, useDebounced, cx } from '../../../core/ui.mjs';
import { runRegex, replaceRegex, FLAG_HELP } from '../../../calc/regex.mjs';
import { Two, Pane, Code, CopyBtn, Bad, useKept } from '../parts.mjs';
import { COMMON, explainRegex } from '../logic/regex.mjs';

const FLAGS = [['g', '全部找出來'], ['i', '不分大小寫'], ['m', '每一行分開看'], ['s', '. 也包含換行'], ['u', '完整 Unicode']];
/** 把配到的地方標色；配到的太多只標前面 2000 個，畫面才不會卡 */
function Marked({ text, matches }) {
  const out = []; let at = 0; matches.slice(0, 2000).forEach((m, i) => { if (m.index < at) return; if (m.index > at) out.push(text.slice(at, m.index)); out.push(html`<mark key=${i} class=${i % 2 ? 'is-b' : ''}>${m.text || '\u200b'}</mark>`); at = m.end; }); out.push(text.slice(at) + '\n'); return out;
}
export function Regex() {
  const [pattern, setPattern] = useKept('regex.pattern', COMMON[0].pattern), [flags, setFlags] = useKept('regex.flags', 'gi'), [text, setText] = useKept('regex.text', COMMON[0].sample + '\n客服信箱 service@chizu.example，週一到週五回覆。'), [to, setTo] = useKept('regex.to', ''), [tab, setTab] = useKept('regex.tab', 'matches');
  const [found, setFound] = useState({ ok: true, matches: [] }), [swapped, setSwapped] = useState(null), turn = useRef(0), [n, setN] = useState(60);
  const run = useDebounced(async () => {
    const mine = ++turn.current; if (!pattern) { setFound({ ok: true, matches: [] }); return setSwapped(null); }
    const r = await runRegex(pattern, flags, text, { timeout: 1000 }); if (mine !== turn.current) return; setFound(r); setN(60);
    const s = r.ok && tab === 'replace' ? await replaceRegex(pattern, flags, text, to) : null; if (mine === turn.current) setSwapped(s);
  }, 140); useEffect(() => { run(); }, [pattern, flags, text, to, tab]); useEffect(() => () => { turn.current++; }, []);
  const why = useMemo(() => { if (!pattern) return []; try { return explainRegex(pattern, flags); } catch (e) { return { error: e.message }; } }, [pattern, flags]), matches = found.matches || [], back = useRef();
  const common = (e) => menu(e, COMMON.map((c) => ({ label: c.name, hint: c.pattern.length > 22 ? c.pattern.slice(0, 22) + '…' : c.pattern, run: () => { setPattern(c.pattern); setFlags(c.flags); if (!text.trim() || COMMON.some((x) => text.startsWith(x.sample))) setText(c.sample); } })), { title: '常用的樣式' });
  const toggle = (f) => setFlags(flags.includes(f) ? flags.replace(f, '') : flags + f);
  return html`<div class="tb-re"><div class="tb-re-p"><b>/</b><input class="tb-mono" value=${pattern} onInput=${(e) => setPattern(e.target.value)} aria-label="正規表示式" placeholder="例如 \\d+" spellcheck="false" autocapitalize="off" autocomplete="off" autocorrect="off" /><b>/${flags}</b><${Btn} size="s" onClick=${common} iconEnd="chevron-down">常用</${Btn}></div>
      <div class="tb-flags">${FLAGS.map(([f, name]) => html`<${Chip} key=${f} on=${flags.includes(f)} onClick=${() => toggle(f)}>${name}</${Chip}>`)}</div>
      ${!found.ok ? html`<${Bad}>${found.error}</${Bad}>` : found.warning && html`<p class="tb-hint"><${Icon} n="triangle-alert" /> ${found.warning}</p>`}
      <${Two}><${Pane} title="拿這段字來試"><div class="tb-hl"><div ref=${back} aria-hidden="true"><${Marked} text=${text} matches=${found.ok ? matches : []} /></div><textarea value=${text} rows=${12} spellcheck="false" aria-label="測試文字" placeholder="貼上要找的文字" onInput=${(e) => setText(e.target.value)} onScroll=${(e) => { back.current.scrollTop = e.target.scrollTop; }} /></div></${Pane}>
        <${Pane} title=${html`<${Seg} size="s" label="看什麼" value=${tab} onChange=${setTab} options=${[{ v: 'matches', label: '配到的', count: found.ok ? found.count ?? matches.length : 0 }, { v: 'replace', label: '取代' }, { v: 'why', label: '白話解釋' }]} />`} actions=${tab === 'replace' ? html`<${CopyBtn} text=${swapped?.ok ? swapped.text : ''} />` : tab === 'matches' && html`<${CopyBtn} text=${matches.map((m) => m.text).join('\n')} label="全部複製" />`}>
          ${tab === 'matches' && (matches.length ? html`<ol class="tb-found">${matches.slice(0, n).map((m, i) => html`<li key=${i}><small>${i + 1}</small><div><code>${m.text || '（空的）'}</code>${m.groups?.length > 0 && html`<dl>${m.groups.map((g, k) => html`<div key=${k}><dt>${g.name ? `${k + 1} ${g.name}` : `第 ${k + 1} 組`}</dt><dd>${g.text ?? '—'}</dd></div>`)}</dl>`}</div></li>`)}</ol>${matches.length > n && html`<${Btn} size="s" kind="plain" onClick=${() => setN(n + 200)}>還有 ${matches.length - n} 個</${Btn}>`}` : html`<p class="tb-hint">${found.ok ? '沒有配到。' : '先把樣式改對。'}</p>`)}
          ${tab === 'replace' && html`<${Input} class="tb-mono" value=${to} onInput=${setTo} placeholder="換成什麼，$1 是第 1 組" aria-label="換成" /><${Code} readonly plain rows=${9} value=${swapped?.ok ? swapped.text : ''} label="取代後" placeholder=${swapped?.error || '結果會在這裡'} />`}
          ${tab === 'why' && (why.error ? html`<${Bad}>${why.error}</${Bad}>` : html`<ul class="tb-why">${why.map((w, i) => html`<li key=${i} style=${{ '--d': w.depth }}><code>${w.part}</code><span>${w.text}</span></li>`)}</ul>`)}</${Pane}></${Two}></div>`;
}
