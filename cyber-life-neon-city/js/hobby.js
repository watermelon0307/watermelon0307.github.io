window.NC = window.NC || {};
// 等級門檻：累積經驗達到門檻就升一級，最高 5 級
NC.HOBBY_LV = [0, 20, 60, 120, 200, 300];
// at 是可以練習的地點 id，gear 是需要的裝備（null 代表不需要），tag 是 3 級獲得的人格標籤
NC.HOBBIES = [
  { id: 'photo', name: '攝影', at: ['beach', 'plaza'], gear: { name: '相機', cost: 1500 }, tag: '藝術家', desc: '街拍與拍海景；2 級起能投稿雜誌，3 級後可能被星探看中' },
  { id: 'guitar', name: '吉他', at: ['rental', 'plaza'], gear: { name: '吉他', cost: 1200 }, tag: '音樂人', desc: '在家練習，在中央廣場彈唱能賺打賞' },
  { id: 'paint', name: '繪畫設計', at: ['rental'], gear: { name: '畫具', cost: 600 }, tag: '設計師', desc: '1 級起可以在家接商稿賺錢' },
  { id: 'surf', name: '衝浪', at: ['beach'], gear: { name: '衝浪板', cost: 1800 }, tag: '極限愛好者', desc: '提升健康，海邊偶遇同好，偶爾會受點小傷' },
  { id: 'cook', name: '烹飪', at: ['rental'], gear: { name: '廚具', cost: 800 }, tag: '廚神', desc: '每次食材 ¥40；等級低時容易做出黑暗料理' },
  { id: 'read', name: '讀書哲學', at: ['rental'], gear: null, tag: '思想家', desc: '比一般進修更有效，技能額外 +1.5' },
  { id: 'fish', name: '釣魚', at: ['pier'], gear: { name: '釣竿', cost: 400 }, tag: '釣客', desc: '碼頭釣魚，釣到稀有魚能賣高價' },
  { id: 'run', name: '慢跑健身', at: ['beach', 'plaza'], gear: { name: '跑鞋', cost: 300 }, tag: '健身達人', desc: '提升健康與心情，只要 1 小時' }
];

NC.hobbyById = function (id) {
  for (var i = 0; i < NC.HOBBIES.length; i++) if (NC.HOBBIES[i].id === id) return NC.HOBBIES[i];
  return null;
};

NC.initHobby = function (s) {
  if (!s.hobby) s.hobby = { xp: {}, gear: {}, last: {}, tags: [], dishes: 0, fish: 0 };
};

// 呼叫前必須已經 initHobby
NC.hobbyLv = function (id) {
  var xp = NC.state.hobby.xp[id] || 0, lv = 0, i;
  for (i = 0; i < NC.HOBBY_LV.length; i++) if (xp >= NC.HOBBY_LV[i]) lv = i;
  return lv;
};

NC.hobbyGain = function (k, amt) {
  var s = NC.state, h = NC.hobbyById(k), before = NC.hobbyLv(k), after;
  s.hobby.xp[k] = (s.hobby.xp[k] || 0) + amt;
  after = NC.hobbyLv(k);
  if (after > before) {
    NC.addLog(h.name + '升到 Lv.' + after + '。');
    if (after >= 3 && s.hobby.tags.indexOf(h.tag) < 0) {
      s.hobby.tags.push(h.tag);
      NC.change('reputation', 2);
      NC.addLog('你獲得了人格標籤「' + h.tag + '」，聲望 +2。');
    }
  }
};
