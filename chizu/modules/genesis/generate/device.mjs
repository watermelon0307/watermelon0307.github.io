// 給哪裡用：先照哪一種螢幕排。只影響預覽的大小和選單的位置，做出來的東西三種都能開。
const OPEN = '做出來的東西三種都能開。';
export const DEVICES = [
  { v: 'all', label: '全部裝置', icon: 'monitor-smartphone', say: '手機、平板、電腦三種都能開，版面會自己調整。' },
  { v: 'phone', label: '手機', icon: 'smartphone', w: 390, h: 780, say: `選單放在下面，先照手機的大小排。${OPEN}` },
  { v: 'tablet', label: '平板', icon: 'tablet', w: 820, h: 1000, say: `先照平板的大小排。${OPEN}` },
  { v: 'desktop', label: '電腦', icon: 'monitor', w: 1200, h: 760, say: `選單放在旁邊，先照電腦的大小排。${OPEN}` }
];
const real = (v) => DEVICES.find((d) => d.w && d.v === v) || null;
/** 預覽用多大：沒有特別說就是手機 */
export const screenOf = (spec) => real(spec?.device) || DEVICES[1];

// 「手機用的」「電腦版」「在平板上用」。「手機用量」「電腦版本」說的是內容，不是裝置
const KIND = { phone: '手機|行動裝置', tablet: '平板(?:電腦)?|iPad', desktop: '電腦|桌機|筆電|桌面' }, ANY = Object.values(KIND).join('|');
const SAID = new RegExp(`(?:可以|要|能)?(?:給|在|用)?\\s*(?:${ANY})\\s*(?:上|裡)?(?:專用|(?:使用|用|看|開)(?!量|電|戶|品|語|途|時|完|過|的時)|版(?!本|型|面|權)|端)(?:的|，)?`, 'gi');
/** 一句話裡說的是哪一種裝置；說了兩種以上就是都要 */
export function deviceIn(said) { const hit = String(said || '').match(SAID)?.join() || '', kinds = Object.keys(KIND).filter((k) => new RegExp(KIND[k], 'i').test(k === 'desktop' ? hit.replace(/平板電腦/g, '') : hit)); return kinds.length === 1 && !/(?:手機|平板|電腦)(?:和|跟|、|或|與)(?:手機|平板|電腦)/.test(said) ? kinds[0] : null; }
/** 那幾個字不算內容，拿掉再去想名字和欄位 */
export const withoutDevice = (said) => (deviceIn(said) ? String(said).replace(SAID, '').replace(/^[，、\s]+/, '') : said);
/** 電腦的選單放旁邊，手機的放下面；規格記著，預覽就用那個大小 */
export function forDevice(spec, device) { const d = real(device), type = spec.nav?.type; return !d ? spec : { ...spec, device: d.v, nav: d.v !== 'tablet' && ['bottom', 'side'].includes(type) ? { ...spec.nav, type: d.v === 'desktop' ? 'side' : 'bottom' } : spec.nav }; }
