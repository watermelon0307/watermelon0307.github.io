export function risky(value, anonymous) {
  const text = value.normalize('NFKC').replace(/[\s\u200b-\u200f\u202a-\u202e\u2060-\u206f\ufeff]/gu, '');
  if (
    /(傳|發|传|发|給我|给我|交換|交换).{0,8}(裸照|私密照|驗證碼|验证码)|恐嚇|殺了你|杀了你|約炮|约炮|援交|兒童色情|儿童色情/i.test(
      text,
    )
  )
    return true;
  return (
    anonymous &&
    /https?:|www\.|[^\s.]+\.(?:com|net|org|gg|io|tw|cn|me|app)\b|@|(?:\d[-+().]*){6}|(?:加|交換|交换|給我|给我)(?:line|qq|ig|微信|好友|電話|电话|住址|定位)|(?:我的|你的)(?:住址|電話|电话|手機號|手机号|地址)/i.test(
      text,
    )
  );
}
