// 我：自己的名片資料、主頁、裝扮，還有隱私、通知、帳號這些設定，都從這一頁進去。
//   openMe(stage)        總頁          openProfile(stage)   改頭像、暱稱、簽名、虹信號
import { h, icon, avatar, iconBtn, row, list, name, css, copy, time } from './kit.mjs';
import { rpc, me, watch } from './net.mjs';
import { pick, shrink } from './media.mjs';
import { crop } from './crop.mjs';
import { moodText } from './person.mjs';
import { myCode } from './add.mjs';
import { go } from './go.mjs';

const take = (r) => Object.assign(me(), r);   // 名片是全頁共用的同一份，改完大家一起變
const reread = async (v) => { take(await rpc('hello')); v.redraw(); };

export async function openMe(stage) {
  await css(import.meta.url, './me.css');
  return stage.push((v) => {
    v.title('我'); v.right(iconBtn('qr', '我的二維碼', () => myCode(stage)));
    const to = (key, glyph, tone, title, o = {}) => row({ key, icon: glyph, tone, title, ...o, onclick: () => go(stage, key, o.params) });
    v.draw(() => {
      const p = me(); if (!p) return null; const mood = moodText(p.mood), now = new Date(), m = now.getMonth();
      const year = { season: m === 11 || m === 0, row: to('review', 'history', 't6', '年度回顧', { value: String(now.getFullYear() - (m === 0 ? 1 : 0)) }) };   // 十二月和一月放在最上面
      return [
        h('button.me-top', { key: 'top', onclick: () => openProfile(stage), 'aria-label': '我的資料：' + p.nickname }, avatar(p, 68), h('span.x', h('b', name(p.nickname)), h('small', '虹信號 ', name(p.handle || p.code)), p.sign && h('span.sg', { 'data-no-hans': '' }, p.sign)), icon('chevron-right', 'chev')),
        h('div.me-mood', { key: 'mood' }, h('button.so-chip', { onclick: () => go(stage, 'mood') }, icon(mood ? 'smile' : 'plus'), mood || '設定狀態')),
        list(to('home', 'house', 't0', '個人主頁'), to('cards', 'id-card', 't6', '我的名片'), to('outfit', 'shirt', 't4', '裝扮'), to('gifts', 'gift', 't3', '禮物櫃')),
        h('div.me-gap'),
        list(year.season && year.row, to('den', 'library', 't4', '次元小窩'), to('feed', 'camera', 't2', '我的動態', { params: { user: p.id } }), to('anon', 'mail', 't5', '匿名箱'), to('favorites', 'bookmark', 't1', '收藏'), to('schedule', 'clock', 't7', '提醒與定時'), !year.season && year.row),
        h('div.me-gap'),
        list(to('privacy', 'lock', 'quiet', '隱私'), to('notify', 'bell', 'quiet', '通知'), to('ai', 'sparkles', 'quiet', 'AI 權限中心'), to('safety', 'shield', 'quiet', '帳號安全'), to('export', 'download', 'quiet', '匯出資料'))
      ];
    });
    v.onShow?.(() => v.redraw()); v.on(watch(['home', 'mood'], () => reread(v)).stop);
  });
}

export async function openProfile(stage) {
  await css(import.meta.url, './me.css');
  return stage.push((v) => {
    v.title('我的資料');
    const save = async (args) => { take(await rpc('profile_set', args)); v.redraw(); };
    const face = stage.run(async () => { const [f] = await pick(); if (!f) return; const data = await crop(stage, f, { title: '頭像' }); if (data) await save({ p_avatar: (await shrink(data, { side: 512, bytes: 180000, square: true })).data }); });
    const text = (key, title, o) => async () => { const t = await stage.ask({ title, value: me()[key] || '', ...o }); if (t != null && t !== (me()[key] || '')) try { await save({ [o.arg]: t }); } catch (e) { stage.fail(e); } };
    const handle = async () => {
      const p = me(), next = p.handle_at ? new Date(p.handle_at).getTime() + 30 * 864e5 : 0;
      if (next > Date.now()) { stage.toast(time.fullDate(next) + ' 之後可以再改'); return; }
      const t = await stage.ask({ title: '虹信號', value: p.handle || '', max: 20, raw: true, allowEmpty: false, hint: '4 到 20 個字，英文字母開頭，可以用數字和底線。30 天能改一次。' });
      if (t && t !== p.handle) try { take(await rpc('handle_set', { p_handle: t })); v.redraw(); stage.toast('虹信號改好了'); } catch (e) { stage.fail(e); }
    };
    v.draw(() => {
      const p = me(); if (!p) return null;
      return [
        h('div.me-face', { key: 'face' }, h('button', { onclick: face, 'aria-label': '換頭像' }, avatar(p, 96), h('i', icon('camera')))),
        list(row({ key: 'nick', title: '暱稱', value: name(p.nickname), onclick: text('nickname', '暱稱', { arg: 'p_nick', max: 24, allowEmpty: false }) }),
          row({ key: 'sign', title: '個性簽名', value: p.sign ? h('span', { 'data-no-hans': '' }, p.sign) : '未設定', onclick: text('sign', '個性簽名', { arg: 'p_sign', max: 60, placeholder: '一句話就好' }) }),
          row({ key: 'handle', title: '虹信號', value: name(p.handle || ''), onclick: handle }),
          p.uid && row({ key: 'uid', title: 'UID', value: h('span.so-num', p.uid), end: icon('copy', 'chev'), onclick: () => copy(String(p.uid)).then(() => stage.toast('UID 複製好了'), () => stage.toast('複製不了，請長按選取')) })),
        h('div.me-gap'), list(row({ key: 'qr', title: '我的二維碼', onclick: () => myCode(stage) }), row({ key: 'frame', title: '頭像框', onclick: () => go(stage, 'outfit', { tab: 'frame' }) }))
      ];
    });
  });
}
