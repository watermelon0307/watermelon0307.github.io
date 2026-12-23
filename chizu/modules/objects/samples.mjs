// 範例：一個常去的地方、一本書、一件物品，和範例裡的人連在一起。
export function samples({ create, day, ids }) {
  const place = create('place', { title: '市立美術館', address: '臺北市中山區中山北路三段 181 號', lat: 25.0724, lng: 121.5249, note: '週六晚上開到八點半，人比較少。', tags: ['展覽'] });
  create('place', { title: '巷口義式小館', address: '臺北市大安區', note: '白醬麵。要先訂位。', links: ids.an ? [{ to: ids.an, rel: '推薦的人', back: '推薦的店' }] : [] });
  return { ids: { museum: place?.id }, day };
}
