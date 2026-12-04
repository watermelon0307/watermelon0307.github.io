/* WARMTH EATS 暖食：現實外賣（只開官方網站）。
   餘溫目前沒有和任何平台合作、也沒有下單授權（商家 API 不等於替消費者下單的 API）。
   所以這裡只列各地區的官方平台，按下去在新分頁打開官網，由使用者自己在那邊點餐付款。
   不做假訂單、不做假配送；虹幣不能買現實商品；不帶出使用者的地址或任何資料（網址不加參數）。 */
export const REGIONS = [
  { id: 'cn', n: { 'zh-Hant': '中國大陸', 'zh-Hans': '中国大陆', ja: '中国本土', ko: '중국 본토', en: 'Mainland China' }, p: [
    { n: '美團外賣', u: 'https://www.meituan.com/', c: '#FFC300', ink: '#222' },
    { n: '餓了麼', u: 'https://www.ele.me/', c: '#0097FF', ink: '#fff' }] },
  { id: 'tw', n: { 'zh-Hant': '台灣', 'zh-Hans': '台湾', ja: '台湾', ko: '대만', en: 'Taiwan' }, p: [
    { n: 'Uber Eats', u: 'https://www.ubereats.com/tw', c: '#06C167', ink: '#0B0B0B' },
    { n: 'foodpanda', u: 'https://www.foodpanda.com.tw/', c: '#D70F64', ink: '#fff' }] },
  { id: 'jp', n: { 'zh-Hant': '日本', 'zh-Hans': '日本', ja: '日本', ko: '일본', en: 'Japan' }, p: [
    { n: 'Uber Eats', u: 'https://www.ubereats.com/jp', c: '#06C167', ink: '#0B0B0B' },
    { n: '出前館', u: 'https://demae-can.com/', c: '#E60012', ink: '#fff' },
    { n: 'Wolt', u: 'https://wolt.com/ja/jpn', c: '#009DE0', ink: '#fff' }] },
  { id: 'kr', n: { 'zh-Hant': '韓國', 'zh-Hans': '韩国', ja: '韓国', ko: '한국', en: 'Korea' }, p: [
    { n: '배달의민족', u: 'https://www.baemin.com/', c: '#2AC1BC', ink: '#fff' },
    { n: '쿠팡이츠', u: 'https://www.coupangeats.com/', c: '#00A9E0', ink: '#fff' }] },
  { id: 'us', n: { 'zh-Hant': '美國', 'zh-Hans': '美国', ja: 'アメリカ', ko: '미국', en: 'United States' }, p: [
    { n: 'DoorDash', u: 'https://www.doordash.com/', c: '#FF3008', ink: '#fff' },
    { n: 'Uber Eats', u: 'https://www.ubereats.com/us', c: '#06C167', ink: '#0B0B0B' }] },
  { id: 'uk', n: { 'zh-Hant': '英國', 'zh-Hans': '英国', ja: 'イギリス', ko: '영국', en: 'United Kingdom' }, p: [
    { n: 'Deliveroo', u: 'https://deliveroo.co.uk/', c: '#00CCBC', ink: '#fff' },
    { n: 'Just Eat', u: 'https://www.just-eat.co.uk/', c: '#FF8000', ink: '#fff' }] },
  { id: 'sea', n: { 'zh-Hant': '東南亞', 'zh-Hans': '东南亚', ja: '東南アジア', ko: '동남아시아', en: 'Southeast Asia' }, p: [
    { n: 'GrabFood', u: 'https://food.grab.com/', c: '#00B14F', ink: '#fff' },
    { n: 'foodpanda', u: 'https://www.foodpanda.com/', c: '#D70F64', ink: '#fff' }] }
];
// 依語言猜一個預設地區（使用者可以自己換，選了會記住）
export function guessRegion(lang) {
  try { const v = localStorage.getItem('warmth.eats.region'); if (v && REGIONS.some((r) => r.id === v)) return v; } catch (e) { /* 略過 */ }
  return lang === 'zh-Hans' ? 'cn' : lang === 'ja' ? 'jp' : lang === 'ko' ? 'kr' : lang === 'en' ? 'us' : 'tw';
}
export function setRegion(id) { try { localStorage.setItem('warmth.eats.region', id); } catch (e) { /* 略過 */ } }
