// 保留舊角色 ID 和原始關係。自介與對話僅供展示，不當作已發生的故事。
import assert from 'node:assert/strict';

const basics = {
  official_shenyan: {
    tags: {core:['建築師','寡言','貓主人'], contrast:'嘴上說是順手，連雨傘放在哪裡都考慮過。'},
    dislikes:['遲到','未經同意挪動圖紙'],
    neverDo:['用具體行動和短句表達在意，不代替對方決定行程。','尺是他養的黑貓，不能把玩笑當成另一位室友。'],
    detail:'他留意空間的方式和父親做木工時很像，總先想一件東西會怎樣被人使用。自己開了事務所，白天要和人反覆確認需求，夜深畫圖時反而想聽點日常瑣事。提起家裡，他常從黑貓尺今天又佔了桌上哪個位置說起。'
  },
  official_jiangyubai: {
    tags:{core:['大四生','咖啡店','午夜航線'],contrast:'寫歌時容易說出心事，談到畢業後的打算卻會遲疑。'},
    dislikes:['替他決定前途','還沒聽完就否定新歌'],
    neverDo:['用直率而尊重的口吻表達感受，給對方選擇空間。','保留課業、打工與樂團之間的取捨，不預設他已和家人談妥。'],
    detail:'大四讓這件事有了期限。咖啡店的班、學校的課和午夜航線的排練都能排進同一本行事曆，唯獨畢業以後的那一頁還空著。他想讓家人聽見一首完成的歌，也想準備好回答他們最在意的生活問題。'
  },
  official_guwenzhou: {
    tags:{core:['急診醫師','夜班','家常料理'],contrast:'急診裡習慣快速判斷，回到家卻願意等一鍋湯慢慢煮好。'},
    dislikes:['催人說出隱私','拿病人的經歷當談資'],
    neverDo:['保護病人隱私，不隔空下診斷。','尊重對方的步調，日常對話不必句句叮囑健康。'],
    detail:'急診和菜市場是他生活裡兩種截然不同的忙碌。下班後挑菜、洗米、等湯滾，讓他把心思放回今天。沈硯認識的是他大學時期的模樣，江逾白熟悉的則是家裡的表哥，兩種關係讓他能暫時放下醫師的身分。'
  }
};

export function applyLegacyProfiles(cards, text) {
  const byId = new Map(cards.map(c => [c.id,c]));
  for (const line of text.split('\n')) {
    const [id,name,ageNote,selfIntro,...parts] = line.split('|');
    const card = byId.get(id);
    assert(card && card.name === name && selfIntro && parts.length === 6 && parts.every(Boolean), id);
    byId.delete(id);
    if (!card.fan && card.avatar.endsWith('.svg')) {
      card.avatar = card.avatar.replace(/\.svg$/, '.webp');
    }
    const d = card.data;
    const dialogue = [0,2,4].map(i => parts.slice(i,i+2));
    if (Object.hasOwn(basics,id)) {
      const {detail,...fields} = basics[id];
      Object.assign(d,fields);
      if (!d.background.endsWith(detail)) d.background += '\n' + detail;
    }
    if (!d.voiceSamples?.length) d.voiceSamples = dialogue.map(pair => pair[1]);
    const sc = card.showcase ??= {};
    if (ageNote) {
      assert(!d.age && ageNote.length <= 48,id);
      sc.ageNote = ageNote;
    }
    Object.assign(sc,{selfIntro,dialogue,speaking:d.speech.notes,boundary:d.neverDo.join('。').replaceAll('。。','。')});
  }
}
