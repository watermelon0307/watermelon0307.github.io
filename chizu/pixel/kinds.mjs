// 每種動物的樣子：身體是哪一型、預設的毛色耳朵尾巴；品種只是換一組顏色和花紋，之後都能再改。
export const SPECIES = {
  cat: { name: '貓', plan: 'mammal', look: { fur: '#F0B878', fur2: '#D48B4C', fur3: '#6B5A5E', belly: '#FFF6E8', pattern: 'tabby', ears: 'point', tail: 'long', eyes: 'round', eye: '#8FBF7A' } },
  dog: { name: '狗', plan: 'mammal', look: { fur: '#E0A462', fur2: '#8A5A3C', fur3: '#6B5A5E', belly: '#FFF6E8', light: '#F6DDB8', pattern: 'mask', ears: 'prick', tail: 'curl', eyes: 'dot', eye: '#6B4A3A' } },
  rabbit: { name: '兔子', plan: 'mammal', look: { fur: '#F7EFE6', fur2: '#C9AC92', fur3: '#8E7B78', belly: '#FFFDF9', pattern: 'solid', ears: 'up', tail: 'puff', eyes: 'round', eye: '#C98A86' } },
  hamster: { name: '倉鼠', plan: 'egg', look: { fur: '#F2C48D', fur2: '#C98F5A', fur3: '#8E7B78', belly: '#FFF8EC', pattern: 'blaze', ears: 'round', tail: 'nub', eyes: 'dot', eye: '#5B4048' } },
  guinea: { name: '天竺鼠', plan: 'egg', look: { fur: '#FFF6E8', fur2: '#C98A52', fur3: '#5F5055', belly: '#FFFDF9', pattern: 'half', ears: 'leaf', tail: 'none', eyes: 'dot', eye: '#5B4048' } },
  chinchilla: { name: '龍貓', plan: 'egg', look: { fur: '#B4B6C6', fur2: '#8C8EA4', fur3: '#6B6C80', belly: '#F7F6F4', pattern: 'solid', ears: 'big', tail: 'brush', eyes: 'dot', eye: '#5B4048' } },
  hedgehog: { name: '刺蝟', plan: 'egg', look: { fur: '#FBEBD3', fur2: '#A78674', fur3: '#7A5F55', belly: '#FFF8EC', pattern: 'solid', ears: 'none', tail: 'none', eyes: 'dot', eye: '#5B4048' } },
  glider: { name: '蜜袋鼯', plan: 'mammal', look: { fur: '#B3B4C2', fur2: '#62606F', fur3: '#62606F', belly: '#F6F3EE', pattern: 'stripe', ears: 'big', tail: 'brush', eyes: 'dot', eye: '#5B4048' } },
  ferret: { name: '雪貂', plan: 'mammal', look: { fur: '#EAD8C0', fur2: '#8A6E62', fur3: '#6B5A5E', belly: '#FFFAF1', pattern: 'band', ears: 'round', tail: 'brush', eyes: 'dot', eye: '#5B4048' } },
  bird: { name: '鳥', plan: 'bird', look: { fur: '#A9D8A0', fur2: '#6FB27A', fur3: '#F2D272', belly: '#F3F2C4', pattern: 'spots', ears: 'none', tail: 'long', eyes: 'dot', eye: '#5B4048', cheekColor: '#F5A98F' } },
  gecko: { name: '守宮', plan: 'lizard', look: { fur: '#F4D27C', fur2: '#8E6E58', fur3: '#8E6E58', belly: '#FFF8E4', pattern: 'spots', ears: 'none', tail: 'fat', eyes: 'round', eye: '#C9A24C' } },
  turtle: { name: '烏龜', plan: 'turtle', look: { fur: '#A9CC8F', fur2: '#8A7350', fur3: '#B79A67', belly: '#F2E4B8', pattern: 'solid', ears: 'none', tail: 'short', eyes: 'dot', eye: '#5B4048' } },
  fish: { name: '觀賞魚', plan: 'fish', look: { fur: '#F59E6C', fur2: '#F7C09A', fur3: '#FFFFFF', belly: '#FFF1DE', pattern: 'solid', ears: 'none', tail: 'fluffy', eyes: 'round', eye: '#5B4048' } },
  other: { name: '其他', plan: 'egg', look: { fur: '#C9B8E8', fur2: '#9C88C8', fur3: '#7C6AA8', belly: '#FBF7FF', pattern: 'solid', ears: 'round', tail: 'puff', eyes: 'round', eye: '#7C9AD8' } }
};
