// 逐句清單：原文在左、譯文在右。選到的那一句直接改，其他的只是文字，幾千句也不會卡。
import { html, effect, useEffect, useLayoutEffect, useMemo, useRef, useState } from '../../core/lib.mjs';
import { Btn, Icon, IconBtn, Input, cx } from '../../core/ui.mjs';
import { activeAt } from './draw.mjs';
import { cueTime, readTime } from './formats.mjs';
import { measure, split } from './check.mjs';

const round = (x) => (x < 10 ? x.toFixed(1) : Math.round(x));
export function CueList({ deck, items, sel, issues, two, wide, focus, onSel, onEdit, put, onAdd, onFix, onNext }) {
  const box = useRef(),
    [only, setOnly] = useState(false),
    bad = useMemo(() => issues.reduce((n, l) => n + (l.length ? 1 : 0), 0), [issues]),
    [now, setNow] = useState(null);
  useEffect(() => {
    if (!bad) setOnly(false);
  }, [bad]);
  useEffect(
    () =>
      effect(() => {
        const x = activeAt(items, deck.t.value + 0.001)[0];
        setNow(x?.id || null);
        if (x && deck.playing.peek() && !box.current?.contains(document.activeElement?.closest?.('textarea'))) onSel(x.id);
      }),
    [items, deck]
  );
  useLayoutEffect(() => {
    const el = box.current?.querySelector(`[data-id="${sel}"]`),
      scroll = el?.closest('.sbt-side');
    if (!el) return;
    const host = scroll && getComputedStyle(scroll).overflowY !== 'visible' ? scroll : null;
    if (!host) {
      const see = () => el.scrollIntoView({ block: 'nearest' });
      see();
      const r = requestAnimationFrame(see);
      return () => cancelAnimationFrame(r);
    }
    const a = el.getBoundingClientRect(),
      b = host.getBoundingClientRect();
    if (a.top < b.top + 56 || a.bottom > b.bottom - 20) host.scrollTop += a.top - b.top - b.height * 0.32;
  }, [sel]);
  if (focus)
    focus.current = (id) => {
      const el = box.current?.querySelector(`[data-id="${id}"] textarea`);
      el?.focus();
      el?.setSelectionRange(el.value.length, el.value.length);
    };
  const shown = only ? items.filter((_, i) => issues[i].length) : items,
    index = useMemo(() => new Map(items.map((x, i) => [x.id, i])), [items]);
  // 沒變的那幾句交回同一個元素，畫面就不用重算；播放時每換一句才不會頓
  const pick = useRef(),
    kept = useRef(new WeakMap());
  pick.current = onSel;
  const line = (x, bad, live) => {
    const key = `${live}|${two}|${bad.length && bad[0].label}`,
      k = kept.current.get(x);
    if (k?.key === key) return k.row;
    const row = html`<li key=${x.id} data-id=${x.id} class=${cx(live && 'is-now')}><button type="button" class="sbt-row" onClick=${() => pick.current(x.id, true)}><time>${cueTime(x.t, 1)}</time><span class=${cx(!x.text && 'is-empty')}>${x.text || '沒有字'}</span>${two && html`<span class=${cx('sbt-tr', !x.tr && 'is-empty')}>${x.tr || '還沒翻'}</span>`}${bad.length > 0 && html`<em title=${bad.map((s) => s.label).join('、')}><${Icon} n="circle-alert" /></em>`}</button></li>`;
    kept.current.set(x, { key, row });
    return row;
  };
  return html`<div class="sbt-cues" ref=${box}><div class="sbt-top"><span>${items.length} 句</span>${bad > 0 && html`<button type="button" class=${cx('sbt-bad', only && 'is-on')} aria-pressed=${only} onClick=${() => setOnly(!only)}>${bad} 句要看一下</button><${Btn} size="s" kind="plain" onClick=${onFix}>自動處理</${Btn}>`}<span class="mda-gap" /></div>
    ${
      items.length
        ? html`<ol class=${cx(two && wide && 'is-two')}>${shown.map((x) => {
            const i = index.get(x.id),
              on = x.id === sel;
            return on
              ? html`<li key=${x.id} data-id=${x.id} class=${cx('is-on', now === x.id && 'is-now')}><${Edit} x=${x} i=${i} two=${two} issues=${issues[i]} onEdit=${onEdit} onNext=${onNext} onSplit=${(
                  char
                ) => {
                  const next = split(items, i, { char });
                  put(next, '分割');
                  onSel(next[i + 1].id);
                  setTimeout(() => focus.current?.(next[i + 1].id), 40);
                }} /></li>`
              : line(x, issues[i], now === x.id);
          })}</ol>`
        : html`<p class="mda-empty">還沒有字幕。播到有人說話的地方，按「加一句」。</p>`
    }
    ${!only && html`<${Btn} kind="plain" icon="plus" block onClick=${() => onAdd(items.at(-1)?.end + 0.1 || 0)}>加一句</${Btn}>`}</div>`;
}
/** 選到的那一句。打字時每一下都存，但復原算同一步 */
function Edit({ x, i, two, issues, onEdit, onNext, onSplit }) {
  const time = (k) => (v) => {
      const s = readTime(v);
      if (s === null || s < 0 || (k === 'end' && s <= x.t) || (k === 't' && s >= x.end)) return false;
      onEdit(x.id, { [k]: Math.round(s * 1000) / 1000 }, '改時間');
      return true;
    },
    type = (k) => (e) => onEdit(x.id, { [k]: e.currentTarget.value }, k === 'tr' ? '改譯文' : '改字幕', { merge: `cue${x.id}${k}` }),
    key = (e) => {
      if (e.key !== 'Enter' || e.isComposing) return;
      if (e.ctrlKey || e.metaKey) {
        e.preventDefault();
        return onSplit(e.currentTarget.selectionStart);
      }
      if (!e.shiftKey) {
        e.preventDefault();
        onNext();
        requestAnimationFrame(() => document.querySelector('.sbt-cues .is-on textarea')?.focus());
      }
    };
  const m = measure(x),
    t = two && x.tr ? measure(x, x.tr) : null;
  return html`<div class="sbt-edit"><div class="sbt-time"><small>${i + 1}</small><${Clock} v=${x.t} label="開始" onSave=${time('t')} /><span>到</span><${Clock} v=${x.end} label="結束" onSave=${time('end')} /><small>${(x.end - x.t).toFixed(1)} 秒</small></div>
    <div class="sbt-text"><${Grow} value=${x.text} label="原文" placeholder="這一句說了什麼" onInput=${type('text')} onKeyDown=${key} m=${m} />${two && html`<${Grow} value=${x.tr || ''} label="譯文" placeholder="譯文" onInput=${type('tr')} onKeyDown=${key} m=${t} />`}</div>${issues.length > 0 && html`<p class="sbt-why">${issues.map((s) => s.label).join('　')}</p>`}</div>`;
}
function Grow({ value, label, placeholder, m, ...p }) {
  const r = useRef();
  useLayoutEffect(() => {
    const el = r.current;
    el.style.height = 'auto';
    el.style.height = el.scrollHeight + 2 + 'px';
  }, [value]);
  return html`<div class="sbt-grow"><textarea ref=${r} rows="1" value=${value} aria-label=${label} placeholder=${placeholder} enterkeyhint="next" ...${p} />${m && value && html`<small><span class=${m.line > m.max ? 'is-much' : ''}>一行 ${m.line} 字</span><span class=${m.cps > m.maxCps * 1.05 ? 'is-much' : ''}>每秒 ${round(m.cps)} 字</span></small>`}</div>`;
}
function Clock({ v, label, onSave }) {
  const show = cueTime(v, 2),
    [s, set] = useState(null);
  const done = () => {
    if (s !== null && s !== show) onSave(s);
    set(null);
  };
  return html`<input class="sbt-clock" value=${s ?? show} aria-label=${label} inputmode="decimal" onFocus=${(e) => {
    set(show);
    const el = e.currentTarget;
    requestAnimationFrame(() => el.select());
  }} onInput=${(e) => set(e.currentTarget.value)} onBlur=${done} onKeyDown=${(e) => {
    if (e.key === 'Enter') e.currentTarget.blur();
    if (e.key === 'Escape') {
      set(show);
      requestAnimationFrame(() => e.currentTarget?.blur());
    }
  }} />`;
}
