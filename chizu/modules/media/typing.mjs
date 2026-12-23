// 自己聽打、邊播邊聽寫：沒有語音模型也能做出逐字稿。
// 聽打的節奏：播一小段 → 一打字就自動暫停 → 按 Enter 記下這一句，退一點點接著播。
import { html, useEffect, useRef, useState } from '../../core/lib.mjs';
import { Area, Btn, Icon, IconBtn, Kbd, Note, Seg, Toggle, isTouch, popover, toast } from '../../core/ui.mjs';
import { settings } from '../../core/settings.mjs';
import { store } from '../../core/store.mjs';
import { nowISO } from '../../core/time.mjs';
import { clock, tidy } from './logic.mjs';

const add = (id, x, by) =>
  store.update(
    id,
    (d) => {
      d.transcript = tidy([...(d.transcript || []), x], d.duration);
      d.transcriptFrom = d.transcriptFrom || { by, at: nowISO() };
    },
    { label: '加一句逐字稿' }
  );

export default function Typing({ o, deck, onDone }) {
  const [v, set] = useState(''),
    [from, setFrom] = useState(() => deck.t.peek()),
    box = useRef(),
    rewind = settings.get('media.rewind', 2),
    stopOnType = settings.get('media.typeStop', true),
    lines = (o.transcript || []).slice(-4),
    t = deck.t.value;
  useEffect(() => {
    if (!isTouch.peek()) box.current?.focus();
  }, []);
  const mark = () => setFrom(deck.t.peek()),
    type = (x) => {
      if (stopOnType && x.length > v.length && deck.playing.peek()) deck.pause();
      set(x);
    };
  const enter = () => {
    const text = v.trim(),
      now = deck.t.peek();
    if (text) {
      const start = Math.min(from, now);
      add(o.id, { t: start, end: Math.max(now, start + 0.8), text }, 'hand');
    }
    set('');
    setFrom(now);
    if (text && rewind) deck.seek(Math.max(0, now - Math.min(rewind, 1)));
    deck.play();
  };
  const keys = (e) => {
    if (e.isComposing) return;
    if (e.key === 'Enter' && !e.shiftKey) {
      e.preventDefault();
      enter();
    } else if (e.key === ' ' && !v) {
      e.preventDefault();
      mark(); // 還沒打字時空白鍵沒別的用處，拿來打點最順手
    } else if (e.key === 'Tab') {
      e.preventDefault();
      deck.toggle();
    } else if (e.key === 'Escape') {
      e.preventDefault();
      if (rewind) deck.nudge(-rewind || -2);
      deck.play();
    } else if (e.altKey && ['ArrowLeft', 'ArrowRight'].includes(e.key)) {
      e.preventDefault();
      deck.nudge(e.key === 'ArrowLeft' ? -2 : 2);
    }
  };
  const setup = (e) =>
    popover(
      e,
      () =>
        html`<div class="mda-form"><label class="mda-set"><span>打字時自動暫停</span><${Toggle} on=${settings.get('media.typeStop', true)} onChange=${(x) => settings.set('media.typeStop', x)} label="打字時自動暫停" /></label><div class="mda-set"><span>重聽時退幾秒</span><${Seg} size="s" value=${String(settings.get('media.rewind', 2))} onChange=${(x) => settings.set('media.rewind', +x)} label="退幾秒" options=${['1', '2', '3', '5'].map((x) => ({ v: x, label: x }))} /></div></div>`,
      { width: 300 }
    );
  return html`<div class="mda-panel mda-type"><header class="mda-top"><b>自己聽打</b><span class="mda-gap" /><${IconBtn} n="sliders-horizontal" label="聽打設定" size="s" onClick=${setup} /><${Btn} size="s" onClick=${onDone}>打完了</${Btn}></header>
    <ol class="mda-lines is-past">${lines.map((x) => html`<li key=${x.t}><button type="button" class="mda-line" onClick=${() => deck.seek(x.t, { play: true })}><time>${clock(x.t)}</time><span>${x.text}</span></button></li>`)}</ol>
    <div class="mda-typing"><time><button type="button" title="這一句從現在開始" aria-label=${`開頭 ${clock(from)}，按一下改成現在`} onClick=${mark}>${clock(from)}</button><${Icon} n="arrow-right" />${clock(t)}</time><${Area} areaRef=${box} value=${v} onInput=${type} onKeyDown=${keys} rows=${3} max=${240} placeholder="聽到什麼就打什麼" aria-label="這一句" /></div>
    <div class="mda-typing-act"><${Btn} icon="rotate-ccw" onClick=${() => {
      deck.nudge(-rewind);
      deck.play();
    }}>重聽 ${rewind} 秒</${Btn}><${Btn} kind="primary" onClick=${enter}>${v.trim() ? '記下這一句' : '跳過，接著播'}</${Btn}></div>
    ${!isTouch.value && html`<p class="mda-hint mda-kb"><${Kbd}>Enter</${Kbd}>記下<${Kbd}>空白</${Kbd}>從這裡開始<${Kbd}>Tab</${Kbd}>播放、暫停<${Kbd}>Esc</${Kbd}>重聽</p>`}</div>`;
}

/** 邊播邊聽寫。how：'listen' 用麥克風聽喇叭；'device' 直接把聲音交給裝置 */
export function Listening({ o, deck, how, onDone }) {
  const [draft, setDraft] = useState(''),
    [bad, setBad] = useState(''),
    [on, setOn] = useState(false),
    job = useRef(null),
    from = useRef(0),
    lang = settings.get('voice.lang', 'zh-TW'),
    lines = (o.transcript || []).slice(-5);
  const stop = () => {
    job.current?.stop();
    job.current = null;
    setOn(false);
    deck.pause();
  };
  useEffect(() => stop, []);
  const start = async () => {
    setBad('');
    try {
      if (how === 'device') {
        const { hearHere } = await import('./jobs.mjs');
        job.current = await hearHere(deck, { lang, onDraft: setDraft, onLine: (x) => add(o.id, x, 'device') });
      } else {
        const { listen } = await import('../../core/speech.mjs');
        let used = 0;
        from.current = deck.t.peek();
        const h = await listen({
          lang,
          continuous: true,
          who: 'media',
          onText: (all, fixed) => {
            const s = all.slice(used).trim();
            if (!fixed) return setDraft(s);
            used = all.length;
            setDraft('');
            if (s) add(o.id, { t: from.current, end: deck.t.peek(), text: s }, 'listen');
            from.current = deck.t.peek();
          }
        });
        h.done.catch((e) => {
          setBad(e.message);
          setOn(false);
        });
        job.current = h;
        deck.play();
      }
      setOn(true);
      toast('開始聽寫');
    } catch (e) {
      setBad(e.message);
    }
  };
  return html`<div class="mda-panel mda-type"><header class="mda-top"><b>${how === 'device' ? '用這台裝置辨識' : '播放時聽寫'}</b><span class="mda-gap" /><${Btn} size="s" onClick=${() => {
    stop();
    onDone();
  }}>好了</${Btn}></header>
    ${!on && html`<p class="mda-hint">${how === 'device' ? '聲音直接在這台裝置上辨識，不會送出去。從現在的位置開始，照正常速度播一次。' : '用喇叭播放，麥克風在旁邊聽。戴著耳機會聽不到；有音樂、好幾個人同時說話時，錯字會比較多。'}</p>`}
    <ol class="mda-lines is-past">${lines.map((x) => html`<li key=${x.t}><button type="button" class="mda-line" onClick=${() => deck.seek(x.t)}><time>${clock(x.t)}</time><span>${x.text}</span></button></li>`)}${draft && html`<li class="is-draft"><div class="mda-line"><time>${clock(from.current)}</time><span>${draft}</span></div></li>`}</ol>${bad && html`<${Note} tone="warn">${bad}</${Note}>`}
    <${Btn} kind="primary" size="l" block icon=${on ? 'square' : 'mic'} onClick=${on ? stop : start}>${on ? '停下來' : `從 ${clock(deck.t.value)} 開始`}</${Btn}></div>`;
}
