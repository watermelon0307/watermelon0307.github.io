// 選用途的時候看到的樣張：每一種用途用它自己的版型畫一張真的，內容只是示意，不會帶進新的名片。
const text = (l, v) => ({ k: 'text', l, v }), tags = (l, ...v) => ({ k: 'tags', l, v });
export const STARTS = {
  daily: { title: '小滿', line: '下班後在線，慢慢聊就好。', fields: [tags('圈子', '原創', '獨立音樂'), { k: 'like', l: '喜歡', v: ['散步', '老電影'] }, { k: 'nope', l: '雷', v: ['已讀不回'] }, { k: 'when', l: '在線', v: { d: '1111100', a: 20, b: 23 } }] },
  watch: { title: '葉溪', alt: 'Yeshi', line: '看完一集，要聊三集。', fields: [{ k: 'bar', l: '正在追', v: { t: '深夜新番', n: 8, of: 12, u: '集' } }, tags('想補', '懸疑', '科幻'), text('劇透', '看完再聊')] },
  game: { title: '北川', alt: 'KITA', line: '只排不吵。', fields: [text('區服', '亞服'), text('段位', '鑽石'), text('語音', '可以開'), { k: 'when', l: '時段', v: { d: '0000011', a: 14, b: 23 } }] },
  oc: { title: '洛斯', alt: 'Los Verran', line: '修鐘錶的人，也修記憶。', fields: [text('身分', '鐘錶匠'), tags('性格', '安靜', '記仇'), text('關係', '開放，先談設定')] },
  rp: { title: '長歌', line: '長篇劇情，慢熱，重邏輯。', fields: [tags('文風', '白描', '細節'), text('篇幅', '每則三百字起'), { k: 'nope', l: '雷點', v: ['控制別人的角色'] }] },
  cos: { title: '阿澄', alt: 'Sumi', line: '秋冬場都在。', fields: [tags('出過', '劍士', '制服'), text('找攝影', '棚拍，可互惠')] },
  work: { title: '木下', alt: 'Kinoshita Studio', line: '頭貼與插圖，三週內交件。', fields: [{ k: 'rows', l: '價目', v: [['頭貼', '800'], ['半身', '1,500']] }, text('排期', '下個月起')] },
  read: { title: '林予安', line: '把喜歡的句子抄下來。', fields: [{ k: 'bar', l: '正在讀', v: { t: '短篇集', n: 120, of: 256, u: '頁' } }, tags('書架', '散文', '推理')] },
  blank: { title: '你的名字', line: '自己決定要寫什麼。', fields: [] }
};
