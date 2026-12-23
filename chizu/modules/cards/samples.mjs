// 範例：兩副牌組，每種題型各有幾張。到期時間排在今天前後，一加進來就能試著複習
import { cardsOf } from './model.mjs';
import { shortId } from '../../core/id.mjs';
const S = (days, stability, lapses = 0) => ({ days, stability, lapses });
const JP = [
  ['食べる[たべる]', '吃', '朝ご飯を食べる。', S(-1, 9)], ['準備[じゅんび]', '準備', '旅行の準備をしておく。', S(0, 6)], ['連絡[れんらく]', '聯絡', '後で連絡します。', S(-2, 14, 1)], ['約束[やくそく]', '約定', '友達と約束がある。', S(0, 21)], ['経験[けいけん]', '經驗', 'いい経験になった。', S(2, 12)], ['説明[せつめい]', '說明', '先生が説明した。', S(4, 18)], ['都合[つごう]', '方便、情況', '都合が悪い。', S(1, 4, 6)], ['習慣[しゅうかん]', '習慣', '早起きの習慣。', null], ['景色[けしき]', '風景', '山の景色がきれいだ。', null], ['相談[そうだん]', '商量', '親に相談する。', null]
];
const MORE = [{ type: 'cloze', text: '旅行の前に、ホテルを予約{{c1::しておく::事先做好}}。', extra: '〜ておく：為了之後，先把事情做好' }, { type: 'cloze', text: '窓を開けた{{c1::まま::維持那個狀態}}、寝てしまった。', extra: '〜たまま：維持某個狀態去做另一件事' }, { type: 'choice', front: '「開ける」的讀音是哪一個？', options: ['あける', 'あげる', 'つける', 'かける'], answer: [0] }, { type: 'type', front: '「圖書館」的日文假名', back: 'としょかん', extra: '図書館[としょかん]' }];
const GAME = [{ type: 'basic', front: '法線貼圖存的是什麼？', back: '每個像素的**表面方向**', extra: 'RGB 三個通道對應 X、Y、Z' }, { type: 'cloze', text: 'PBR 材質最基本的三張圖：{{c1::基本色}}、{{c2::粗糙度}}、{{c3::金屬度}}' }, { type: 'basic', front: '兩個向量的內積怎麼算？', back: '$$\\vec{a}\\cdot\\vec{b}=|a||b|\\cos\\theta$$', extra: '等於 0 就是互相垂直' }, { type: 'spell', front: '算繪（英文）', back: 'render', lang: 'en-US' }];
export default function cardSamples({ create, day, at, ids }) {
  const jp = ids.deckJP = create('deck', { title: '日文 N3', color: 'taro', order: 0, perDay: 6, lang: null }).id, game = create('deck', { title: '遊戲美術', color: 'matcha', order: 1, perDay: 5 }).id; let n = 0;
  const sec = (d) => Math.round(Date.parse(at(d, '20:30')) / 1000), put = (deckId, spec, s, tags) => { const made = cardsOf(spec), group = made.length > 1 ? 'g_' + shortId(8) : null; for (const c of made) { const gap = s ? Math.max(1, Math.round(s.stability)) : 0, last = s ? s.days - gap : 0; create('card', { ...c, group, deckId, tags, order: n++, due: s ? at(s.days, '04:00') : at(0, '04:00'), srs: s ? { state: 'review', stability: s.stability, difficulty: 5 + Math.min(4, s.lapses), reps: 3 + s.lapses, lapses: s.lapses, learningSteps: 0, scheduledDays: gap, elapsedDays: 0, lastReview: at(last, '20:30') } : null, log: s ? [[sec(last - 4), 3, 1, 0, 9000], [sec(last - 3), s.lapses ? 1 : 3, 3, 2, 7000], [sec(last), 3, gap, 2, 6000]] : [] }); } };
  for (const [front, back, extra, s] of JP) put(jp, { type: 'basic', front, back, extra, lang: 'ja-JP' }, s, ['單字']); MORE.forEach((c, i) => put(jp, c, i ? null : S(0, 5), ['文法'])); GAME.forEach((c, i) => put(game, c, i ? null : S(0, 8), []));
}
