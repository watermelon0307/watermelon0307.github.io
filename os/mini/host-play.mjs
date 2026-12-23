// AI 主持人：遊戲中的一頁。五種玩法共用外框（題目、紀錄、底下的輸入列），各自的部分在 VIEW。
// 謎底、我的詞、投票都另外問伺服器（host_mine），同步的資料裡沒有；結束後才會一起公開。
import { avatar, btn, chips, empty, h, icon, name, paint } from '../social/kit.mjs';
import { rpc } from '../social/net.mjs';
import { askConsent, askHost } from '../social/actions.mjs';
import { ANSWER, LEVEL, act, byline, label, say, who } from './host-kit.mjs';

export function play(app, id, again) {
  const s = app.store;
  return app.page((v) => {
    let mine = {}, stamp = '', kind = 'ask', text = '', peek = false, thinking = false; const get = () => s.get(id), turns = () => s.list('turn', { parent: id, sort: (a, b) => a.made - b.made });
    const own = async () => { const x = get(); if (!x) return; const now = [x.data.round, x.data.phase, x.state].join(); if (now === stamp) return; stamp = now; try { mine = await rpc('host_mine', { p_game: id }); } catch { stamp = ''; } v.redraw(); };
    const lead = (x) => x.author === app.me || app.lead || x.data.host === app.me;
    const run = (what, o) => app.run(async () => { await act(app, id, what, o); });
    const down = () => setTimeout(() => v.alive && v.body.scrollTo({ top: 1e6, behavior: 'smooth' }), 80);

    // ---------- 輸入列 ----------
    const box = h('textarea', { rows: 1, maxlength: 200, 'aria-label': '輸入', oninput: () => { text = box.value; box.style.height = 'auto'; box.style.height = Math.min(110, box.scrollHeight) + 'px'; go.disabled = !text.trim(); } });
    const send = app.run(async () => {
      const t = text.trim(), x = get(); if (!t || !x) return; box.value = text = ''; box.style.height = ''; go.disabled = true;
      try {
        if (x.data.by === 'ai' && ['soup', 'word'].includes(x.data.t)) { if (!await askConsent(app.stage, { room: app.room.id, feature: 'host' })) throw Object.assign(new Error(''), { code: 'CANCEL' }); down(); await askHost(id, kind, t); await s.sync(); } else { await say(app, id, ['soup', 'word'].includes(x.data.t) ? kind : 'say', t); }
        down();
      } catch (e) { if (v.alive && !text) { box.value = text = t; go.disabled = false; } s.sync().catch(() => {}); throw e; }
    });
    const go = h('button.so-ib.go', { 'aria-label': '送出', disabled: true, onclick: send }, icon('send'));
    const pick = h('div.pick', { role: 'radiogroup', 'aria-label': '這句話是' }), whole = h('div.hg-bar', { key: 'bar' }, pick, h('div.box', box, go));   // 整條只做一次：重畫時不搬動，打到一半的字與焦點都留著
    const bar = (hint, two) => { box.placeholder = hint; pick.hidden = !two; paint(pick, two && [['ask', '提問'], ['guess', '猜答案']].map(([k, t]) => h('button', { key: k, role: 'radio', 'aria-checked': kind === k, onclick: () => { kind = k; v.redraw(); } }, t))); return whole; };

    // ---------- 零件 ----------
    const face = (x) => h('header.hg-face', { key: 'face', class: 'k-' + x.data.t }, h('small', byline(app, x) + (x.data.by === 'ai' && x.data.lv ? '・' + LEVEL[x.data.lv - 1]?.[1] : '')), h('h2', x.title), x.body && h('p', x.body));
    const head = (title, more) => h('h3.hg-h', title, more);
    const speech = (t, tail) => h('div.hg-turn', { key: t.id }, avatar(app.room.person(t.author), 32), h('div', h('small', who(app, t.author) + (t.data.k === 'guess' ? '・猜答案' : '')), h('p', t.body), tail));
    const hints = (x) => x.data.hints?.length > 0 && h('section.hg-sec', { key: 'hints' }, head('提示'), h('ol', x.data.hints.map((t) => h('li', t))));
    const faces = (ids) => h('div.hg-faces', ids.map((p) => h('span', { key: p }, avatar(app.room.person(p), 44), h('small', name(who(app, p))))));

    const VIEW = {
      soup(x) {
        const d = x.data, list = turns(), over = x.state === 'done', V = x.vault || {}, host = d.by === 'me' && d.host === app.me;
        const answer = (t) => (t.data.a ? h('p.a', { class: 'is-' + t.data.a }, h('b', ANSWER[t.data.a]), t.data.say && h('span', t.data.say)) : t.data.wait ? h('p.a.wait', { role: 'status' }, '主持人思考中…')
          : host && !over ? h('div.hg-judge', { role: 'group', 'aria-label': '回答' }, Object.entries(ANSWER).map(([a, l]) => h('button', { key: a, onclick: app.run(async () => { if (a === 'hit' && !await app.stage.confirm({ title: '對方猜中了？', text: '這一局會結束並公開答案。', ok: '猜中了' })) return; await act(app, id, 'judge', { a }, t.id); }) }, l))) : h('p.a.wait', '等主持人回答'));
        const left = d.by === 'ai' && !over && d.left != null;
        v.foot(over ? next(x) : host ? [btn('公開答案', reveal), btn('給提示', run('hint'), { kind: 'main', icon: 'lightbulb', disabled: d.hints.length >= (mine.secret?.hints?.length ?? 9) })] : left && d.left <= 0 ? btn('公開答案', reveal, { kind: 'main' }) : bar(kind === 'guess' ? '說出你的答案' : '問一個是非題', true));
        return [face(x),
          (over ? V.truth || V.answer : host && mine.secret) && h('section.hg-truth', { key: 'truth' }, h('button', { 'aria-expanded': over || peek, disabled: over, onclick: () => { peek = !peek; v.redraw(); } }, h('small', over ? '答案' : '答案（僅你可見）'), !over && icon(peek ? 'eye-off' : 'eye')),
            (over || peek) && h('p', (over ? V : mine.secret).truth || (over ? V : mine.secret).answer), over && d.win && h('em', who(app, d.win) + '猜中了')),
          hints(x),
          list.length ? h('section.hg-sec', { key: 'log' }, head('提問 ' + list.length, left && h('span', '剩 ' + d.left + ' 次')), list.map((t) => speech(t, answer(t)))) : !over && h('p.hg-none', { key: 'none' }, host ? '等大家提問' : '還沒有人提問')];
      },
      lies(x) {
        const d = x.data, over = x.state === 'done', shown = d.phase === 'show' || over, last = d.show[d.show.length - 1];
        const votes = (r, i) => Object.entries(r.votes || {}).filter(([, k]) => String(k) === String(i)).map(([p]) => p);
        if (over) { const top = Object.entries(d.score || {}).sort((a, b) => b[1] - a[1]); v.foot(next(x)); return [face(x), h('section.hg-sec', { key: 'score' }, head('猜中題數'), top.length ? top.map(([p, n]) => h('div.hg-turn.one', { key: p }, avatar(app.room.person(p), 32), h('b', name(who(app, p))), h('strong', n + ' / ' + d.show.length))) : h('p.hg-none', '沒有人作答')),
          h('section.hg-sec', { key: 'all' }, head('每一題的假話'), h('ol', d.show.map((r) => h('li', r.s[r.lie], h('small', r.why)))))]; }
        v.foot(shown ? btn(d.round + 1 < d.rounds ? '下一題' : '看結果', run('next'), { kind: 'main' }) : btn('揭曉', run('show'), { kind: 'main', disabled: !d.voted.includes(app.me) }));
        return [face(x), h('section.hg-sec', { key: 'q' + d.round }, head('第 ' + (d.round + 1) + ' 題', h('span', '共 ' + d.rounds + ' 題')),
          h('div.hg-three', { role: 'radiogroup', 'aria-label': '哪一句是假的' }, d.now.map((t, i) => h('button', { key: i, role: 'radio', 'aria-checked': mine.vote === String(i), disabled: shown, class: shown && (last.lie === i ? 'lie' : 'true'), onclick: app.run(async () => { await act(app, id, 'vote', { v: String(i) }); mine = { ...mine, vote: String(i) }; v.redraw(); }) }, h('span', t), shown ? h('small', last.lie === i ? '假的' : '真的', votes(last, i).length > 0 && '・' + votes(last, i).map((p) => who(app, p)).join('、') + '選這句') : null))),
          shown ? h('p.hg-why', last.why) : h('p.so-note', { style: { margin: '14px 0 0' } }, d.voted.length + ' 人已選'))];
      },
      spy(x) {
        const d = x.data, over = x.state === 'done', on = d.play.filter((p) => !d.out.includes(p)), inn = d.play.includes(app.me), alive = on.includes(app.me), V = x.vault || {}, list = turns(), now = list.filter((t) => t.data.r === d.round), said = now.some((t) => t.author === app.me);
        const word = mine.word && !over && h('section.hg-truth', { key: 'word' }, h('button', { 'aria-expanded': peek, onclick: () => { peek = !peek; v.redraw(); } }, h('small', '我的詞（僅你可見）'), icon(peek ? 'eye-off' : 'eye')), peek && h('p', mine.word));
        const rounds = d.show.length > 0 && h('section.hg-sec', { key: 'past' }, head('投票結果'), d.show.map((r) => h('div.hg-round', { key: r.r }, h('b', '第 ' + r.r + ' 輪'), h('span', r.out ? who(app, r.out) + '出局' : '同票，無人出局'), h('small', Object.entries(r.votes || {}).map(([p, t]) => who(app, p) + ' → ' + who(app, t)).join('、')))));
        if (d.phase === 'join') { const n = d.play.length; v.foot(inn ? [btn('退出', run('leave')), btn(n < 3 ? '還差 ' + (3 - n) + ' 人' : '開始', run('start'), { kind: 'main', disabled: n < 3 })] : btn('加入', run('join'), { kind: 'main' })); return [face(x), h('section.hg-sec', { key: 'in' }, head('已加入 ' + n + ' 人'), n ? faces(d.play) : h('p.hg-none', '還沒有人加入'))]; }
        if (over) { v.foot(next(x)); return [face(x), h('section.hg-truth.open', { key: 'end' }, h('small', d.won === 'team' ? '找到臥底了' : '臥底獲勝'), h('p', who(app, V.spy)), h('em', '臥底：' + (V.words?.[V.spy] || '') + '・其他人：' + (Object.entries(V.words || {}).find(([p]) => p !== V.spy)?.[1] || ''))), rounds, h('section.hg-sec', { key: 'log' }, head('大家的描述'), list.map((t) => speech(t)))]; }
        const vote = d.phase === 'vote';
        v.foot(vote ? lead(x) && d.voted.length >= 2 && d.voted.length < on.length ? btn('提前計票', run('next')) : [] : alive && !said ? bar('描述你的詞') : lead(x) && now.length ? btn('開始投票', run('next')) : []);
        return [face(x), word, h('section.hg-sec', { key: 'r' + d.round }, head('第 ' + d.round + ' 輪描述', h('span', now.length + ' / ' + on.length)), now.length ? now.map((t) => speech(t)) : h('p.hg-none', '還沒有人描述')),
          vote && h('section.hg-sec', { key: 'vote' }, head('誰是臥底？', h('span', d.voted.length + ' / ' + on.length + ' 已投')), alive ? chips(on.filter((p) => p !== app.me).map((p) => [p, who(app, p)]), mine.vote ?? null, app.run2((p) => act(app, id, 'vote', { v: p }).then(() => { mine = { ...mine, vote: p }; v.redraw(); })), { label: '投給誰' }) : h('p.hg-none', '你已出局，等結果')), rounds];
      },
      talk(x) {
        const d = x.data, over = x.state === 'done', here = turns().filter((t) => over || t.data.r === d.round), wait = here.some((t) => t.data.wait), can = d.by === 'ai' && d.left > 0 && here.some((t) => t.data.k === 'say');
        if (over) { v.foot(next(x)); const qs = x.vault?.qs || []; return [face(x), qs.map((q, i) => { const l = here.filter((t) => t.data.r === i && (t.body || t.data.say)); return l.length ? h('section.hg-sec', { key: i }, head(q), l.map(one)) : null; })]; }
        v.foot(bar('說說你的'));
        return [h('header.hg-face.k-talk', { key: 'q' + d.round }, h('small', x.title + '・' + (d.round + 1) + ' / ' + d.rounds), h('h2', d.now)),
          h('div.hg-acts', { key: 'acts' }, d.by === 'ai' && btn(wait || thinking ? '思考中…' : 'AI 追問', app.run(async () => { if (!await askConsent(app.stage, { room: app.room.id, feature: 'host' })) return; thinking = true; v.redraw(); try { await askHost(id, 'follow', ''); await s.sync(); down(); } finally { thinking = false; v.redraw(); } }), { small: true, icon: 'sparkles', disabled: !can || wait || thinking }), btn(d.round + 1 < d.rounds ? '下一題' : '結束討論', run('next'), { small: true, icon: 'arrow-right' })),
          here.length ? h('section.hg-sec', { key: 'log' }, here.map(one)) : h('p.hg-none', { key: 'none' }, '還沒有人回答')];
      }
    };
    VIEW.word = VIEW.soup;
    const one = (t) => (t.data.k === 'follow' ? t.data.say ? h('p.hg-ask', { key: t.id }, h('small', 'AI 主持人'), t.data.say) : h('p.hg-none', { key: t.id, role: 'status' }, '主持人思考中…') : speech(t));
    const next = (x) => btn('再來一局', () => { v.close(); again(x.data.t); }, { kind: 'main', icon: 'repeat' });
    const reveal = app.run(async () => { if (await app.stage.confirm({ title: '公開答案？', text: '這一局會結束，不能再繼續。', ok: '公開' })) await act(app, id, 'open'); });
    app.run2 ||= (fn) => (a) => { Promise.resolve(fn(a)).catch((e) => app.stage.fail(e)); };

    v.title(label(get() || { data: {} }), { sub: app.room.title });
    v.right(app.more(() => { const x = get(); return x ? [x.state !== 'done' && lead(x) && { icon: 'eye', label: '結束這一局', run: reveal }, lead(x) && { icon: 'trash', label: '刪除', bad: true, run: async () => { if (!await app.stage.confirm({ title: '刪除這一局？', text: '所有人的提問與回答都會刪除。', ok: '刪除', danger: true })) return; v.close(); s.drop(id).catch((e) => app.stage.fail(e)); } }] : []; }, { share: get }));
    v.on(s.on(own)); own();
    v.draw(() => { const x = get(); if (!x) { v.foot(); return empty({ icon: 'gamepad', title: '這一局已經刪除', action: { label: '返回', onclick: () => v.close(), kind: 'ghost' } }); } return h('div.hg-page', { 'data-no-hans': '' }, VIEW[x.data.t]?.(x)); });
  });
}
