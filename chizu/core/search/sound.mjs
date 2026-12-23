// 聽起來一樣也算：打錯同音字（會義 → 會議）、只記得注音或拼音的開頭（ㄐㄙㄇㄒ、jsmx）都找得到。
// 不另外帶字典：瀏覽器本來就會照拼音排序，記下每個音的第一個字當界線，用二分搜尋就知道一個字落在哪個音。
// 標準讀音只取一個（「會」一律當 hui），查的字和內容用同一套，所以比得起來。
const LINE = '阿a 哎ai 安an 肮ang 凹ao 丷ba 挀bai 扳ban 邦bang 勹bao 卑bei 奔ben 伻beng 屄bi 边bian 灬biao 憋bie 汃bin 冫bing 癶bo 峬bu 嚓ca 偲cai 参can 仓cang 撡cao 冊ce 嵾cen 曽ceng 叉cha 犲chai 辿chan 伥chang 抄chao 车che 抻chen 阷cheng 吃chi 充chong 抽chou 出chu 歘chua 揣chuai 巛chuan 刅chuang 吹chui 旾chun 逴chuo 呲ci 匆cong 凑cou 粗cu 汆cuan 崔cui 邨cun 搓cuo 咑da 呆dai 丹dan 当dang 刀dao 嘚de 扥den 灯deng 氐di 敁dian 刁diao 爹die 丁ding 丟diu 东dong 吺dou 厾du 耑duan 垖dui 蜳dun 多duo 妸e 奀en 鞥eng 儿er 发fa 帆fan 匚fang 飞fei 分fen 丰feng 覅fiao 仏fo 紑fou 夫fu 旮ga 侅gai 甘gan 冈gang 皋gao 戈ge 给gei 根gen 刯geng 工gong 勾gou 估gu 栝gua 乖guai 关guan 光guang 归gui 丨gun 呙guo 哈ha 咍hai 佄han 夯hang 茠hao 诃he 黒hei 拫hen 亨heng 叿hong 齁hou 乎hu 花hua 怀huai 欢huan 巟huang 灰hui 昏hun 吙huo 丌ji 加jia 戋jian 江jiang 艽jiao 阶jie 巾jin 坕jing 冂jiong 丩jiu 凥ju 姢juan 噘jue 军jun 咔ka 开kai 刊kan 忼kang 尻kao 匼ke 肎ken 劥keng 空kong 抠kou 矻ku 夸kua 蒯kuai 宽kuan 匡kuang 亏kui 坤kun 扩kuo 垃la 来lai 兰lan 啷lang 捞lao 仂le 雷lei 崚leng 哩li 俩lia 奁lian 良liang 撩liao 毟lie 拎lin 伶ling 溜liu 龙long 瞜lou 噜lu 驴lv 孪luan 抡lun 啰luo 呣m 妈ma 埋mai 嫚man 牤mang 猫mao 嚒me 呅mei 椚men 擝meng 咪mi 宀mian 喵miao 乜mie 民min 名ming 谬miu 摸mo 哞mou 毪mu 拏na 腉nai 囡nan 囔nang 孬nao 疒ne 娞nei 恁nen 能neng 妮ni 拈nian 娘niang 鸟niao 捏nie 囜nin 宁ning 妞niu 农nong 羺nou 奴nu 疟nve 郍nuo 喔o 讴ou 妑pa 拍pai 眅pan 乓pang 抛pao 呸pei 喷pen 匉peng 丕pi 囨pian 剽piao 氕pie 姘pin 乒ping 钋po 娝pou 仆pu 七qi 掐qia 千qian 呛qiang 悄qiao 苆qie 亲qin 靑qing 卭qiong 丘qiu 区qu 奍quan 炔que 夋qun 呥ran 穣rang 娆rao 惹re 人ren 扔reng 日ri 戎rong 厹rou 邚ru 挼rua 堧ruan 婑rui 瞤run 捼ruo 仨sa 毢sai 三san 桒sang 掻sao 閪se 森sen 僧seng 杀sha 筛shai 山shan 伤shang 弰shao 奢she 申shen 升sheng 尸shi 収shou 书shu 刷shua 衰shuai 闩shuan 双shuang 脽shui 吮shun 说shuo 厶si 忪song 凁sou 苏su 狻suan 夊sui 孙sun 唆suo 他ta 囼tai 坍tan 汤tang 夲tao 忑te 熥teng 剔ti 天tian 旫tiao 帖tie 厅ting 囲tong 偷tou 凸tu 湍tuan 推tui 吞tun 乇tuo 屲wa 歪wai 弯wan 尣wang 危wei 昷wen 翁weng 挝wo 乌wu 夕xi 虲xia 仙xian 乡xiang 灱xiao 些xie 心xin 星xing 凶xiong 休xiu 吁xu 吅xuan 削xue 坃xun 丫ya 恹yan 央yang 幺yao 倻ye 一yi 囙yin 应ying 哟yo 佣yong 优you 込yu 囦yuan 曰yue 晕yun 帀za 災zai 兂zan 匨zang 傮zao 则ze 贼zei 怎zen 囎zeng 扎zha 夈zhai 枬zhan 张zhang 佋zhao 蜇zhe 贞zhen 凧zheng 之zhi 中zhong 州zhou 诛zhu 抓zhua 跩zhuai 专zhuan 妆zhuang 隹zhui 宒zhun 拙zhuo 乲zi 宗zong 邹zou 租zu 钻zuan 厜zui 尊zun 昨zuo';
const MARKS = LINE.split(' ').map((x) => [x[0], x.slice(1)]);
const CHECK = { 會: 'hui', 議: 'yi', 模: 'mo', 型: 'xing', 紫: 'zi', 特: 'te' };

let order = null, able = null;
/** 這個瀏覽器能不能照讀音比（排序規則不同就不用，免得改錯字） */
export function canHear() {
  if (able !== null) return able;
  try { order = new Intl.Collator('zh-Hans-CN-u-co-pinyin'); able = Object.entries(CHECK).every(([c, s]) => place(c) === s); } catch { able = false; }
  return able;
}
function place(ch) {
  let lo = 0, hi = MARKS.length - 1;
  while (lo < hi) { const mid = (lo + hi + 1) >> 1; if (order.compare(MARKS[mid][0], ch) <= 0) lo = mid; else hi = mid - 1; }
  return MARKS[lo][1];
}

const known = new Map(), HAN = /[\u3400-\u9fff]/;
/** 一個字的拼音（沒有聲調）；不是漢字回空字串 */
export function syllable(ch) {
  if (!HAN.test(ch) || !canHear()) return '';
  let s = known.get(ch);
  if (s === undefined) known.set(ch, s = place(ch));
  return s;
}
// 台灣常混在一起的音當成一樣：ㄓㄔㄕ 和 ㄗㄘㄙ、ㄣ 和 ㄥ
const blur = (s) => s.replace(/^([zcs])h/, '$1').replace(/([ie])ng$/, '$1n');
/** 一個詞的聲音，拿來找同音字用 */
export const soundOf = (word) => [...word].map((c) => blur(syllable(c)) || c).join('-');

const ZH = { zh: 'ㄓ', ch: 'ㄔ', sh: 'ㄕ', b: 'ㄅ', p: 'ㄆ', m: 'ㄇ', f: 'ㄈ', d: 'ㄉ', t: 'ㄊ', n: 'ㄋ', l: 'ㄌ', g: 'ㄍ', k: 'ㄎ', h: 'ㄏ', j: 'ㄐ', q: 'ㄑ', x: 'ㄒ', r: 'ㄖ', z: 'ㄗ', c: 'ㄘ', s: 'ㄙ', yu: 'ㄩ', y: 'ㄧ', w: 'ㄨ', ang: 'ㄤ', an: 'ㄢ', ai: 'ㄞ', ao: 'ㄠ', a: 'ㄚ', eng: 'ㄥ', en: 'ㄣ', ei: 'ㄟ', er: 'ㄦ', e: 'ㄜ', ou: 'ㄡ', o: 'ㄛ' };
const HEADS = Object.keys(ZH).sort((a, b) => b.length - a.length);
const zhuyin = (s) => ZH[HEADS.find((h) => s.startsWith(h) && (h.length > 1 || !'aeo'.includes(h) || s === h))] || '';
// 一字多音而排序只認得一個：補上另一個常用的念法，兩種都算對
const ALSO = { 茄: 'qie', 長: 'chang', 樂: 'yue', 調: 'tiao', 彈: 'tan', 都: 'du', 行: 'hang', 覺: 'jiao', 重: 'chong', 還: 'huan', 率: 'shuai', 傳: 'zhuan', 乾: 'gan', 降: 'xiang', 校: 'jiao', 色: 'shai', 薄: 'bao', 會: 'kuai', 便: 'pian', 石: 'dan', 尾: 'yi' };
function say(parts, also) {
  let full = '', py = '', zy = '';
  for (const part of parts) { const han = HAN.test(part), s = han ? (also && ALSO[part]) || syllable(part) : part; full += s; py += s[0] || ''; zy += han ? zhuyin(s) : part[0]; }
  return { full, py, zy };
}
/** 一串字怎麼念 → [{ full 全部拼音, py 每個字的第一個字母, zy 每個字的第一個注音 }]，有一字多音就有兩筆。英文單字算一個字 */
export function spell(text) { const parts = String(text).toLowerCase().match(/[a-z0-9]+|[\u3400-\u9fff]/g) || [], one = say(parts); return parts.some((c) => ALSO[c]) ? [one, say(parts, true)] : [one]; }
/** 打的讀音對不對得上這個名字：1 從頭就對、0.7 中間對、0 不對 */
export function heardIn(ways, { by, s }) {
  let best = 0;
  for (const w of ways) { const i = (by === 'zy' ? w.zy : w.py).indexOf(s), j = by === 'py' && s.length > 3 ? w.full.indexOf(s) : -1; best = Math.max(best, i === 0 || j === 0 ? 1 : i > 0 || j > 0 ? 0.7 : 0); }
  return best;
}
/** 打的字看起來是不是在打讀音：'zy' 注音、'py' 拼音、null 不是 */
export function typedSound(q) {
  const s = String(q).trim().toLowerCase().replace(/[ˊˇˋ˙\s']/g, '');
  if (/^[\u3105-\u3129]{2,}$/.test(s)) return { by: 'zy', s };
  return /^[a-zü]{2,24}$/.test(s) ? { by: 'py', s: s.replace(/ü/g, 'v') } : null;
}
