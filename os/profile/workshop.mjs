// 主題工坊：把一整套（氣泡、背景、頭像框、進場、名片色）發布給好友或所有人；套用、喜歡、分享、檢舉。
//   openWorkshop(stage)   openTheme(stage, { id })   publish(stage, { data, name, note, see, id })
// 審核：發布前過文字檢查，三個人檢舉就先收起來（作者看得到「審核中」）。照片背景和節日框不會一起發布。
import { h, btn, broken, chips, css, empty, field, icon, iconBtn, input, name, segmented, waiting } from '../social/kit.mjs';
import { minor, rpc, uuid } from '../social/net.mjs';
import { go } from '../social/go.mjs';
import { shareCard } from '../social/share.mjs';
import { frames, outfit } from './wear.mjs';
import { ready } from './bubble.mjs';
import { PARTS, scene } from './outfit.mjs';
import { preview } from './outfit-sets.mjs';
await css(import.meta.url, './outfit.css');

const KEYS = PARTS.filter((k) => k !== 'pix'), clean = (d = {}) => { const o = {}; for (const k of KEYS) if (d[k] != null) o[k] = d[k]; if (o.bg?.k === 'img') delete o.bg; if (o.frame?.fest) delete o.frame; return o; };
const drawn = () => Promise.all([ready(), frames()]).catch(() => {});   // 氣泡造型與頭像框圖庫先載好，第一眼就是完整的樣子
const usable = (o) => !!(o.frame || o.bub || o.bg);
export function openWorkshop(stage) {
  return stage.push((v) => {
    let tab = minor() ? 'friends' : 'new', kid = minor(), err = null, busy = false, first = true; const got = new Map();
    v.title('主題工坊'); v.el.classList.add('ws'); v.right(iconBtn('plus', '發布主題', () => mine()));
    const mine = () => { const d = clean(outfit.get()?.now); if (!usable(d)) return stage.toast('先換上頭像框、氣泡或背景', { action: { label: '去換', run: () => go(stage, 'outfit') } }); publish(stage, { data: outfit.get().now }).done.then((r) => { if (r) { tab = 'mine'; got.clear(); load(); } }); };
    const load = async (more) => { const t = tab, was = got.get(t); if (busy === t) return; busy = t; try { const get = (skip) => rpc('themes', { p_tab: t, p_skip: skip }), [r] = await Promise.all([get(more ? was.list.length : 0), drawn()]); while (!more && was && r.more && r.list.length < was.list.length) { const x = await get(r.list.length), add = x.list.filter((y) => !r.list.some((z) => z.id === y.id)); if (!add.length) break; r.list.push(...add); r.more = x.more; }   /* 看完一套回來，原本看到哪裡就還在哪裡 */ kid = r.kid; got.set(t, more ? { list: [...was.list, ...r.list.filter((x) => !was.list.some((y) => y.id === x.id))], more: r.more } : r); err = null;
        if (first && t === 'new' && !r.list.length) { const x = await rpc('themes', { p_tab: 'friends', p_skip: 0 }); if (first && tab === t && x.list.length) { got.set('friends', x); tab = 'friends'; } }   // 剛打開、公開的一個都沒有，但好友發過：直接看好友的，不然會以為整個工坊是空的
      } catch (e) { if (!was && !got.has(t)) err = e; else stage.fail(e); } first = false; busy = false; if (v.alive) v.redraw(); if (t !== tab && !got.has(tab)) load(); };
    if (!outfit.get()) outfit.pull().catch(() => {});
    v.onShow(() => load());
    v.draw(() => {
      const d = got.get(tab), T = [...(kid ? [] : [['new', '最新'], ['hot', '熱門']]), ['friends', '好友'], ['liked', '喜歡的'], ['mine', '我的']];
      return [chips(T, tab, (k) => { first = false; tab = k; err = null; v.redraw(); load(); }, { line: true, label: '分類', key: 'tabs' }),
        err && !d ? broken(err, () => { err = null; v.redraw(); load(); }) : !d ? waiting() : !d.list.length ? empty({ key: 'no' + tab, icon: 'store', title: tab === 'mine' ? '還沒有發布過' : tab === 'liked' ? '還沒有喜歡的主題' : tab === 'friends' ? '好友還沒有發布主題' : '這裡還沒有主題', action: tab === 'mine' || tab === 'new' ? { label: '發布現在這套', onclick: mine } : tab !== 'new' && !kid ? { label: '看最新的', kind: 'ghost', onclick: () => { tab = 'new'; v.redraw(); load(); } } : null })
          : [h('div.of-g.sets', { key: 'g' + tab }, d.list.map((t) => h('button.of-tm1', { key: t.id, 'aria-label': t.name, onclick: () => openTheme(stage, { id: t.id, was: t }).done.then(() => load()) }, preview(t.data), h('span.n', name(t.name), t.hush && h('small', '審核中')), h('span.by', h('span', name(t.owner.name)), t.likes > 0 && h('span.lk', icon('heart', 12, t.liked ? 'fill' : ''), String(t.likes)))))), d.more && h('div.of-more', { key: 'more' }, btn('再看一些', stage.run(() => load(true)), { small: true }))]];
    });
    load();
  });
}
export function openTheme(stage, { id, was }) {
  return stage.push((v) => {
    let t = was || null, err = null, on = false; v.title(t?.name || '主題');
    const load = async () => { try { [t] = await Promise.all([rpc('theme', { p_id: id }), drawn()]); err = null; } catch (e) { if (e.code !== 'NET' || !t) { t = null; err = e; } } if (v.alive) v.redraw(); };
    const apply = async () => { const before = Object.fromEntries(PARTS.map((k) => [k, outfit.get()?.now?.[k] ?? null])), p = {}; for (const k of KEYS) if (t.data[k] != null) p[k] = t.data[k]; if (!outfit.get()) await outfit.pull(); await outfit.wear(p); on = true; rpc('theme_mark', { p_id: id, p_do: 'use' }).then((r) => { t = r; if (v.alive) v.redraw(); }, () => {}); v.redraw(); stage.toast('穿上了', { action: { label: '復原', run: () => outfit.wear(before).then(() => { on = false; if (v.alive) v.redraw(); }, (e) => stage.fail(e)) } }); };
    const like = async () => { t = await rpc('theme_mark', { p_id: id, p_do: 'like', p_on: !t.liked }); v.redraw(); };
    const menu = (b) => stage.menu(b, t.mine ? [{ icon: 'pencil', label: '編輯', run: () => publish(stage, t).done.then((r) => { if (r) { t = r; v.redraw(); } }) }, { icon: 'trash', label: '刪除', bad: true, run: () => stage.run(async () => { if (!await stage.confirm({ title: '刪掉「' + t.name + '」', text: '工坊裡就看不到了，已經套用的人不受影響。不能復原。', ok: '刪除', danger: true })) return; await rpc('theme_drop', { p_id: id }); v.close(true); stage.toast('刪掉了'); })() }] : [{ icon: 'flag', label: '檢舉', bad: true, run: () => go(stage, 'report', { user: t.owner, kind: 'theme', ref: t.id, name: t.name }) }]);
    v.draw(() => {
      if (!t) { v.foot(); v.right(); return err ? (err.code === 'LINK_NOT_FOUND' ? empty({ icon: 'store', title: '這個主題已經不在了' }) : broken(err, load)) : waiting(); }
      v.title(t.name); v.right(iconBtn('more', '更多', (e) => menu(e.currentTarget)));
      v.foot(btn(on ? '穿著這套' : '套用', stage.run(apply), { kind: 'main', icon: on ? 'check' : 'shirt', disabled: on }));
      const has = [['frame', '頭像框'], ['bub', '氣泡'], ['bg', '背景'], ['enter', '進場'], ['acc', '名片色']].filter(([k]) => t.data[k] != null).map(([, n]) => n);
      return h('div.of-dt', { key: 'd' }, h('div.of-big', scene({ ...t.data }, { lines: [[false, '換新的樣子了？'], [true, '嗯，今天想安靜一點'], [true, '好看嗎']] })), h('div.of-in', h('div', h('b', name(t.owner.name)), h('small', has.join('・'))), h('div.of-ac', h('button.so-ib', { class: t.liked && 'on', 'aria-pressed': t.liked, 'aria-label': '喜歡', onclick: stage.run(like) }, icon('heart', t.liked ? 'fill' : '')), h('span', t.likes ? String(t.likes) : ''), (t.mine || t.see === 'all') && !t.hush && iconBtn('send', '傳給好友', stage.run(() => shareCard(stage, { t: 'theme', id }, '[主題] ' + t.name))))), t.note && h('p.of-nt', { 'data-no-hans': '' }, t.note), t.hush && h('p.of-nt', '被檢舉後先收起來了，審核完才會再出現。'));
    });
    load();
  });
}
export function publish(stage, o = {}) {
  return stage.push((v) => {
    const data = clean(o.data), lost = [o.data?.bg?.k === 'img' && '照片背景', o.data?.frame?.fest && '節日頭像框'].filter(Boolean); let nm = o.name || '', nt = o.note || '', see = o.see || 'friends', err = '';
    v.title(o.owner ? '編輯主題' : '發布主題');
    const send = async () => { if (!nm.trim()) { err = '取個名字'; v.redraw.now(); return; } const r = await rpc('theme_save', { p_id: o.owner ? o.id : uuid(), p_name: nm, p_note: nt, p_see: see, p_data: data }); v.close(r); stage.toast(o.owner ? '改好了' : see === 'all' ? '發布了，大家都看得到' : '發布了，好友看得到'); };
    let ok = false; drawn().then(() => { ok = true; if (v.alive) v.redraw(); });
    v.draw(() => {
      if (!ok) return waiting();
      v.foot(btn(o.owner ? '儲存' : '發布', stage.run(send), { kind: 'main', disabled: !usable(data) }));
      return h('div.of-pb', { key: 'p' }, h('div.of-big', scene(data, {})), lost.length > 0 && h('p.of-nt', lost.join('和') + '不會一起發布'), !usable(data) && h('p.of-nt', '至少要有頭像框、氣泡或背景'),
        field('名字', input({ value: nm, max: 20, placeholder: '例：雨天的窗邊', label: '名字', oninput: (t) => { nm = t; if (err) { err = ''; v.redraw(); } } }), { error: err }), field('一句話', input({ value: nt, max: 80, placeholder: '選填', label: '一句話', oninput: (t) => { nt = t; } })),
        !minor() && field('誰看得到', segmented([['friends', '好友'], ['all', '所有人']], see, (k) => { see = k; v.redraw(); }, { name: 'ws-see', label: '誰看得到' })), see === 'all' && h('p.of-nt', '所有人都看得到你的暱稱和這套樣子'));
    });
  });
}
