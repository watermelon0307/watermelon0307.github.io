// 範例收據：在畫布上畫出來的，不是真的店家單據。
import { blobs } from '../../core/blobs.mjs';

async function paper(shop, lines, total, date) {
  if (typeof document === 'undefined') return null;
  const W = 420,
    H = Math.max(600, 330 + lines.length * 44),
    c = document.createElement('canvas');
  c.width = W + 60;
  c.height = H + 60;
  const g = c.getContext('2d');
  g.fillStyle = '#d9cbb4';
  g.fillRect(0, 0, c.width, c.height);
  g.translate(c.width / 2, c.height / 2);
  g.rotate(-0.012);
  g.translate(-W / 2, -H / 2);
  g.shadowColor = 'rgba(60,45,30,.25)';
  g.shadowBlur = 22;
  g.shadowOffsetY = 8;
  g.fillStyle = '#fdfcf8';
  g.fillRect(0, 0, W, H);
  g.shadowColor = 'transparent';
  const f = (s, w = 400) => {
      g.font = `${w} ${s}px "Noto Sans TC","PingFang TC",sans-serif`;
    },
    row = (l, r, y) => {
      g.textAlign = 'left';
      g.fillText(l, 40, y);
      g.textAlign = 'right';
      g.fillText(r, W - 40, y);
    },
    dash = (y) => {
      g.strokeStyle = '#b9b2a6';
      g.setLineDash([6, 5]);
      g.beginPath();
      g.moveTo(40, y);
      g.lineTo(W - 40, y);
      g.stroke();
    };
  g.fillStyle = '#3b352e';
  g.textAlign = 'center';
  f(32, 600);
  g.fillText(shop, W / 2, 70);
  f(20);
  g.fillText(date.replaceAll('-', '/'), W / 2, 108);
  dash(136);
  f(24);
  lines.forEach(([n, p], i) => row(n, String(p), 182 + i * 44));
  const y = 176 + lines.length * 44;
  dash(y);
  f(30, 600);
  row('總計', String(total), y + 54);
  f(18);
  g.textAlign = 'center';
  g.fillText('謝謝光臨', W / 2, H - 48);
  const b = await new Promise((ok) => c.toBlob(ok, 'image/jpeg', 0.86));
  return b && { id: await blobs.put(b, { name: `${shop}.jpg` }), name: `${shop}.jpg`, mime: 'image/jpeg', size: b.size };
}
export default async function samples({ create, day }) {
  const make = async (shop, lines, d, more) => {
    const total = lines.reduce((s, l) => s + l[1], 0),
      file = await paper(shop, lines, total, day(d));
    return create('receipt', {
      title: shop,
      shop,
      date: day(d),
      total,
      currency: 'TWD',
      items: lines.map(([name, price]) => ({ name, qty: 1, price })),
      files: file ? [file] : [],
      state: 'done',
      ...more
    });
  };
  await make(
    '巷口文具行',
    [
      ['方格筆記本', 85],
      ['中性筆 0.5', 45],
      ['紙膠帶', 60]
    ],
    0,
    { state: 'new', category: '學習' }
  );
  await make('青田電器', [['電鍋 6 人份', 2990]], -40, { category: '居家', warrantyUntil: day(325) });
  await make(
    '小島服飾',
    [
      ['針織外套', 1290],
      ['襪子', 120]
    ],
    -5,
    { category: '服飾', returnUntil: day(2) }
  );
}
