// Permanent catalogue order. The first 12 glyphs and 6 flat covers remain
// unchanged. Store only a bounded preset number, never an image, URL or markup.
export const faceParts = [
  ['髮型', '微捲短髮', '齊瀏海', '側分長髮', '雙丸子', '蓬鬆短髮'],
  ['髮色', '深海藍', '栗子棕', '薰衣紫', '蜜桃粉', '蜂蜜金', '月光銀'],
  ['膚色', '瓷白', '杏桃', '蜜糖', '暖棕', '可可'],
  ['眼睛', '琥珀', '星空', '青玉', '笑彎彎'],
  ['表情', '淺笑', '開心', '驚喜'],
  ['服裝', '藍莓帽衫', '杏色圍巾', '丁香外套', '薄荷毛衣'],
  ['配飾', '不配戴', '圓框眼鏡', '星月髮夾', '耳罩耳機'],
];
export const roomParts = [
  ['色調', '晴空', '紫藤', '淺海', '櫻花', '青苔', '奶茶'],
  ['窗景', '晨霧海灣', '櫻花山谷', '流星夜空', '新霓市'],
  ['收藏', '書本與畫框', '黑膠唱片', '瓶中花園', '星空掛畫'],
  ['家具', '閱讀角', '創作桌', '音樂角', '小茶几'],
  ['夥伴', '小橘貓', '白兔', '綠色盆栽', '小機器人'],
];
export const hues = ['#b0d9ff', '#ccbcfa', '#8dd8df', '#ffc4dc', '#a9e2ce', '#ffdda8'];
export const hairColors = [
  ['#414c73', '#222945', '#899dcb'],
  ['#955947', '#562f38', '#f2b6a0'],
  ['#9983c2', '#564a85', '#e0ceff'],
  ['#ef9eb2', '#b55c7e', '#ffe0d9'],
  ['#eeb873', '#a46641', '#fff4c9'],
  ['#bac9de', '#677ca4', '#faffff'],
];
export const skinColors = [
  ['#fff1e7', '#efbaad', '#ed9190'],
  ['#ffd9c1', '#e79e83', '#eb7d79'],
  ['#ecb381', '#c47e59', '#ce6762'],
  ['#bc7960', '#8a4c43', '#df7566'],
  ['#825044', '#562e33', '#db8d81'],
];
export const faceDefault = [0, 0, 1, 1, 0, 0, 2];
export const roomDefault = [0, 2, 0, 0, 0];

export function preset(parts, offset) {
  const size = parts.reduce((n, r) => n * (r.length - 1), 1);
  const read = (id) => {
    if (!Number.isInteger(id) || id < offset || id >= offset + size) return null;
    let key = id - offset;
    return parts.map((parts) => {
      const base = parts.length - 1,
        pos = key % base;
      key = Math.floor(key / base);
      return pos;
    });
  };
  const write = (values) => {
    if (!Array.isArray(values) || values.length !== parts.length) throw new Error('請確認造型選項');
    return (
      offset +
      parts.reduceRight((v, row, i) => {
        const k = values[i];
        if (!Number.isInteger(k) || k < 0 || k >= row.length - 1) throw new Error('請確認造型選項');
        return v * (row.length - 1) + k;
      }, 0)
    );
  };
  const describe = (values) => parts.map((p, i) => p[values[i] + 1]).join('、');
  return { size, read, write, describe };
}
export const faces = preset(faceParts, 12),
  rooms = preset(roomParts, 6);
export const tint = (id) => rooms.read(id)?.[0] ?? (Number.isInteger(id) && id >= 0 && id < 6 ? id : 0);
export function recolor(id, tone) {
  const current = rooms.read(id);
  if (!current) return tint(tone);
  current[0] = tint(tone);
  return rooms.write(current);
}
