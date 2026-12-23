/* chizu
{
  "id": "typing-practice", "name": "鍵盤練習", "version": "1.0.0", "author": "芝芝", "icon": "keyboard", "chizu": ">=1.0.0",
  "desc": "一次一句，看得到速度和正確率。英文、中文、數字都有。",
  "widgets": [{ "id": "line", "name": "鍵盤練習", "desc": "打完一句就換下一句", "sizes": ["m", "l"] }]
}
*/
const TEXT = {
  en: ['The quick brown fox jumps over the lazy dog.', 'Pack my box with five dozen liquor jugs.', 'A journey of a thousand miles begins with a single step.', 'Practice makes progress, not perfect.', 'Good things take time, so keep going.', 'Every cloud has a silver lining.', 'Sphinx of black quartz, judge my vow.', 'Better late than never, but never late is better.'],
  zh: ['今天也慢慢來，把一件事做好就好。', '下雨的時候，窗邊的位子最舒服。', '先寫下來，再想要不要做。', '練習不用很久，每天一點點就會變快。', '把桌面收乾淨，心情也會跟著變好。', '貓咪躺在鍵盤上，所以今天打字比較慢。'],
  num: ['0912-345-678', '3.14159 26535 89793', '$1,280 x 3 = $3,840', '2026/12/24 18:30', '(5 + 7) * 12 = 144', '#FFD66B  #A9CBE0  #C3D69F']
};
const pick = (k, not) => { const l = TEXT[k].filter((t) => t !== not); return l[Math.floor(Math.random() * l.length)]; }, chars = (s) => [...s];
function score(text, typed, ms) { const a = chars(text), b = chars(typed), ok = b.filter((c, i) => c === a[i]).length, min = Math.max(ms, 1000) / 60000; return { rate: b.length ? Math.round((ok / b.length) * 100) : 100, speed: Math.round(ok / min) }; }
chizu.widget('line', {
  async start(me) { const s = me.state; s.kind = me.cfg?.kind || 'en'; s.text ||= pick(s.kind); s.typed ||= ''; s.best = (await chizu.store.get('best', {})) || {}; },
  view(me) {
    const { kind, text, typed, last, best } = me.state, a = chars(text), b = chars(typed), parts = a.map((c, i) => (i < b.length ? (b[i] === c ? { text: c, dim: true } : { text: c === ' ' ? '␣' : c, tone: 'red', under: true }) : i === b.length ? { text: c, mark: true } : { text: c }));
    return ui.col([ui.seg('kind', [{ v: 'en', label: '英文' }, { v: 'zh', label: '中文' }, { v: 'num', label: '數字' }], { value: kind, label: '練習什麼' }), ui.rich(parts, { size: 'l', mono: kind !== 'zh' }), ui.input('type', { key: 'type' + me.state.turn, value: typed, placeholder: '照著上面打', mono: kind !== 'zh', label: '', focus: !!me.state.turn }),
      ui.row([ui.text(last ? `這句 每分鐘 ${last.speed} 字・正確 ${last.rate}%` : '打第一個字就開始計時', { size: 's', dim: true }), ui.space(), best[kind] && ui.text(`最快 ${best[kind]}`, { size: 's', dim: true }), ui.button('換一句', 'next', { small: true, kind: 'plain', icon: 'refresh-cw' })], { wrap: true })]);
  },
  on: {
    kind(me, k) { Object.assign(me.state, { kind: k, text: pick(k), typed: '', from: 0, last: null }); return me.setCfg({ kind: k }); },
    next(me) { Object.assign(me.state, { text: pick(me.state.kind, me.state.text), typed: '', from: 0, turn: (me.state.turn || 0) + 1 }); },
    async type(me, v) {
      const s = me.state; if (!s.from && v) s.from = Date.now(); s.typed = chars(v).slice(0, chars(s.text).length).join(''); if (chars(s.typed).length < chars(s.text).length) return;
      s.last = score(s.text, s.typed, Date.now() - s.from); if (s.last.rate >= 90 && s.last.speed > (s.best[s.kind] || 0)) { s.best = { ...s.best, [s.kind]: s.last.speed }; await chizu.store.set('best', s.best); } Object.assign(s, { text: pick(s.kind, s.text), typed: '', from: 0, turn: (s.turn || 0) + 1 });
    }
  }
});
