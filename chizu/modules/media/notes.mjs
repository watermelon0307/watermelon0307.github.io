// 邊看邊記：每一條都帶著時間，點了跳回去；可以附上那一刻的畫面。
import { html, useEffect, useRef, useState } from '../../core/lib.mjs';
import { Area, Btn, IconBtn, Img, Toggle, lightbox, menu, toast, isPhone, cx } from '../../core/ui.mjs';
import { blobs } from '../../core/blobs.mjs';
import { settings } from '../../core/settings.mjs';
import { addMark, dropMark, editMark, patch } from './data.mjs';
import { clock, lineAt } from './logic.mjs';

const keyOf = (m, i) => m.id || String(i);
/** 截下現在這一格 → 存好的圖片 id */
export async function shoot(o, deck) {
  const { snap, toBlob } = await import('./engine/video.mjs'),
    c = snap(deck.el, 1920),
    t = deck.el.currentTime;
  return { t, image: await blobs.put(await toBlob(c, 'image/jpeg', 0.9), { name: `${o.title} ${clock(t).replace(/:/g, '-')}.jpg` }) };
}

export default function Notes({ o, deck, api }) {
  const marks = o.marks || [],
    [v, set] = useState(''),
    [img, setImg] = useState(null),
    [edit, setEdit] = useState(null),
    at = useRef(null),
    box = useRef(),
    list = useRef(),
    cur = useRef(-1),
    pause = settings.get('media.notePause', false),
    video = deck.kind === 'file' && o.mediaType !== 'audio',
    free = deck.kind === 'file' || deck.knows,
    t = at.current ?? deck.t.value;
  // 想到要記的那一刻就是開始打字的那一刻，不是按下送出的時候
  const type = (x) => {
      if (!v && x && at.current === null) {
        at.current = deck.t.peek();
        if (pause) deck.pause();
      }
      if (!x && !img) at.current = null;
      set(x);
    },
    clear = () => {
      set('');
      setImg(null);
      at.current = null;
    };
  const save = () => {
    const text = v.trim();
    if (!text && !img) return;
    const m = addMark(o.id, { t: at.current ?? deck.t.peek(), text, image: img });
    clear();
    if (pause) deck.play();
    requestAnimationFrame(() => list.current?.querySelector(`[data-id="${m.id}"]`)?.scrollIntoView({ block: 'nearest', behavior: 'smooth' }));
  };
  const shot = async () => {
    try {
      const s = await shoot(o, deck);
      at.current = s.t;
      setImg(s.image);
      box.current?.focus();
    } catch (e) {
      toast(e.message || '這個畫面抓不下來', { tone: 'bad' });
    }
  };
  if (api)
    api.current = {
      focus: () => {
        at.current = deck.t.peek();
        box.current?.focus();
      },
      shot
    };
  useEffect(
    () =>
      deck.t.subscribe((x) => {
        const i = lineAt(marks, x);
        if (i === cur.current) return;
        list.current?.children[cur.current]?.classList.remove('is-now');
        cur.current = i;
        list.current?.children[i]?.classList.add('is-now');
      }),
    [deck, marks]
  );
  const more = (e, m, k) =>
    menu(e.currentTarget, [
      { label: '改', icon: 'pencil', run: () => setEdit(k) },
      { label: `時間改成現在（${clock(deck.t.peek())}）`, icon: 'clock', run: () => editMark(o.id, k, { t: Math.round(deck.t.peek() * 10) / 10 }) },
      m.image && { label: '拿掉圖片', icon: 'image-off', run: () => editMark(o.id, k, { image: null }) },
      '-',
      {
        label: '刪掉',
        icon: 'trash',
        danger: true,
        run: () => {
          dropMark(o.id, k);
          toast('刪掉了', { undo: true });
        }
      }
    ]);
  return html`<div class="mda-panel mda-notes">${!marks.length && html`<p class="mda-empty">想到什麼就打在下面。<br />每一條都會記住影片播到哪裡，之後點時間就回得去。</p>`}
    <ol ref=${list}>${marks.map((m, i) => {
      const k = keyOf(m, i);
      return html`<li key=${k} data-id=${k}><button type="button" class="mda-t" onClick=${() => deck.seek(m.t, { play: true })}>${clock(m.t)}</button><div>${
        edit === k
          ? html`<${Area} value=${m.text} auto rows=${2} max=${300} onInput=${(x) => editMark(o.id, k, { text: x })} onBlur=${() => setEdit(null)} onKeyDown=${(
              e
            ) => {
              if ((e.key === 'Enter' && !e.shiftKey && !e.isComposing) || e.key === 'Escape') {
                e.preventDefault();
                e.stopPropagation();
                setEdit(null);
              }
            }} aria-label="改筆記" />`
          : m.text && html`<p onDblClick=${() => setEdit(k)}>${m.text}</p>`
      }${
        m.image &&
        html`<button type="button" class="mda-shot" aria-label="放大看" onClick=${() =>
          lightbox(
            marks.filter((x) => x.image).map((x) => ({ blobId: x.image, caption: `${clock(x.t)} ${x.text || ''}` })),
            marks.filter((x) => x.image).indexOf(m)
          )}><${Img} id=${m.image} alt=${m.text || '截下的畫面'} /></button>`
      }</div><${IconBtn} n="ellipsis" label="這一條" size="s" onClick=${(e) => more(e, m, k)} /></li>`;
    })}</ol>
    <footer class=${cx('mda-write', (v || img) && 'is-on')}>${
      img &&
      html`<div class="mda-draft"><${Img} id=${img} alt="截下的畫面" /><${IconBtn} n="x" label="不要這張" size="s" onClick=${() => {
        setImg(null);
        if (!v) at.current = null;
      }} /></div>`
    }<div><span class="mda-t">${free ? clock(t) : '筆記'}</span><${Area} areaRef=${box} value=${v} onInput=${type} rows=${1} max=${160} placeholder="記下這一刻" aria-label="筆記" onKeyDown=${(
      e
    ) => {
      if (e.key === 'Enter' && !e.shiftKey && !e.isComposing && !isPhone.peek()) {
        e.preventDefault();
        save();
      }
      if (e.key === 'Escape') {
        e.stopPropagation();
        box.current.blur();
      }
    }} />${video && html`<${IconBtn} n="camera" label="截下這一格" onClick=${shot} />`}<${Btn} kind="primary" onClick=${save} disabled=${!v.trim() && !img}>記下</${Btn}></div>
      ${free && html`<label class="mda-set"><span>打字時暫停播放</span><${Toggle} on=${pause} onChange=${(x) => settings.set('media.notePause', x)} label="打字時暫停播放" /></label>`}</footer></div>`;
}
export const setNote = (o, note) => patch(o.id, { note }, '改說明', { merge: 'media-note-' + o.id });
