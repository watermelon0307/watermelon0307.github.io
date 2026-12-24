// 做一個主題：背景、氣泡、頭像框、進場一起搭，也可以說一句話先配一組再慢慢調。
//   openEditor(stage, { theme })  改自己的   { from }  把別人的改成自己的   { words }  從一句話開始   { look, name }  從一份裝扮開始   {}  空的，或接著上次的
import { h, btn, icon, input } from '../../social/kit.mjs';
import { me, prefs, rpc, uuid } from '../../social/net.mjs';
import { price, runAction } from '../../social/actions.mjs';
import * as my from './mine.mjs';
import { same } from './bubbles.mjs';
import { paperOf } from './papers.mjs';
import { cleanLook, fitting } from './fitting.mjs';
import { HINTS, compose, withPalette } from './words.mjs';
import { openTheme, tell } from './theme.mjs';

const KEYS = ['bg', 'bubble', 'frame', 'enter', 'acc'], pick = (l) => Object.fromEntries(KEYS.filter((k) => l?.[k]).map((k) => [k, l[k]]));
export function openEditor(stage, o = {}) {
  const { theme: old = null, from: base = null, words: first = '', look: given = null, name: title = '', ...ctx } = o;
  return stage.push((v) => {
    const KEY = 'draft:theme:' + (old?.id || 'new'), half = old || !(base || first || given) ? prefs.peek(KEY) : null, from = base || half?.from || null, id = old?.id || half?.id || uuid(), saved = pick(cleanLook(old?.look || {}));
    let name = half?.name ?? old?.name ?? (base?.name || title), auto = '', words = half?.words ?? first, said = '', turn = 0, cost = null, fit = null, kept = false;
    const now = () => pick(cleanLook(fit.look)), raw = () => !!(fit.look.frame?.blob || fit.look.bg?.blob), dirty = () => !!fit && (raw() || (old ? name !== old.name || KEYS.some((k) => !same(saved[k], now()[k])) : Object.keys(now()).length > 0));
    const keep = () => { if (!fit || kept) return; const l = now(); if (l.frame && !l.frame.m) delete l.frame; if (l.bg?.k === 'photo' && !l.bg.m) delete l.bg; prefs.set(KEY, dirty() ? { id, name, look: l, words, from: from && { id: from.id, look: pick(from.look) } } : null, 1500); };
    const label = () => v.title(h('button.lo-name', { onclick: rename, 'aria-label': '主題名稱：' + (name || '還沒取') }, h('span', { 'data-no-hans': '' }, name || '取個名字'), icon('pencil', 15)));
    const ask = () => stage.ask({ title: '主題名稱', value: name || paperOf(fit.look.bg?.k)?.name || '', max: 20, ok: '好', check: (t) => (t ? '' : '給它一個名字。') });
    async function rename() { const got = await ask(); if (got && v.alive) { name = got; auto = ''; label(); fit.draw(); keep(); } }

    // ---------- 說一句話 ----------
    const dress = (r) => { const { frame } = fit.look; if (!name || name === auto) { name = auto = r.name; label(); } fit.load({ ...r.look, ...(frame ? { frame } : {}) }); keep(); };
    const mix = () => { const w = words.trim() || (words = HINTS[Math.floor(Math.random() * HINTS.length)]); turn = said === w ? turn + 1 : 0; said = w; dress(compose(w, turn)); };
    const paid = stage.run(async () => { const w = words.trim(); if (!w) return; const r = await runAction(stage, 'theme', { scope: ctx.room || '', title: '主題配色', about: w, payload: { room: ctx.room || null, words: w } }), c = r?.data; if (!c?.palette || !v.alive) return; said = w; const made = withPalette(w, c.palette); dress({ ...made, name: String(c.name || made.name).slice(0, 20) }); });
    const say = () => h('div.lo-words', { key: 'say' }, h('div.w', icon('wand', 19), input({ value: words, max: 40, placeholder: '說一句話配色，例如「' + HINTS[0] + '」', label: '說一句話配色', oninput: (t) => { const was = said && said === words.trim(); words = t; if (was !== (said && said === t.trim())) v.redraw(); }, onenter: (t, e) => { e.currentTarget.blur(); mix(); } }), h('button', { onclick: mix }, said && said === words.trim() ? '再一組' : '配色')),
      cost != null && h('button.ai', { key: 'ai', disabled: !words.trim(), onclick: paid }, icon('sparkles', 17), h('span', '請 AI 配色'), h('small', cost + ' 虹幣')));
    price('theme').then((n) => { if (n != null && v.alive) { cost = n; v.redraw(); } }, () => {});

    // ---------- 存 ----------
    async function save() {
      if (!name.trim()) { const got = await ask(); if (!got || !v.alive) return; name = got; label(); }
      const look = pick(await fit.ready());
      if (from) { const c = await rpc('theme_copy', { p_id: from.id, p_new: id }); for (const k of ['frame', 'bg']) if (look[k]?.m && look[k].m === from.look[k]?.m) look[k] = { ...look[k], m: c.look[k].m }; }   // 別人的圖先複製成自己的一份
      const t = await rpc('theme_save', { p_id: id, p_name: name, p_look: look }); kept = true; prefs.set(KEY, null); tell(t.id, t); if (!v.alive) return; v.ask = null;
      if (old) v.close(t); else openTheme(stage, { ...ctx, id: t.id, theme: t }, { replace: true }); stage.toast('存好了');
    }
    const foot = () => [old && dirty() && btn('還原', () => { name = old.name; label(); fit.load(saved); prefs.set(KEY, null); }, { class: 'fit', key: 'back' }), btn('存起來', stage.run(save), { kind: 'main', key: 'save', disabled: !dirty() })];
    v.guard(async () => {
      if (!dirty() || kept) return true; const s = stage.sheet({ title: '還沒存', body: h('p.so-lead', old ? '現在離開，剛才改的就不留了。' : '先放著，下次進來會接著做。'), foot: (l) => (old ? [btn('不改了', () => l.close('drop')), btn('存起來', () => l.close('save'), { kind: 'main' })] : [btn('不要了', () => l.close('drop')), btn('先放著', () => l.close('later'), { kind: 'main' })]) }), r = await s.done;
      if (r === 'save') { try { await save(); } catch (e) { stage.fail(e); } return false; } if (r === 'drop') { kept = true; prefs.set(KEY, null); } else if (r === 'later') { keep(); kept = true; } return r === 'drop' || r === 'later';
    });

    const mine = pick(cleanLook(my.mine().look)), start = half?.look || (old ? saved : from ? pick(from.look) : given ? pick(given) : first ? null : mine);
    if (!start) { said = first.trim(); const c = compose(said, 0); auto = name = name || c.name; fit = fitting(v, { tabs: ['bg', 'bubble', 'frame', 'enter'], look: c.look, me: me() || {}, both: false, extra: { bg: say }, foot, onchange: keep }); }
    else fit = fitting(v, { tabs: ['bg', 'bubble', 'frame', 'enter'], look: start, me: me() || {}, both: false, extra: { bg: say }, foot, onchange: keep });
    label(); if (half && !old) stage.toast('接著上次的', { action: { label: '重新開始', run: () => { kept = true; prefs.set(KEY, null); v.ask = null; v.close(); openEditor(stage, { ...ctx, look: mine }); } } });
  });
}
