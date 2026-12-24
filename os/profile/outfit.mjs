// 裝扮：頭像框、氣泡、聊天背景、進場、像素形象、表情包。挑了馬上看到，按「換上」才存。
//   openOutfit(stage, { tab })                          我平常的樣子
//   openOutfit(stage, { tab, room, name, peer, group }) 只有這個聊天室這樣（聊天外觀），也可以跟對方用同一張背景
import { h, btn, icon, iconBtn, list, switchRow, waiting, broken, css, name as word } from '../social/kit.mjs';
import { me, minor, prefs, rpc, watch } from '../social/net.mjs';
import { go } from '../social/go.mjs';
import * as my from './look/mine.mjs';
import * as rooms from './look/room.mjs';
import { cleanLook, fitting } from './look/fitting.mjs';
import { same } from './look/bubbles.mjs';
import { still } from './look/scene.mjs';

const TABS = ['frame', 'bubble', 'bg', 'enter', 'pixel', 'stickers'], DRAFT = 'draft:outfit';
const styles = () => Promise.all([css(import.meta.url, './look.css'), css(import.meta.url, '../link/skin.css')]);
/** 兩份裝扮差在哪幾樣；拿掉的是 null */
export const diff = (old, next, keys = ['frame', 'bubble', 'them', 'bg', 'enter', 'pixel', 'acc']) => Object.fromEntries(keys.filter((k) => !same(old[k], next[k])).map((k) => [k, next[k] ?? null]));
/** 別人的裝扮要不要看 */
export const tasteSheet = (stage) => stage.sheet({ title: '看別人的裝扮', body: (s) => { const t = my.taste(), put = (p) => { my.setTaste(p); s.redraw(); }; return list(switchRow({ title: '氣泡', sub: '關掉之後，大家的氣泡都是你的樣子', on: t.others, onchange: (others) => put({ others }) }), switchRow({ title: '進場', sub: '對方打開聊天時的那一下', on: t.enters, onchange: (enters) => put({ enters }) })); } });
/** 改到一半要離開：換上、不換了、留下來 */
async function leave(stage, apply) { const s = stage.sheet({ title: '還沒換上', body: h('p.so-lead', '現在離開，剛才挑的就不留了。'), foot: (l) => [btn('不換了', () => l.close('drop')), btn('換上', () => l.close('wear'), { kind: 'main' })] }), r = await s.done; if (r === 'wear') return apply(); return r === 'drop'; }

export async function openOutfit(stage, o = {}) { await styles(); return o.room ? openRoomLook(stage, o) : openMine(stage, o); }

function openMine(stage, { tab = 'frame' }) {
  return stage.push((v) => {
    v.title('裝扮'); v.right(iconBtn('palette', '主題工坊', () => go(stage, 'workshop', {})), iconBtn('sliders', '看別人的裝扮', () => tasteSheet(stage)));
    let saved = my.mine(), fit = null, error = null, presence = '', sent = false; const draft = prefs.peek(DRAFT);
    const changed = () => !!fit && Object.keys(diff(saved.look, cleanLook(fit.look))).length > 0, holds = () => changed() || !!(fit?.look.frame?.blob || fit?.look.bg?.blob);
    const keepDraft = () => { const now = cleanLook(fit.look); if (now.frame && !now.frame.m) delete now.frame; if (now.bg?.k === 'photo' && !now.bg.m) delete now.bg; prefs.set(DRAFT, Object.keys(diff(saved.look, now)).length ? { look: now, rev: saved.rev } : null, 1500); };

    async function apply() {
      if (fit.st.tab === 'pixel' && !fit.look.pixel) fit.set('pixel', fit.person.guess);
      const before = saved.look, next = await fit.ready(), patch = diff(before, next); if (!Object.keys(patch).length) return true;
      saved = await my.save(patch); if ('frame' in patch) await fit.frames.equip(fit.look.frame); prefs.set(DRAFT, null); sent = true; if (!v.alive) return true; fit.draw();
      stage.toast('換好了', { action: { label: '復原', run: stage.run(async () => { saved = await my.save(diff(saved.look, before)); if (v.alive) fit.load(saved.look); }) } }); return true;
    }
    const foot = (t) => (t === 'stickers' ? null : [holds() && btn('還原', () => { fit.load(saved.look); prefs.set(DRAFT, null); }, { class: 'fit', key: 'back' }), btn(t === 'pixel' && !fit?.look.pixel ? '就用這個' : '換上', stage.run(apply), { kind: 'main', key: 'go', disabled: !holds() && !(t === 'pixel' && !fit?.look.pixel) })]);
    // 進場只有在線的時候別人才看得到
    const seen = () => { if (presence || minor()) return; presence = '?'; rpc('privacy').then((p) => { presence = p.presence || 'online'; if (v.alive && fit?.st.tab === 'enter') v.redraw(); }, () => { presence = ''; }); };
    const tip = () => { seen(); if (minor()) return h('p.lo-tip', { key: 'tip' }, icon('eye-off'), h('span', '未滿 18 歲的帳號一直是隱身，別人看不到進場。')); return presence === 'hidden' && h('div.lo-tip', { key: 'tip' }, icon('eye-off'), h('span', '你現在是隱身，別人看不到進場。'), h('button', { onclick: stage.run(async () => { await rpc('privacy', { p_options: { presence: 'online' } }); presence = 'online'; v.redraw(); }) }, '改成在線')); };

    const start = () => {
      const look = draft?.look && draft.rev === saved.rev ? draft.look : saved.look;
      fit = fitting(v, { tabs: TABS, tab: TABS.includes(tab) ? tab : 'frame', look, me: me() || {}, extra: { enter: tip }, foot, onchange: () => { fit && keepDraft(); } });
    };
    if (saved.rev || saved.at) start(); else v.draw(() => (error ? broken(error, first) : waiting()));
    async function first() { try { error = null; const old = saved; saved = await my.load(); if (!v.alive) return; if (!fit) { start(); v.redraw(); } else if (old.rev !== saved.rev && !Object.keys(diff(old.look, cleanLook(fit.look))).length) fit.load(saved.look); else fit.draw(); } catch (e) { if (!fit) { error = e; v.redraw(); } else if (e.code === 'MISSING') stage.fail(e); } }
    first(); v.on(my.on((look) => { if (v.alive && fit && !sent) { const was = saved; saved = my.mine(); if (!Object.keys(diff(was.look, cleanLook(fit.look))).length) fit.load(look); } sent = false; }));
    v.guard(async () => { if (!fit || !holds()) return true; const ok = await leave(stage, async () => { try { return await apply(); } catch (e) { stage.fail(e); return false; } }); if (ok) prefs.set(DRAFT, null); return ok; });
  });
}

// ---------- 這個聊天室的樣子 ----------
function openRoomLook(stage, { room: id, name = '', peer, group = false, tab = 'bg' }) {
  return stage.push((v) => {
    v.title('聊天外觀', { sub: name }); v.right(iconBtn('palette', '主題工坊', () => go(stage, 'workshop', { room: id, name, peer, group })), iconBtn('sliders', '看別人的裝扮', () => tasteSheet(stage)));
    let fit = null, error = null, asked = false; const here = () => rooms.room(id), base = () => my.mine().look, now = () => ({ ...rooms.under(here(), base()), ...rooms.pick(here().mine) });
    const holds = () => !!fit && Object.keys(diff(now(), cleanLook(fit.look), rooms.KEYS)).length > 0, NONE = Object.fromEntries(rooms.KEYS.map((k) => [k, null]));
    /** 兩個人正在用同一張，而我又挑了別的背景：先問對方，或只有我換 */
    const turned = () => !!here().shared?.look.bg && !!fit?.look.bg && !same(here().shared.look.bg, cleanLook(fit.look).bg), sync = () => { if (v.alive) { if (fit) fit.load(now()); else v.redraw(); } };
    async function wear(all) {
      const next = await fit.ready(); if (all) { await my.save(diff(base(), next, rooms.KEYS)); if (here().shared) await rooms.pair(id, 'off'); await rooms.save(id, NONE); stage.toast('所有聊天都換好了'); }
      else { if (turned()) await rooms.pair(id, 'off'); const under = rooms.under(here(), base()); await rooms.save(id, Object.fromEntries(rooms.KEYS.map((k) => [k, same(next[k], under[k]) ? null : next[k] ?? null]))); stage.toast('這裡換好了'); }
      sync(); return true;
    }
    const act = (action, look) => stage.run(async () => { await rooms.pair(id, action, look); sync(); }), propose = stage.run(async () => { const next = await fit.ready(); await rooms.pair(id, 'ask', { bg: next.bg }); sync(); stage.toast('問過了，對方答應就一起換'); });
    const foot = () => (turned() ? [btn('只有我換', stage.run(() => wear(false)), { key: 'here' }), btn('問對方一起換', propose, { kind: 'main', key: 'ask' })] : [btn('所有聊天都換', stage.run(() => wear(true)), { key: 'all', disabled: !holds() }), btn('只換這裡', stage.run(() => wear(false)), { kind: 'main', key: 'here', disabled: !holds() })]);
    const who = () => h('b', word(name)), card = (look, text, ...acts) => h('div.lo-pair', { key: 'pair' }, still(look, { me: me(), seed: id, lines: 2 }), h('div', h('p', text), h('div.so-btns', acts)));
    /** 兩個人用同一張：要對方答應 */
    const pair = () => {
      const { can, shared, ask } = here(); if (!can && !shared) return null;
      if (ask && !ask.mine) return card(ask.look, [who(), ' 想跟你用同一張'], btn('先不要', act('no'), { small: true }), btn('一起用', act('yes'), { small: true, kind: 'soft' }));
      if (ask) return card(ask.look, ['等 ', who(), ' 回答'], btn('收回', act('cancel'), { small: true, class: 'fit' }));
      if (shared) return card(shared.look, ['現在跟 ', who(), ' 用同一張'], btn('各用各的', act('off'), { small: true, class: 'fit' }));
      return h('button.lo-pair.ask', { key: 'pair', disabled: !fit?.look.bg, onclick: propose }, h('i.lo-pair-i', icon('users')), h('span', '跟 ', who(), ' 用同一張'), icon('chevron-right', 'chev'));
    };
    const usual = () => Object.keys(here().mine).length > 0 && h('button.lo-off', { key: 'usual', onclick: stage.run(async () => { const was = here().mine; await rooms.save(id, NONE); sync(); stage.toast('這裡跟平常一樣了', { action: { label: '復原', run: stage.run(async () => { await rooms.save(id, was); sync(); }) } }); }) }, '這裡照我平常的');

    const start = () => { fit = fitting(v, { tabs: ['bg', 'bubble'], tab, look: now(), me: me() || {}, peer: group ? undefined : peer && { ...peer, name }, theirs: () => { const own = !group && peer && rooms.looks(id, peer.id).them; return own && !same(own, now().them) ? own : null; }, both: !group, extra: { bg: () => [pair(), usual()], bubble: usual }, foot }); };
    v.draw(() => (error ? broken(error, first) : waiting()));
    async function first() { try { error = null; await Promise.all([rooms.load(id), my.load()]); if (!v.alive) return; asked = true; if (!fit) { start(); v.redraw(); } else if (!holds()) fit.load(now()); else fit.draw(); } catch (e) { if (!fit) { error = e; v.redraw(); } else stage.fail(e); } }
    if (here().t) start(); first(); let was = JSON.stringify(now()); v.on(watch(['home'], () => (asked ? rooms.load(id) : null)).stop);   // 對方答應、收回了，這裡跟著換
    v.on(rooms.on((x) => { if (x !== id || !fit || !asked) return; const next = JSON.stringify(now()), mine = was !== next && JSON.stringify(cleanLook(fit.look)) === was; was = next; if (mine) fit.load(now()); else fit.draw(); }));
    v.guard(async () => (!holds() ? true : leave(stage, async () => { try { return await wear(false); } catch (e) { stage.fail(e); return false; } })));
  });
}
