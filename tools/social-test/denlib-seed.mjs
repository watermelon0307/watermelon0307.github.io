// 四十部像真的一樣的作品；拿來看畫面和測試
export const day = (n) => { const d = new Date(Date.now() - n * 864e5); return d.toISOString().slice(0, 10); };
const Y = new Date().getFullYear(), W = (title, kind, state, o = {}) => ({ title, kind, state, ...o });
export const WORKS = [
  W('葬送的芙莉蓮', 'anime', 'doing', { alt: '葬送のフリーレン／Frieren', creator: '山田鐘人', progress: 12, total: 28, unit: 'ep', started: day(40), tags: ['奇幻', '治癒', '旅行'], year: 2023, roles: [{ name: '芙莉蓮' }, { name: '費倫' }, { name: '修塔爾克' }] }),
  W('藥師少女的獨語', 'novel', 'doing', { creator: '日向夏', progress: 7, unit: 'vol', tags: ['推理', '宮廷'], started: day(90) }),
  W('黃泉使者', 'manga', 'doing', { creator: '荒川弘', progress: 68, total: 82, unit: 'ch', tags: ['熱血'] }),
  W('薩爾達傳說 王國之淚', 'game', 'doing', { creator: '任天堂', progress: 86, unit: 'hour', year: 2023, tags: ['開放世界'] }),
  W('重啟人生', 'series', 'doing', { creator: '笨蛋節奏', progress: 4, total: 10, unit: 'ep', year: 2023, tags: ['日劇', '療癒'] }),
  W('排球少年!!', 'manga', 'done', { creator: '古舘春一', progress: 402, total: 402, unit: 'ch', rating: 10, finished: Y + '-08-19', again: 2, tags: ['運動', '群像'], say: '每一個輸掉的人都被好好寫完了。' }),
  W('孤獨搖滾！', 'anime', 'done', { creator: 'はまじあき', total: 12, unit: 'ep', rating: 9, finished: Y + '-03-02', tags: ['音樂', '日常'] }),
  W('三體', 'novel', 'done', { creator: '劉慈欣', rating: 9, finished: Y + '-05', year: 2008, tags: ['科幻'] }),
  W('沙丘：第二部', 'film', 'done', { creator: '丹尼·維勒納夫', rating: 8, finished: Y + '-03-09', year: 2024, tags: ['科幻'] }),
  W('寄生上流', 'film', 'done', { creator: '奉俊昊', rating: 9, finished: (Y - 1) + '-02-10', year: 2019 }),
  W('進擊的巨人', 'anime', 'done', { creator: '諫山創', total: 94, unit: 'ep', rating: 10, finished: (Y - 1) + '-11-05', again: 1, tags: ['熱血', '群像'] }),
  W('夏目友人帳', 'manga', 'hold', { creator: '綠川幸', progress: 24, total: 31, unit: 'vol', tags: ['治癒', '妖怪'] }),
  W('魔道祖師', 'drama', 'done', { creator: '墨香銅臭', total: 58, unit: 'ep', rating: 10, finished: (Y - 1) + '-07-14', again: 3, tags: ['古風', 'BL'] }),
  W('空洞騎士', 'game', 'hold', { creator: 'Team Cherry', progress: 31, unit: 'hour', tags: ['類銀河戰士惡魔城'] }),
  W('艾爾登法環', 'game', 'done', { creator: 'FromSoftware', progress: 142, unit: 'hour', rating: 9, finished: (Y - 2) + '-06-01', year: 2022 }),
  W('BADモード', 'music', 'done', { creator: '宇多田光', rating: 9, finished: (Y - 1) + '-01', year: 2022 }),
  W('海邊的卡夫卡', 'novel', 'done', { creator: '村上春樹', rating: 7, finished: (Y - 2) + '-09', year: 2002 }),
  W('百年孤寂', 'novel', 'want', { creator: '馬奎斯', year: 1967 }), W('灌籃高手 THE FIRST', 'film', 'done', { rating: 10, finished: (Y - 1) + '-01-14', year: 2022, creator: '井上雄彥', tags: ['運動'] }),
  W('鏈鋸人', 'manga', 'want', { creator: '藤本樹' }), W('我推的孩子', 'manga', 'done', { creator: '赤坂明', total: 166, unit: 'ch', rating: 6, finished: Y + '-11-14' }),
  W('不時輕聲地以俄語遮羞的鄰座艾莉同學', 'anime', 'drop', { progress: 3, total: 12, unit: 'ep' }), W('黑暗榮耀', 'series', 'done', { total: 16, unit: 'ep', rating: 8, finished: (Y - 1) + '-03-12', creator: '金銀淑', tags: ['韓劇'] }),
  W('想見你', 'series', 'done', { total: 13, unit: 'ep', rating: 9, finished: (Y - 3) + '-02', tags: ['台劇'] }), W('花束般的戀愛', 'film', 'done', { rating: 8, finished: (Y - 1) + '-02-14', year: 2021, creator: '坂元裕二' }),
  W('迷宮飯', 'anime', 'done', { total: 24, unit: 'ep', rating: 9, finished: Y + '-06-14', creator: '九井諒子', tags: ['奇幻', '日常'] }), W('天官賜福', 'drama', 'want', { creator: '墨香銅臭' }),
  W('86－不存在的戰區－', 'novel', 'want', { creator: '安里朝都' }), W('Everything Everywhere All at Once', 'film', 'done', { rating: 9, finished: (Y - 2) + '-05-01', year: 2022, creator: 'Daniels', alt: '媽的多重宇宙' }),
  W('ヴァイオレット・エヴァーガーデン', 'anime', 'done', { total: 13, unit: 'ep', rating: 8, finished: (Y - 3) + '-08-20', alt: '紫羅蘭永恆花園', creator: '京都アニメーション', tags: ['治癒'] }),
  W('傲慢與偏見', 'novel', 'done', { creator: 'Jane Austen', rating: 8, year: 1813 }), W('ONE PIECE', 'manga', 'hold', { creator: '尾田榮一郎', progress: 1050, unit: 'ch', alt: '航海王／海賊王' }),
  W('間諜家家酒', 'anime', 'want', { alt: 'SPY×FAMILY' }), W('星露谷物語', 'game', 'done', { creator: 'ConcernedApe', progress: 210, unit: 'hour', rating: 10, finished: (Y - 2) + '-12-31', tags: ['治癒'] }),
  W('Hades', 'game', 'want', { creator: 'Supergiant' }), W('機智醫生生活', 'series', 'want', { total: 12, unit: 'ep' }), W('怪獸 8 號', 'anime', 'done', { total: 12, unit: 'ep', rating: 6, finished: Y + '-06-29' }),
  W('城市獵人', 'manga', 'want', { creator: '北条司' }), W('First Love', 'music', 'done', { creator: '宇多田光', year: 1999, rating: 10, finished: '2019-12' }), W('只有我知道的事', 'novel', 'doing', { progress: 120, total: 320, unit: 'page', private: true, creator: '佚名' }),
  W('杖與劍的魔劍譚', 'anime', 'done', { total: 12, unit: 'ep', rating: 7, finished: Y + '-09-27' }), W('名偵探柯南：百萬美元的五稜星', 'film', 'done', { rating: 6, finished: Y + '-06-12', year: 2024 })
];
export const seed = async (a, works = WORKS) => { const list = works.map((w) => ({ id: crypto.randomUUID(), ...w })); for (let i = 0; i < list.length; i += 200) await a.rpc('works_put', { p_items: list.slice(i, i + 200) }); return list; };
/** 畫一張像書封的圖（測試裡當成照片） */
export const PAINT = `(kind) => { const c = document.createElement('canvas'); c.width = 420; c.height = 600; const g = c.getContext('2d'), s = g.createLinearGradient(0, 0, 0, 600);
  if (kind === 1) { s.addColorStop(0, '#2B3A55'); s.addColorStop(.55, '#8AA6A3'); s.addColorStop(1, '#D9C9A3'); g.fillStyle = s; g.fillRect(0, 0, 420, 600); g.fillStyle = '#F6EFD8'; g.beginPath(); g.arc(300, 150, 46, 0, 7); g.fill(); g.fillStyle = '#1E2A33'; g.beginPath(); g.moveTo(0, 430); g.lineTo(130, 300); g.lineTo(230, 410); g.lineTo(320, 330); g.lineTo(420, 420); g.lineTo(420, 600); g.lineTo(0, 600); g.fill(); g.fillStyle = '#E9E2CC'; g.fillRect(196, 372, 10, 58); g.beginPath(); g.arc(201, 362, 11, 0, 7); g.fill(); }
  else if (kind === 2) { g.fillStyle = '#C9462C'; g.fillRect(0, 0, 420, 600); g.fillStyle = '#F3E3C2'; for (let i = 0; i < 9; i++) { g.save(); g.translate(210, 330); g.rotate(i * Math.PI / 4.5); g.beginPath(); g.ellipse(0, -120, 34, 110, 0, 0, 7); g.fill(); g.restore(); } g.fillStyle = '#1D1B1A'; g.beginPath(); g.arc(210, 330, 52, 0, 7); g.fill(); }
  else { s.addColorStop(0, '#E7D7E6'); s.addColorStop(1, '#7E93B8'); g.fillStyle = s; g.fillRect(0, 0, 420, 600); for (let i = 0; i < 70; i++) { g.fillStyle = 'rgba(255,255,255,' + (.2 + (i % 5) / 9) + ')'; g.beginPath(); g.arc((i * 97) % 420, (i * 53) % 600, 3 + (i % 6) * 4, 0, 7); g.fill(); } g.fillStyle = '#33405E'; g.fillRect(150, 260, 120, 340); g.fillStyle = '#F4D9A0'; for (let y = 280; y < 590; y += 34) for (let x = 164; x < 262; x += 30) if ((x + y) % 4) g.fillRect(x, y, 14, 18); }
  return c.toDataURL('image/jpeg', .85); }`;
/** 測試裡一直重複的動作。see＝現在看得到的：換頁之後，上一頁還留在底下 */
export const hands = (a, P = 'Profile.html') => {
  const wait = (ms) => new Promise((r) => setTimeout(r, ms)), f = () => a.frame(P), see = (sel, o) => f().locator(sel, o).filter({ visible: true }), by = (role, name) => f().getByRole(role, name == null ? {} : { name, exact: typeof name === 'string' }).filter({ visible: true }).last();
  const quiet = async () => { await f().evaluate(() => document.querySelectorAll('.so-toast').forEach((t) => t.classList.remove('on'))); await wait(320); };
  return { f, see, by, quiet,
    visit: async (hash, sel, ms = 420) => { await a.nav(P + '#' + hash); await see(sel).first().waitFor({ timeout: 20000 }); await wait(ms); },
    tap: async (role, name, ms = 380) => { await by(role, name).click(); await wait(ms); },
    toast: (text) => f().locator('.so-toast.on', { hasText: text }).waitFor({ timeout: 9000 }),
    undo: async (ms = 300) => { await f().locator('.so-toast.on button').click(); await wait(ms); },
    shut: async () => { await by('button', '關閉').click(); await wait(320); },
    back: async () => { await by('button', '返回').click(); await wait(420); },
    roll: async (y) => { await f().evaluate((y) => { const b = [...document.querySelectorAll('.so-body, .so-sb')].filter((x) => x.checkVisibility({ visibilityProperty: true })).at(-1); b.scrollTop = y; }, y); await wait(260); },
    /** 同一個畫面：手機和平板、霧和夜，四種都要乾淨 */
    every: async (name, tones = ['mist', 'night']) => { await quiet(); const bad = []; for (const [w, hh] of [[390, 844], [820, 1180]]) { await a.size(w, hh); for (const t of tones) { await a.tone(t); const r = await a.audit(P); if (r.length) bad.push([name, w, t, ...r].join(' ')); await a.shot(`denlib-${name}-${w}-${t}`); } } await a.tone('mist'); await a.size(390, 844); await wait(200); if (bad.length) throw new Error('畫面檢查：\n' + bad.join('\n')); }
  };
};
