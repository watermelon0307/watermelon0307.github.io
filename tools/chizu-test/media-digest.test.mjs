// 沒有標點的字幕：重點要一條一條、對得到各自的時間，不能把整份逐字稿當成一句。
import test from 'node:test';
import assert from 'node:assert/strict';
import { autoDigest, flow } from '../../chizu/modules/media/logic.mjs';

const SAY = `大家好歡迎回到這個頻道|今天要來聊怎麼幫植物換盆|很多人買了植物回家之後|過了兩三個月葉子就開始變黃|其實最常見的原因是盆子太小了|根沒有空間長就吸不到水|所以第一件事是看盆底的洞|如果根已經從洞裡鑽出來|就代表它該換盆了|換盆最好的季節是春天|因為春天植物開始長新的根|恢復得比較快|夏天太熱冬天太冷|除非真的塞滿了不然先不要動它|接下來看要準備什麼|新的盆子只要比原本大一到兩吋|太大反而容易積水爛根|土壤用一般的培養土|加三成珍珠石可以讓排水變好|然後把植物拿出來的時候|不要直接拉莖|用手拍拍盆子的側邊讓土鬆開|再整團倒出來|這時候可以看看根的狀況|健康的根是白色的|如果是黑色而且軟軟的就是爛掉了|用乾淨的剪刀剪掉|剪完放在陰涼的地方晾一天|最後把植物放進新盆子裡|四周填土輕輕壓一下|第一次澆水要澆透|澆到水從盆底流出來為止|換完盆的前兩個禮拜|不要曬太陽也不要施肥|讓它慢慢適應新家|總結一下|看根有沒有鑽出來|春天換盆盆子大一號就好|剪掉爛根再澆透|以上就是今天的內容|喜歡的話記得訂閱|我們下次見`.split('|');
const lines = SAY.map((text, i) => ({ t: i * 14, end: i * 14 + 13.8, text }));

test('整份沒有標點的字幕：重點有好幾條，各自對得到時間，每條都不長', () => {
  const d = autoDigest(lines), all = SAY.join('').length;
  assert.ok(d.points.length >= 4, JSON.stringify(d.points)); assert.ok(d.points.every((p) => p.text.length < 90), JSON.stringify(d.points.map((p) => p.text.length)));
  assert.equal(new Set(d.points.map((p) => p.t)).size, d.points.length, '時間不能全部一樣'); assert.ok(d.points.some((p) => p.t > 200), '後半段也要有'); assert.ok(d.summary.length < all * 0.6, `摘要 ${d.summary.length} 字，原文 ${all} 字`);
});
test('本來就有標點的照原樣；猜的句子不會斷在「的、因為、如果」後面；時間對得回去', () => {
  const own = [{ t: 0, end: 2, text: '光合作用分成兩個階段。' }, { t: 2, end: 4, text: '光反應在類囊體' }, { t: 4, end: 6, text: '會放出氧氣。' }, { t: 6, end: 8, text: '暗反應在基質。' }]; assert.equal(flow(own).text, '光合作用分成兩個階段。\n光反應在類囊體，會放出氧氣。\n暗反應在基質。');
  const f = flow(lines); assert.doesNotMatch(f.text, /(?:的|因為|如果|然後)。/); assert.equal(f.at(f.text.indexOf('春天植物開始')), 10 * 14); assert.ok(f.text.split('。').every((s) => s.length < 75));
  const en = flow(['so today we are going to repot a plant', 'the first thing is to look at the bottom of the pot', 'if roots are growing out of the hole', 'it is time to change the pot', 'but do not pick one that is too big', 'because the soil will stay wet and the roots will rot'].map((text, i) => ({ t: i * 4, end: i * 4 + 3.9, text }))); assert.match(en.text, /\.\n/); assert.doesNotMatch(en.text, /[，。]/);
});
