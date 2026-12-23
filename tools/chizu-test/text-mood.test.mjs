// 心情詞推估：只說「可能是…」並附上依據；沒寫心情、說的是別人、假設、否定都要保持安靜。
import test from 'node:test';
import assert from 'node:assert/strict';
import { moodWords } from '../../chizu/text/mood.mjs';

// [原文, 可接受的心情（空白分開，第一個回傳的要在裡面）；空字串＝應該不說話]
const LINES = [
  ['今天終於把報告交出去了，好想睡覺。', '輕鬆 累'], ['被主管罵了一頓，明明不是我的錯。', '委屈 生氣 難過'], ['好累，連續加班三天，只想躺著。', '累'], ['明天要上台報告，緊張到睡不著。', '焦慮'],
  ['收到她寄來的手寫卡片，看完眼眶都紅了。', '感動'], ['考試沒過，覺得自己什麼都做不好。', '沮喪 難過'], ['一個人吃飯，看著隔壁桌一家人，突然有點寂寞。', '孤單'], ['下週就要去日本了，好期待！', '期待 開心'],
  ['收到朋友的卡片很開心。', '開心'], ['聽到同事說他很難過。', ''],
  ['朋友忘了我的生日，有點失落。', '沮喪 難過'], ['媽媽很生氣，因為弟弟又打破碗。', ''], ['不難過，只是有點意外。', '驚訝'], ['如果明天下雨就會很煩。', ''], ['跟阿公說再見的時候，好捨不得。', '捨不得'],
  ['看到以前的照片，好懷念大學的日子。', '想念'], ['早知道就不要說那句話，好後悔。', '後悔'], ['他把我的模型弄壞還不道歉，超火大。', '生氣'], ['今天的晚霞很美，心裡很平靜。', '平靜'], ['第一次自己修好水龍頭，好有成就感。', '有成就感'],
  ['簡報出錯，全場都在看，好尷尬。', '丟臉'], ['不知道畢業後要做什麼，好迷惘。', '迷惘'], ['半夜聽到怪聲，嚇了一跳，不敢睡。', '害怕'], ['今天很普通，吃飯、上班、回家。', ''], ['謝謝大家幫我慶生，覺得自己很幸運。', '感謝 開心'],
  ['I felt so lonely tonight.', '孤單'], ['I am really excited about the trip!', '開心 期待'], ['We need to slow down the release.', ''], ['Feeling anxious about the interview tomorrow.', '焦慮'], ['今日はとても楽しかった。', '開心'],
  ['兩國關係緊張，市場擔心供應中斷。', ''], ['這家店的麵很好吃，湯頭清爽。', ''], ['喜歡的人今天跟我說話了，開心到不行。', '開心 喜歡'], ['壓力好大，快撐不住了。', '壓力大'], ['今天什麼事都沒發生，好無聊。', '無聊'],
  ['看到同學都買房了，有點羨慕。', '羨慕'], ['不要難過，明天會更好。', ''], ['吵完架以後大哭一場。', '難過 生氣'], ['小狗的報告出來了，是良性的，鬆了一口氣。', '輕鬆 平靜'], ['意外險的保單放在抽屜裡。', ''], ['主角很孤單，但故事很溫暖。', ''], ['心情不好，提不起勁做事。', '沮喪 難過']
];

test(`寫到心情的抓得到，沒寫的不亂猜（${LINES.length} 句）`, () => {
  const wrong = [];
  for (const [text, want] of LINES) {
    const got = moodWords(text), list = want.split(' ').filter(Boolean);
    if (list.length ? !got[0] || !list.includes(got[0].word) : got.length) wrong.push(`${text} → ${got.map((g) => g.word).join('、') || '沒說'}，應該是 ${want || '不說'}`);
  }
  assert.deepEqual(wrong, []);
});

test('每個心情都有依據，而且指得回原文；好壞分得開', () => {
  const text = '今天簡報順利結束，好有成就感。可是晚上和妹妹吵架，很難過。', got = moodWords(text);
  assert.ok(got.length >= 2);
  for (const g of got) {
    assert.ok(g.score > 0 && g.score <= 1 && ['good', 'bad', 'mixed'].includes(g.tone) && g.clues.length);
    for (const c of g.clues) assert.equal(text.slice(...c.span), c.text);
  }
  assert.ok(got.some((g) => g.tone === 'good') && got.some((g) => g.tone === 'bad'));
});

test('只回傳心情詞，不下診斷', () => {
  const words = moodWords('我已經兩個禮拜睡不好，對什麼都提不起勁，一直很沮喪。').map((g) => g.word);
  assert.ok(words.length);
  for (const w of words) assert.doesNotMatch(w, /症|病|憂鬱|躁鬱|障礙/);
});

test('數量有上限，空的輸入回空陣列', () => {
  const text = '開心又緊張，也很感謝，還有點捨不得，可是好累，也很生氣。';
  assert.ok(moodWords(text).length <= 3);
  assert.equal(moodWords(text, { top: 1 }).length, 1);
  for (const x of ['', null, undefined, '123', '😀']) assert.ok(Array.isArray(moodWords(x)));
  assert.deepEqual(moodWords(''), []);
});
