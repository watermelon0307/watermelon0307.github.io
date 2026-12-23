// 章節：一眼看完這支影片講了哪些事，點了就到。可以自己加，也可以從逐字稿分。
import { html, useEffect, useRef, useState } from '../../core/lib.mjs';
import { Btn, EditText, IconBtn, Note, copyText, menu, toast } from '../../core/ui.mjs';
import { store } from '../../core/store.mjs';
import { patch } from './data.mjs';
import { clock, lineAt, spanText } from './logic.mjs';
import { linesOf } from './think.mjs';

const put = (o, fn, label) =>
  store.update(
    o.id,
    (d) => {
      d.chapters = fn(d.chapters || []).sort((a, b) => a.t - b.t);
    },
    { label }
  );
export default function Chapters({ o, deck }) {
  const list = o.chapters || [],
    box = useRef(),
    cur = useRef(-1),
    [busy, setBusy] = useState(false),
    [bad, setBad] = useState(''),
    can = linesOf(o).length > 0;
  useEffect(() => {
    cur.current = -1;
    return deck.t.subscribe((t) => {
      const i = lineAt(list, t);
      if (i === cur.current) return;
      box.current?.children[cur.current]?.classList.remove('is-now');
      cur.current = i;
      box.current?.children[i]?.classList.add('is-now');
    });
  }, [deck, list]);
  const auto = async () => {
    setBusy(true);
    setBad('');
    try {
      const { chapters } = await import('./think.mjs'),
        r = await chapters(o);
      patch(o.id, { chapters: r.chapters, chaptersBy: r.by }, '自動分章');
      toast(`分成 ${r.chapters.length} 章`, { undo: true });
    } catch (e) {
      setBad(e.message);
    }
    setBusy(false);
  };
  const here = () => {
    const t = Math.round(deck.t.peek());
    if (list.some((c) => Math.abs(c.t - t) < 2)) return toast('這裡已經有一章了');
    put(o, (l) => [...l, ...(l.length || t < 3 ? [] : [{ t: 0, title: '開頭' }]), { t, title: '新的一章' }], '加一章');
  };
  const more = (e, i) =>
    menu(e.currentTarget, [
      {
        label: `開始改成現在（${clock(deck.t.peek())}）`,
        icon: 'clock',
        run: () => put(o, (l) => l.map((c, k) => (k === i ? { ...c, t: Math.round(deck.t.peek()) } : c)), '改章節時間')
      },
      {
        label: '重複播這一章',
        icon: 'repeat',
        run: () => {
          deck.setLoop([list[i].t, list[i + 1]?.t ?? deck.dur.peek()]);
          deck.seek(list[i].t, { play: true });
        }
      },
      '-',
      {
        label: '刪掉',
        icon: 'trash',
        danger: true,
        run: () => {
          put(o, (l) => l.filter((_, k) => k !== i), '刪除章節');
          toast('刪掉了', { undo: true });
        }
      }
    ]);
  if (!list.length)
    return html`<div class="mda-panel mda-get"><h2>分成一章一章</h2><p class="mda-lead">${can ? '照講的內容分段，之後直接跳到想看的地方。' : '有逐字稿就能自動分。也可以邊看邊在換話題的地方加一章。'}</p>${bad && html`<${Note} tone="warn">${bad}</${Note}>`}${can && html`<${Btn} kind="primary" size="l" block icon="list-video" busy=${busy} onClick=${auto}>自動分章</${Btn}>`}<${Btn} block icon="plus" onClick=${here}>在這裡加一章</${Btn}></div>`;
  return html`<div class="mda-panel"><header class="mda-top"><small class="mda-by">${list.length} 章${o.chaptersBy ? `，${o.chaptersBy === 'ai' ? '由模型整理' : '照離線規則分的'}` : ''}</small><${IconBtn} n="plus" label="在這裡加一章" size="s" onClick=${here} /><${IconBtn} n="ellipsis" label="章節的更多功能" size="s" onClick=${(
    e
  ) =>
    menu(e.currentTarget, [
      can && { label: '重新分章', icon: 'list-video', run: auto },
      { label: '複製章節（貼到影片說明）', icon: 'copy', run: () => copyText(list.map((c) => `${clock(c.t)} ${c.title}`).join('\n')) },
      '-',
      {
        label: '全部清掉',
        icon: 'trash',
        danger: true,
        run: () => {
          patch(o.id, { chapters: [], chaptersBy: null }, '清掉章節');
          toast('清掉了', { undo: true });
        }
      }
    ])} /></header>${bad && html`<${Note} tone="warn">${bad}</${Note}>`}
    <ol class="mda-chs" ref=${box}>${list.map((c, i) => html`<li key=${c.t + '-' + i}><button type="button" class="mda-t" onClick=${() => deck.seek(c.t, { play: true })}>${clock(c.t)}</button><${EditText} value=${c.title} placeholder="這一章叫什麼" onSave=${(title) => put(o, (l) => l.map((x, k) => (k === i ? { ...x, title } : x)), '改章節名稱')} /><small>${spanText((list[i + 1]?.t ?? (o.duration || deck.dur.peek() || c.t)) - c.t)}</small><${IconBtn} n="ellipsis" label=${`「${c.title}」這一章`} size="s" onClick=${(e) => more(e, i)} /></li>`)}</ol></div>`;
}
