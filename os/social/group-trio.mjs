// 三人小群：你、一位好友、你的一個 AI 角色。另外開一個新的群，原本的私聊不動，角色也讀不到。
// 角色要等兩個人在新的群裡都同意，才讀得到同意之後的文字（沿用聊天室的 AI 授權）。
//   openTrio(stage, { peer, characters, create })   // characters() 給我的角色；create(角色) 真的去建立
import { h, icon, btn, avatar, name, empty, waiting } from './kit.mjs';
import { me } from './net.mjs';
import './group-kit.mjs';   // 樣式

export function openTrio(stage, { peer, characters, create }) {
  return stage.push((v) => {
    let all = null, pick = null, find = ''; v.title('三人小群');
    const face = (c) => ({ id: 'ai:' + c.id, nickname: c.name, avatar: c.avatar });
    characters().then((x) => { all = x; if (x.length === 1) pick = x[0]; v.redraw(); }, (e) => { all = []; stage.fail(e); v.redraw(); });
    v.draw(() => {
      if (!all) return waiting();
      if (!all.length) { v.foot(); return empty({ icon: 'user-plus', title: '還沒有角色', text: '先到聊天新增一個角色，再回來開小群。' }); }
      v.foot(btn('建立', stage.run(async () => { if (pick) await create(pick); }), { kind: 'main', block: true, disabled: !pick }));
      return [h('div.gt-top', { key: 'top' }, avatar(me(), 74), h('span.mid', { key: pick?.id || 'none', class: !pick && 'none' }, pick ? avatar(face(pick), 92) : icon('plus', 28)), avatar(peer, 74)),
        h('p.gt-names', { key: 'names' }, '你、', name(pick ? pick.name : '一個角色'), '、', name(peer.remark || peer.nickname)),
        h('div.gt-grid', { key: 'grid', role: 'radiogroup', 'aria-label': '選擇角色' }, all.map((c) => h('button', { key: c.id, role: 'radio', 'aria-checked': c === pick, onclick: () => { pick = c; v.redraw(); } }, avatar(face(c), 56), h('b', name(c.name))))),
        h('p.gt-note', { key: 'note' }, '會另外開一個群。你們兩位都同意後，角色才讀得到之後的訊息；原本的私聊不會給角色看。')];
    });
  });
}
