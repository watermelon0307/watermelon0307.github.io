// 寫信：先是一張紙，寫好了再裝信封
import { html, useEffect, useLayoutEffect, useRef, useState } from '../../core/lib.mjs';
import { store } from '../../core/store.mjs';
import { usePane } from '../../core/router.mjs';
import { addDays, addMonths, today, toDate, WEEK } from '../../core/time.mjs';
import { ensureFont } from '../../core/fonts.mjs';
import { usePlace } from '../../ai/context.mjs';
import { Page, Btn, IconBtn, Icon, Seg, Input, Field, Chip, Img, Options, Toggle, sheet, toast, reduced, useSize, cx } from '../../core/ui.mjs';
import { pickPhotos } from '../countdown/photo.mjs';
import { send, tidy } from './letters.mjs';
import { Envelope, FACES, PAPERS, Paper, PaperThumb, STAMPS, Stamp } from './art.mjs';

const EMPTY = { to: 'self', toName: '', fromName: '', state: 'draft', body: '', paper: 'line', face: 'hand', stamp: 'moon', openAt: null, photos: [], capsule: null };
const full = (d) => { const x = toDate(d); return `${x.getFullYear()} 年 ${x.getMonth() + 1} 月 ${x.getDate()} 日，星期${WEEK[x.getDay()]}`; };

// 草稿：第一次動筆才真的建立，免得點進來又離開留下一堆空信
function useDraft(given) {
  const [id, setId] = useState(given || null), saved = id ? store.get(id) : null, ref = useRef(id);
  const set = (x) => { if (ref.current) store.update(ref.current, x, { undo: false }); else { const o = store.create('letter', { ...EMPTY, ...x }, { undo: false }); ref.current = o.id; setId(o.id); } };
  return [{ ...EMPTY, ...saved }, set, ref];
}
// 打字時不要每個字都寫進資料庫；離開畫面、收起分頁前補存
function useText(value, save) {
  const [text, setText] = useState(value), box = useRef({ t: 0, dirty: false }), last = useRef({}); last.current = { text, save };
  const flush = () => { clearTimeout(box.current.t); if (box.current.dirty) { box.current.dirty = false; last.current.save(last.current.text); } };
  useEffect(() => { const hide = () => document.visibilityState === 'hidden' && flush(); document.addEventListener('visibilitychange', hide); return () => { document.removeEventListener('visibilitychange', hide); flush(); }; }, []);
  return [text, (v) => { setText(v); last.current.text = v; box.current.dirty = true; clearTimeout(box.current.t); box.current.t = setTimeout(flush, 500); }, flush];
}
function PaperSheet({ draft, set, ids }) {
  const l = { ...EMPTY, ...(ids.current ? store.get(ids.current) : draft) };
  return html`<div class="cz-form"><${Options} label="信紙" cols=${4} value=${l.paper} onChange=${(paper) => set({ paper })} options=${PAPERS.map((p) => ({ ...p, node: html`<${PaperThumb} id=${p.v} />` }))} /><${Field} label="字"><${Seg} block label="字" value=${l.face} onChange=${(face) => { ensureFont(face); set({ face }); }} options=${FACES} /></${Field}></div>`;
}
function Sheet({ l, set, ids, onDone, pane }) {
  const [text, setText, flush] = useText(l.body, (body) => set({ body })), ta = useRef(null), ref = useRef(null), box = useSize(ref), ready = text.trim() || l.photos.length || l.capsule;
  useEffect(() => { ensureFont(l.face); }, [l.face]);
  // 紙隨著字變長；直書是往左長，高度固定
  useLayoutEffect(() => { const el = ta.current; if (!el || l.paper === 'vert') return; el.style.height = 'auto'; el.style.height = el.scrollHeight + 'px'; }, [text, l.paper, l.face, box.w]);
  const add = async (e) => { try { const ids = await pickPhotos({ multiple: true, at: e.currentTarget }); if (ids.length) set({ photos: [...l.photos, ...ids] }); } catch (e) { toast(e.message, { tone: 'bad' }); } };
  return html`<${Page} title="寫信" back=${() => { flush(); pane.go('#/post'); }} class="po po-w" actions=${html`<${IconBtn} n="image" label="放照片" onClick=${add} /><${IconBtn} n="palette" label="換信紙" onClick=${() => sheet(() => html`<${PaperSheet} draft=${l} set=${set} ids=${ids} />`, { title: '信紙', icon: 'palette', size: 's' })} />`}
    foot=${html`<div class="po-foot"><${Btn} kind="primary" size="l" block icon="mail" disabled=${!ready} onClick=${() => { flush(); onDone(); }}>裝進信封</${Btn}></div>`}>
    <div ref=${ref} class="po-desk"><${Paper} l=${l}>
      ${l.capsule && html`<div class="po-capin"><${Icon} n="notebook-text" /><b>${l.capsule.title}</b><${IconBtn} n="x" size="s" label="不放這則筆記" onClick=${() => set({ capsule: null })} /></div>`}
      <textarea ref=${ta} class="po-text po-ta" aria-label="信的內容" rows="8" placeholder=${l.capsule ? '附上一句話（可以不寫）' : '嗨，'} value=${text} onInput=${(e) => setText(e.target.value)} data-autofocus=${!text || undefined} />
      ${l.photos.length > 0 && html`<div class="po-pics">${l.photos.map((p) => html`<span key=${p}><${Img} id=${p} alt="信裡的照片" /><${IconBtn} n="x" size="s" kind="glass" label="拿掉這張照片" onClick=${() => set({ photos: l.photos.filter((x) => x !== p) })} /></span>`)}</div>`}
    </${Paper}></div></${Page}>`;
}

const WHEN = [['一個月後', 1], ['半年後', 6], ['一年後', 12], ['三年後', 36]];
// 寄出後「拿回來改」留在畫面上多久（毫秒）
const REGRET = 8000;
function Seal({ l, set, ids, onBack, pane }) {
  const T = today(), [date, setDate] = useState(l.openAt && l.openAt.slice(0, 10) > T ? l.openAt.slice(0, 10) : addMonths(T, 12)), [pass, setPass] = useState(''), [hideNote, setHide] = useState(false), [busy, setBusy] = useState(false), [mark, setMark] = useState(false), friend = l.to === 'friend';
  const go = async () => {
    setBusy(true);
    try {
      const { letter, back, settle } = await send(ids.current, { date, pass, hideNote }); setMark(true); await new Promise((r) => setTimeout(r, reduced.value ? 200 : 1100));
      // 「拿回來改」還在畫面上的時候，原本的照片不能清；按鈕收掉之後才清
      try { if (friend) await (await import('./gift.mjs')).handOver(letter); } catch (e) { settle(); throw e; }
      setTimeout(() => { settle(); tidy(); }, REGRET + 600); pane.go('#/post');
      toast(friend ? '信檔做好了，傳給對方吧' : `寄出了，${full(date).split('，')[0]}送到`, { tone: 'ok', ms: REGRET, action: { label: '拿回來改', run: () => { back(); pane.go('#/post/write/' + letter.id); } } });
    } catch (e) { setBusy(false); setMark(false); toast(e.message, { tone: 'bad' }); }
  };
  return html`<${Page} title="裝信封" back=${onBack} class="po po-s"><div class="po-sealing">
    <div class="po-stage"><${Envelope} l=${{ ...l, openAt: date }} mark=${mark && T} fresh /></div>
    <form class="cz-form" onSubmit=${(e) => { e.preventDefault(); go(); }}>
      <${Seg} block label="寄給誰" value=${l.to} onChange=${(to) => set({ to })} options=${[{ v: 'self', label: '未來的自己', icon: 'user' }, { v: 'friend', label: '朋友', icon: 'users' }]} />
      ${friend && html`<div class="cz-form-2"><${Field} label="對方的名字"><${Input} value=${l.toName} onInput=${(toName) => set({ toName })} placeholder="寫在信封上" maxlength="20" /></${Field}><${Field} label="你的名字"><${Input} value=${l.fromName} onInput=${(fromName) => set({ fromName })} placeholder="寫在信封上" maxlength="20" /></${Field}></div>`}
      <${Field} label=${friend ? '哪一天打得開' : '哪一天送到'} hint=${full(date)}><div class="po-when"><div class="cz-chips">${WHEN.map(([name, m]) => html`<${Chip} key=${name} on=${date === addMonths(T, m)} onClick=${() => setDate(addMonths(T, m))}>${name}</${Chip}>`)}</div><${Input} type="date" aria-label="日期" value=${date} min=${addDays(T, 1)} max="2200-12-31" onInput=${(v) => v && setDate(v)} /></div></${Field}>
      <${Field} label="郵票"><div class="po-stamps" role="group" aria-label="郵票">${STAMPS.map((s) => html`<button type="button" key=${s.id} aria-label=${s.name} aria-pressed=${l.stamp === s.id} class=${cx(l.stamp === s.id && 'is-on')} onClick=${() => set({ stamp: s.id })}><${Stamp} id=${s.id} /></button>`)}</div></${Field}>
      ${friend && html`<${Field} label="通關密語（可以不寫）" hint="時間鎖看的是對方裝置上的日期，擋不住刻意破解。加一句密語、另外告訴對方，就真的要有那句話才解得開。"><${Input} value=${pass} onInput=${setPass} placeholder="只有你們知道的一句話" autocomplete="off" /></${Field}>`}
      ${l.capsule?.from && html`<${Field} row label="原本的筆記移到垃圾桶" hint="到那天才再看到它"><${Toggle} label="原本的筆記移到垃圾桶" on=${hideNote} onChange=${setHide} /></${Field}>`}
      ${!friend && html`<p class="po-say">寄出後內容會加密，那天之前在這裡拆不開，搜尋和芝芝也讀不到。忘了也不會不見，到那天早上會提醒你來拆。</p>`}
      <${Btn} kind="primary" size="l" block type="submit" icon="stamp" busy=${busy}>${friend ? '蓋郵戳，做成信檔' : '蓋郵戳，寄出'}</${Btn}>
    </form></div></${Page}>`;
}
export function Write({ id }) {
  const pane = usePane(), [l, set, ids] = useDraft(id), [step, setStep] = useState('paper'), props = { l, set, ids, pane };
  usePlace({ title: '正在寫一封信', ids: ids.current ? [ids.current] : [], text: () => l.body });
  if (l.state !== 'draft' && step === 'paper') return html`<${Page} title="寫信" back><p class="po-say">這封信已經寄出了。</p></${Page}>`;
  return step === 'paper' ? html`<${Sheet} ...${props} onDone=${() => setStep('seal')} />` : html`<${Seal} ...${props} onBack=${() => setStep('paper')} />`;
}
