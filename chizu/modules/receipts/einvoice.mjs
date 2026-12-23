// 台灣電子發票證明聯上的兩個 QR。左邊那個有號碼、日期、總額與前幾項；右邊用 ** 開頭，接著列其餘的品項。純函式。
const LEFT = /^([A-Z]{2}\d{8})(\d{3})(\d{2})(\d{2})(\d{4})([0-9A-Fa-f]{8})([0-9A-Fa-f]{8})(\d{8})(\d{8})/;
export const isLeft = (t) => LEFT.test(String(t || '').trim());
export const isRight = (t) => /^\*\*/.test(String(t || '').trim());

function decode64(s) {
  try {
    const b = Uint8Array.from(atob(s.replace(/\s/g, '')), (c) => c.charCodeAt(0));
    return new TextDecoder().decode(b);
  } catch {
    return '';
  }
}
const broken = (s) => /\ufffd/.test(s) || /[\u0080-\u009f]/.test(s);
/** 品名:數量:單價:品名:數量:單價…（品名裡偶爾也有冒號，所以從數字那兩格往回認） */
export function itemsIn(text) {
  const p = String(text || '')
      .split(':')
      .map((x) => x.trim()),
    out = [];
  let name = [];
  for (let i = 0; i < p.length; i++) {
    const q = p[i],
      u = p[i + 1];
    if (name.length && /^-?\d+(?:\.\d+)?$/.test(q) && u !== undefined && /^-?\d+(?:\.\d+)?$/.test(u)) {
      const n = name.join(':');
      if (n && !broken(n)) out.push({ name: n.slice(0, 80), qty: +q, price: Math.round(+q * +u * 100) / 100 });
      name = [];
      i++;
    } else if (q) name.push(q);
  }
  return out;
}
/** 掃到的幾段文字 → 發票。沒有左邊那個就回 null（右邊單獨一個沒有金額） */
export function readInvoice(texts) {
  const list = texts.map((t) => String(t || '').trim()),
    left = list.find(isLeft),
    right = list.find(isRight);
  if (!left) return null;
  const m = LEFT.exec(left),
    year = +m[2] + 1911;
  const rest = left.slice(77).split(':'),
    kinds = +rest[3] || +rest[2] || 0,
    code = rest[4] ?? '',
    tail = (t) => (code === '2' ? decode64(t) : t),
    body = [tail(rest.slice(5).join(':')), right ? tail(right.slice(2).replace(/^:/, '')) : ''].filter(Boolean).join(':'),
    items = itemsIn(body),
    sum = items.reduce((s, x) => s + x.price, 0),
    total = parseInt(m[7], 16) || parseInt(m[6], 16);
  return {
    invoice: `${m[1].slice(0, 2)}-${m[1].slice(2)}`,
    date: +m[3] >= 1 && +m[3] <= 12 && +m[4] >= 1 && +m[4] <= 31 ? `${year}-${m[3]}-${m[4]}` : null,
    total,
    seller: m[9],
    buyer: m[8] === '00000000' ? '' : m[8],
    currency: 'TWD',
    items,
    missing: Math.max(0, kinds - items.length),
    balanced: !items.length || Math.abs(sum - total) < 1.5
  };
}
