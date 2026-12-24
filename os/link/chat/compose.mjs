// 輸入列多出來的：按住送出鍵（不提醒對方、定時傳送、存成常用回覆）、打 @ 選人、常用回覆、跟著帳號走的草稿。
import { h, icon, avatar, empty, iconBtn, live, name, time } from '../../social/kit.mjs';
import { prefs, rpc, uuid } from '../../social/net.mjs';
import { writeLater } from '../../social/schedule.mjs';
import { askWhen } from '../../social/when.mjs';
import { registerMenu } from '../../context-menu.js';

const LINES = 40, LINE = 200;   // 常用回覆：整份跟著帳號走，要放得進一份設定裡
export default function (X, K) {
  const { S, float } = { S: X.S, float: K.float }, here = (C) => S.chat === C, on = (C) => !!C?.ch?.on && !!C.dom?.inp?.isConnected;
  const type = (C, text) => { const i = C.dom.inp; i.value = text; i.dispatchEvent(new Event('input', { bubbles: true })); };

  // ---------- 按住送出鍵 ----------
  let hush = false;
  registerMenu('.lk-send', () => ({ present: (b) => {
    const C = S.chat, text = C?.dom?.inp.value.trim(); if (!on(C) || !text || b.closest('.gr-hold')) return;
    float.menu(b, [!C.toGuest && { icon: 'bell-off', label: '不提醒對方', run: () => { hush = true; try { X.call('send'); } finally { hush = false; } } },
      !C.toGuest && { icon: 'clock', label: '定時傳送', run: () => later(C).catch(X.fail) }, { icon: 'text-quote', label: '存成常用回覆', run: () => keep(text) }]);
  } }));
  X.before((C, out) => { if (hush) out.meta.silent = true; const who = named(C, out.text); if (who.length && !out.meta.to_guest) out.meta.mentions = who; queueMicrotask(() => { if (here(C) && !C.dom?.inp?.value) sync(C, ''); }); });

  // ---------- 定時傳送 ----------
  const set = (C, r) => {
    if (here(C)) { C.ch.later = (C.ch.later || 0) + 1; K.rows(); } K.due.soon();
    float.toast(C.ch.cron === false ? time.at(r.due) + ' 打開 WARMTH 時送出' : time.at(r.due) + ' 送出', { action: { label: '看全部', run: () => K.open('schedule', { room: C.id }) } });
  };
  const extra = (C, text) => { const meta = {}, id = C.reply || C.ch.quote?.id, who = named(C, text); if (id) meta.reply = id; if (who.length) meta.mentions = who; return meta; };
  const clear = (C) => { if (!here(C)) return; type(C, ''); X.call('cancel-reply'); };
  /** 打好的字挑個時間就好 */
  async function later(C) {
    const text = C.dom.inp.value.trim(), due = await askWhen(float, { title: '什麼時候送出', say: (t) => time.at(t) + ' 送出' }); if (!due || !here(C)) return;
    const r = await rpc('later_put', { p_id: uuid(), p_room: C.id, p_body: text, p_due: new Date(due).toISOString(), p_meta: extra(C, text) }); if (here(C) && C.dom.inp.value.trim() === text) clear(C); set(C, r);
  }
  X.tool({ id: 'ch-later', label: '定時傳送', icon: 'clock', show: (i, C) => C?.ch?.on, run: async (b, C) => {
    const text = C.dom.inp.value.trim(), r = await writeLater(float, { room: C.id, name: X.chatTitle(), body: text, meta: text ? extra(C, text) : {} }).catch(X.fail); if (!r) return; if (text && here(C) && C.dom.inp.value.trim() === text) clear(C); set(C, r);
  } });

  // ---------- 常用回覆 ----------
  const lines = () => { const l = prefs.peek('templates', []); return Array.isArray(l) ? l.filter((x) => typeof x === 'string' && x) : []; };
  function keep(text) {
    const l = lines(), t = text.slice(0, LINE); if (l.includes(t)) return float.toast('已經有這一句了'); if (l.length >= LINES) return float.toast('最多 ' + LINES + ' 句，先刪掉幾句');
    prefs.set('templates', [t, ...l]); float.toast('存進常用回覆了', { action: { label: '看全部', run: phrases } });
  }
  async function phrases() {
    await prefs.get('templates', []); const C = S.chat; if (!on(C)) return;
    const put = (t) => { s.close(); if (!on(C)) return; const i = C.dom.inp, a = i.selectionStart ?? i.value.length, z = i.selectionEnd ?? a; X.setPanel(''); type(C, (i.value.slice(0, a) + t + i.value.slice(z)).slice(0, 2000)); i.focus({ preventScroll: true }); i.setSelectionRange(a + t.length, a + t.length); };
    const write = async (old) => { const t = await float.ask({ title: old ? '改這一句' : '新的一句', value: old || '', multi: true, max: LINE, allowEmpty: false, check: (x) => (x !== old && lines().includes(x) ? '已經有這一句了' : '') }); if (!t) return; const l = lines(), i = l.indexOf(old); i < 0 ? l.unshift(t) : (l[i] = t); prefs.set('templates', l.slice(0, LINES)); s.redraw(); };
    const drop = (t) => { const l = lines(), i = l.indexOf(t); prefs.set('templates', l.filter((x) => x !== t)); s.redraw(); float.toast('刪掉了', { action: { label: '復原', run: () => { const n = lines(); n.splice(i, 0, t); prefs.set('templates', n); s.redraw(); } } }); };
    const s = float.sheet({ title: '常用回覆', right: iconBtn('plus', '加一句', () => write()), body: () => {
      const l = lines(); if (!l.length) return empty({ icon: 'text-quote', title: '把常說的話放在這裡', text: '點一下就會放進輸入框', action: { label: '寫一句', onclick: () => write() }, small: true });
      return h('ul.ch-lines', l.map((t, i) => h('li', { key: t }, h('button.t', { 'data-no-hans': '', onclick: () => put(t) }, h('span.so-clip3', t)), iconBtn('more', '更多', (e) => float.menu(e.currentTarget, [{ icon: 'edit', label: '改這一句', run: () => write(t) }, i > 0 && { icon: 'arrow-up', label: '移到最上面', run: () => { prefs.set('templates', [t, ...lines().filter((x) => x !== t)]); s.redraw(); } }, { icon: 'trash', label: '刪除', bad: true, run: () => drop(t) }])))));
    } });
    const off = prefs.on('templates', () => s.redraw()); s.done.then(off);
  }
  X.tool({ id: 'ch-lines', label: '常用回覆', icon: 'text-quote', show: (i, C) => C?.ch?.on, run: () => phrases().catch(X.fail) });

  // ---------- 打 @ 選人 ----------
  const names = (m) => [...new Set([m.nick, m.nickname, m.remark].filter(Boolean))], shown = (m) => m.nick || m.nickname, mates = (C) => (C.info?.kind === 'group' ? C.info.members.filter((m) => !m.me) : []);
  let pop = null, hits = [], at = 0, from = 0, draw = null;
  /** 這段話裡提到了誰。從名單挑的、自己打的都算；兩個人同名時算剛剛挑的那一個 */
  function named(C, text) {
    const all = mates(C); if (!all.length || !text.includes('@')) return []; const out = [], mine = C.ch?.picked || new Map(); let t = text;
    if (C.ch?.all && t.includes('@所有人')) { out.push('all'); t = t.replaceAll('@所有人', ' '); }
    const list = all.flatMap((m) => names(m).map((n) => [n, m.id])).sort((a, b) => b[0].length - a[0].length || (mine.get(b[0]) === b[1]) - (mine.get(a[0]) === a[1]));
    for (const [n, id] of list) if (t.includes('@' + n)) { if (!out.includes(id)) out.push(id); t = t.replaceAll('@' + n, ' '); }
    return out.slice(0, 50);
  }
  function shut() { if (!pop) return; pop.remove(); pop = null; hits = []; const i = S.chat?.dom?.inp; for (const a of ['aria-controls', 'aria-activedescendant', 'aria-expanded']) i?.removeAttribute(a); }
  /** 看游標前面是不是正在打 @某人；英文數字後面的 @ 是信箱，不算 */
  function seek(C) {
    const i = C.dom?.inp, z = i?.selectionStart, hit = on(C) && !C.toGuest && mates(C).length && z === i.selectionEnd && /(?:^|[^A-Za-z0-9._%+-])@([^\s@]{0,12})$/.exec(i.value.slice(0, z)); if (!hit) return shut();
    const q = hit[1].toLowerCase(), last = new Map(); C.msgs.forEach((m, k) => last.set(m.sender, k)); const has = (m) => Math.min(...names(m).map((n) => { const p = n.toLowerCase().indexOf(q); return p < 0 ? 9 : Math.min(p, 1); }));
    const list = mates(C).map((m) => [m, has(m)]).filter(([, p]) => p < 9).sort((a, b) => a[1] - b[1] || (last.get(b[0].id) ?? -1) - (last.get(a[0].id) ?? -1)).slice(0, 30).map(([m]) => m);
    if (C.ch.all && (!q || '所有人'.startsWith(q))) list.unshift({ id: 'all' }); if (!list.length) return shut();
    hits = list; at = !q && list[1] && list[0].id === 'all' ? 1 : 0; from = z - hit[1].length - 1;   // 只打了 @ 就按 Enter 時，不要變成吵到所有人
    if (!pop) {
      pop = h('div.ch-at', { id: 'ch-at', role: 'listbox', 'aria-label': '要提到誰', onpointerdown: (e) => e.preventDefault() }); C.dom.list.parentNode.append(pop);   // 按下去不搶焦點，鍵盤不會收起來
      draw = live(pop, () => hits.map((m, k) => h('button', { key: m.id, id: 'ch-at-' + k, type: 'button', role: 'option', tabindex: '-1', 'aria-selected': k === at, onclick: () => choose(C, m) },
        m.id === 'all' ? h('span.av', icon('users', 18)) : avatar(m, 34), h('span.x', h('b', m.id === 'all' ? '所有人' : name(shown(m), { class: 'so-clip' })), m.id !== 'all' && m.remark && m.remark !== shown(m) && h('small', name(m.remark, { class: 'so-clip' }))))));
      i.setAttribute('aria-controls', 'ch-at'); i.setAttribute('aria-expanded', 'true');
    }
    draw.now?.() ?? draw(); pop.scrollTop = 0; i.setAttribute('aria-activedescendant', 'ch-at-' + at);
  }
  function choose(C, m) {
    const i = C.dom.inp, n = m.id === 'all' ? '所有人' : shown(m), z = i.selectionStart; shut(); if (m.id !== 'all') (C.ch.picked ||= new Map()).set(n, m.id);
    const v = i.value.slice(0, from) + '@' + n + ' ' + i.value.slice(z).replace(/^ /, ''), end = from + n.length + 2; type(C, v.slice(0, 2000)); i.focus({ preventScroll: true }); i.setSelectionRange(end, end); shut();
  }
  X.main.addEventListener('keydown', (e) => {
    const C = S.chat; if (!pop || e.isComposing || e.keyCode === 229 || e.target !== C?.dom?.inp) return;
    if (e.key === 'ArrowDown' || e.key === 'ArrowUp') { at = (at + (e.key === 'ArrowDown' ? 1 : -1) + hits.length) % hits.length; draw.now?.() ?? draw(); pop.children[at]?.scrollIntoView({ block: 'nearest' }); e.target.setAttribute('aria-activedescendant', 'ch-at-' + at); }
    else if (e.key === 'Enter' || e.key === 'Tab') choose(C, hits[at]); else if (e.key === 'Escape') shut(); else return;
    e.preventDefault(); e.stopPropagation();
  }, true);
  document.addEventListener('selectionchange', () => { const C = S.chat; if (C?.dom?.inp && document.activeElement === C.dom.inp && (pop || C.dom.inp.value.includes('@'))) seek(C); });

  // ---------- 草稿：打到一半換一台裝置也接得上 ----------
  const key = (C) => 'draft:' + C.id, seen = new Map();   // seen：每個聊天室，這台和帳號上最後一次一樣的那段字
  function sync(C, text) {
    if (C.toGuest) text = '';   // 點名角色的話要對著那個角色說，換一台裝置會變成對大家說，不同步
    if ((prefs.peek(key(C))?.t || '') === text) { seen.set(C.id, text); return; } seen.set(C.id, text); prefs.set(key(C), text ? { t: text } : null, text ? 1800 : 200);
  }
  const fill = (C) => {
    if (!on(C) || C.toGuest) return; const t = prefs.peek(key(C))?.t || '', i = C.dom.inp; if (t === i.value) { seen.set(C.id, t); return; }
    if (i.value && i.value !== seen.get(C.id)) return;   // 這台有自己剛打的，不蓋掉
    if (document.activeElement === i && i.value && !X.L.hidden()) return; seen.set(C.id, t); i.value = t; X.draft(C, t); X.grow();
  };
  X.on('input', (C, v) => { if (!on(C)) return; sync(C, v); seek(C); });
  X.on('composer', () => { pop = null; const C = S.chat; if (on(C)) fill(C); }); X.on('close', shut);
  prefs.on('draft:', () => { const C = S.chat; if (C) fill(C); });
  K.ready.push(async (C) => { await prefs.get('templates'); if (here(C)) fill(C); });
  return { named, phrases };
}
