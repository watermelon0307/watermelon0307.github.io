// 我的名片：一疊真的名片，左右翻。每張寫用途與誰看得到；底下是名片夾、交換、100 問、問卷、最近在看。
//   openCards(stage, { create })   create：true 直接選用途，或給用途的鍵直接開始做
import { h, icon, btn, iconBtn, row, list, section, empty, waiting, broken, css, time } from '../social/kit.mjs';
import { rpc, cache, watch } from '../social/net.mjs';
import { shareCard } from '../social/share.mjs';
import { go } from '../social/go.mjs';
import { SEE, purposeName } from './fields.mjs';
import { myCards, thumbs } from './swap.mjs';
import { dropCard, saveImage, cardQR } from './card.mjs';
import { openNewCard } from './newcard.mjs';
await css(import.meta.url, './cards.css');

export function openCards(stage, o = {}) {
  // want：等一下要停在哪一張。重畫時 ref 會先收到比對用的新節點、再收到畫面上那個，所以到下一格才捲、用 strip（最後那個）
  let d = null, error = null, at = 0, strip = null, want = '', off = false; const th = thumbs(276);
  const view = stage.push((v) => {
    v.title('我的名片', { big: true });
    const load = async () => {
      try { await myCards((x) => { if (v.alive) { d = x; error = null; off = false; at = Math.min(at, x.cards.length); v.redraw(); } }); } catch (e) { if (v.alive && !d) { error = e; v.redraw(); } else if (v.alive) { if (e.code === 'NET') { off = true; v.redraw(); } else if (e.code !== 'MISSING') stage.fail(e); } }
    };
    const make = async (purpose) => { if (d && d.cards.length >= d.max) { stage.toast('最多 ' + d.max + ' 張名片'); return; } const c = await openNewCard(stage, { purpose }); if (c) { want = c.id; load(); } };
    const main = stage.run(async (c) => { await rpc('card_save', { p_id: c.id, p_card: { main: true } }); stage.toast('已設為主要名片'); load(); });
    const menu = (e, c) => stage.menu(e.currentTarget, [
      !c.main && !c.alias && { icon: 'star', label: '設為主要名片', run: () => main(c) },
      { icon: 'image', label: '存成圖片', run: () => saveImage(stage, c) }, { icon: 'qr', label: '二維碼與連結', run: () => cardQR(stage, c, load) }, { icon: 'history', label: '版本紀錄', run: () => go(stage, 'cardpast', { id: c.id }) },
      d.cards.length > 1 && { icon: 'sort', label: '調整順序', run: () => sort() },
      '-', { icon: 'trash', label: '刪除', bad: true, run: async () => { if (await dropCard(stage, c)) { d = null; at = 0; load(); } } }
    ]);
    const sort = async () => {
      const l = d.cards.slice(); const s = stage.sheet({ title: '調整順序', body: () => list(l.map((c, i) => row({ key: c.id, title: c.title || purposeName(c), end: h('span', { style: { display: 'flex' } }, iconBtn('arrow-up', '上移', () => { l.splice(i - 1, 0, l.splice(i, 1)[0]); s.redraw(); }, { disabled: !i }), iconBtn('arrow-down', '下移', () => { l.splice(i + 1, 0, l.splice(i, 1)[0]); s.redraw(); }, { disabled: i === l.length - 1 })) }))), foot: btn('完成', () => s.close('ok'), { kind: 'main' }) });
      if ((await s.done) !== 'ok') return; try { await rpc('card_sort', { p_ids: l.map((c) => c.id) }); want = d.cards[at]?.id || ''; load(); } catch (e) { stage.fail(e); }
    };
    const onscroll = () => { const w = 276 + 18, i = Math.round(strip.scrollLeft / w); if (i !== at) { at = i; v.redraw(); } };
    const links = () => [
      section(null, { key: 'got' }, list(
        row({ title: '名片夾', value: d.kept ? d.kept + ' 張' : '', onclick: () => go(stage, 'kept') }),
        row({ title: '交換名片', value: d.swaps ? '' : '無待回覆', badge: d.swaps, onclick: () => go(stage, 'cardswaps') }))),
      section('問答與近況', { key: 'qa' }, list(
        row({ title: '100 問', value: d.hundred?.n ? '已答 ' + d.hundred.n + ' 題' : '未開始', onclick: () => go(stage, 'hundred') }),
        row({ title: '自介問卷', value: d.fills ? '' : d.sheets ? d.sheets + ' 份' : '未建立', badge: d.fills, onclick: () => go(stage, 'asks') }),
        row({ title: '最近在看', value: '更新近況', onclick: () => go(stage, 'cardnow') })))
    ];
    v.draw(() => {
      if (error) return broken(error, load);
      if (!d) return waiting();
      if (!d.cards.length) return [empty({ icon: 'id-card', title: '還沒有名片', action: { label: '製作第一張', icon: 'plus', onclick: () => make() } }), links()];
      const c = d.cards[at];
      return [
        off && h('p.cv-tip', { key: 'off' }, icon('cloud-off', 15), '離線中，顯示上次的內容'),
        h('div.cd-deck', { key: 'deck', onscroll, 'aria-label': '我的名片', ref: (el) => { strip = el; if (want) { const i = d.cards.findIndex((x) => x.id === want); if (i >= 0) { want = ''; at = i; requestAnimationFrame(() => { strip.scrollLeft = i * 294; v.redraw(); }); } } } },
          d.cards.map((x) => h('button', { key: x.id, 'aria-label': '打開「' + (x.title || purposeName(x)) + '」', onclick: () => go(stage, 'card', { id: x.id }) }, th(x))),
          d.cards.length < d.max && h('button.cd-new', { key: 'new', onclick: () => make() }, icon('plus'), '新增名片')),
        h('div.cd-cap', { key: 'cap', 'aria-live': 'polite' }, c ? [h('h2.so-clip', c.title || purposeName(c)), h('p', icon(SEE[c.see].icon), h('i', c.see === 'picked' ? c.see_ids.length + ' 位好友' : SEE[c.see].t), c.main && h('i', '主要名片'), c.alias && h('i', '另一個身分'), c.hidden && h('i', '審核中'))] : [h('h2', '新增名片'), h('p', '還可以做 ' + (d.max - d.cards.length) + ' 張')]),
        h('div.cd-acts', { key: 'acts' }, c ? [iconBtn('send', '傳給朋友', () => (c.see === 'private' ? stage.toast('這張名片僅自己可見') : shareCard(stage, { t: 'profile', id: c.id }, '', { title: '傳給' }))), btn('編輯', () => go(stage, 'cardedit', { id: c.id }), { kind: 'main', icon: 'pencil' }), iconBtn('more', '更多', (e) => menu(e, c))] : btn('選擇用途', () => make(), { kind: 'main', icon: 'plus' })),
        links()
      ];
    });
    v.onShow(load); v.on(watch(['cards'], load, { live: 180000, poll: 60000 })); load(); import('./now.mjs').then((m) => m.syncNow()).catch(() => {});   // 開了「跟著坑單更新」才會動
    if (o.create) setTimeout(() => make(typeof o.create === 'string' ? o.create : ''), 0);
  });
  return view;
}
