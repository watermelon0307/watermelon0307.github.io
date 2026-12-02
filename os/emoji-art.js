/* 餘溫原創表情 —— 自己畫的一套向量表情，48×48
   造型系統：暖琥珀球體（左上一道柔光）＋ 墨褐色圓頭線條；手勢用米膚色，物件用同一組暖色
   每顆都是獨立 SVG，轉成 data URI 用在表情鍵盤和聊天氣泡裡 */
(function () {
  'use strict';

  var DEFS = '<defs>' +
    '<radialGradient id="a" cx="36%" cy="26%" r="80%"><stop offset="0" stop-color="#FFF3CE"/><stop offset="46%" stop-color="#FFD272"/><stop offset="100%" stop-color="#ECA033"/></radialGradient>' +
    '<radialGradient id="h" cx="34%" cy="24%" r="82%"><stop offset="0" stop-color="#FFE6CA"/><stop offset="58%" stop-color="#FFC992"/><stop offset="100%" stop-color="#E7A067"/></radialGradient>' +
    '<radialGradient id="r" cx="34%" cy="26%" r="80%"><stop offset="0" stop-color="#FFA8BC"/><stop offset="55%" stop-color="#FF6E86"/><stop offset="100%" stop-color="#E8344F"/></radialGradient>' +
    '</defs>';
  var BALL = '<circle cx="24" cy="24" r="21.5" fill="url(#a)"/>' +
    '<circle cx="24" cy="24" r="21.5" fill="none" stroke="#C47F1C" stroke-opacity=".38" stroke-width="1.1"/>' +
    '<path d="M12.6 11.8A16.8 16.8 0 0 1 24 7" fill="none" stroke="#fff" stroke-opacity=".55" stroke-width="3.2" stroke-linecap="round"/>';
  var HEAD = '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 48 48" width="48" height="48">' + DEFS;

  function face(f, extra) { return HEAD + BALL + '<g fill="none" stroke="#4A3212" stroke-width="2.6" stroke-linecap="round" stroke-linejoin="round">' + f + '</g>' + (extra || '') + '</svg>'; }
  function raw(f) { return HEAD + f + '</svg>'; }
  function heart(x, y, s, fill) { return '<path transform="translate(' + x + ' ' + y + ') scale(' + s + ')" d="M0 3.6C-4.7-.3-6.3-2.6-6.3-4.6A3.5 3.5 0 0 1 0-6.5a3.5 3.5 0 0 1 6.3 1.9c0 2-1.6 4.3-6.3 8.2z" fill="' + fill + '" stroke="none"/>'; }
  function star(x, y, s, fill) { return '<path transform="translate(' + x + ' ' + y + ') scale(' + s + ')" d="M0-6l1.8 3.6 4 .6-2.9 2.8.7 4L0 3.1-3.6 5l.7-4L-5.8-1.8l4-.6z" fill="' + fill + '" stroke="none"/>'; }

  // ── 五官零件 ──────────────────────────────────────────────
  var E_DOT = '<circle cx="17.5" cy="21" r="2.8" fill="#4A3212" stroke="none"/><circle cx="30.5" cy="21" r="2.8" fill="#4A3212" stroke="none"/>';
  var E_SML = '<circle cx="17.8" cy="21.4" r="2.1" fill="#4A3212" stroke="none"/><circle cx="30.2" cy="21.4" r="2.1" fill="#4A3212" stroke="none"/>';
  var E_UP = '<path d="M14 22.6c1.4-3.6 5.6-3.6 7 0"/><path d="M27 22.6c1.4-3.6 5.6-3.6 7 0"/>';
  var E_DN = '<path d="M14 19.6c1.4 3.6 5.6 3.6 7 0"/><path d="M27 19.6c1.4 3.6 5.6 3.6 7 0"/>';
  var E_FLAT = '<path d="M14.6 21h6.2"/><path d="M27.2 21h6.2"/>';
  var E_HALF = '<path d="M14.2 19.6h6.6"/><path d="M27.2 19.6h6.6"/><circle cx="17.5" cy="22" r="2.1" fill="#4A3212" stroke="none"/><circle cx="30.5" cy="22" r="2.1" fill="#4A3212" stroke="none"/>';
  var E_WIDE = '<ellipse cx="17.5" cy="20.8" rx="3.5" ry="4.2" fill="#fff" stroke="#4A3212" stroke-width="1.7"/><ellipse cx="30.5" cy="20.8" rx="3.5" ry="4.2" fill="#fff" stroke="#4A3212" stroke-width="1.7"/><circle cx="17.5" cy="21.6" r="1.8" fill="#4A3212" stroke="none"/><circle cx="30.5" cy="21.6" r="1.8" fill="#4A3212" stroke="none"/>';
  var E_ROLL = '<ellipse cx="17.5" cy="20.8" rx="3.5" ry="4.2" fill="#fff" stroke="#4A3212" stroke-width="1.7"/><ellipse cx="30.5" cy="20.8" rx="3.5" ry="4.2" fill="#fff" stroke="#4A3212" stroke-width="1.7"/><circle cx="17.5" cy="18.2" r="1.7" fill="#4A3212" stroke="none"/><circle cx="30.5" cy="18.2" r="1.7" fill="#4A3212" stroke="none"/>';
  var E_X = '<path d="M15 18.8l5 4.6M20 18.8l-5 4.6"/><path d="M28 18.8l5 4.6M33 18.8l-5 4.6"/>';
  var E_HEART = heart(17.5, 21, 0.62, '#F2445F') + heart(30.5, 21, 0.62, '#F2445F');
  var E_STAR = star(17.5, 21, 0.72, '#FFF1B8') + star(30.5, 21, 0.72, '#FFF1B8');
  var BROW_ANG = '<path d="M13.6 15.4l6.6 2.6"/><path d="M34.4 15.4l-6.6 2.6"/>';
  var BROW_SAD = '<path d="M13.8 17.6l6.4-2.2"/><path d="M34.2 17.6l-6.4-2.2"/>';
  var BLUSH = '<ellipse cx="11.9" cy="27.2" rx="4.1" ry="2.7" fill="#F4736B" opacity=".4" stroke="none"/><ellipse cx="36.1" cy="27.2" rx="4.1" ry="2.7" fill="#F4736B" opacity=".4" stroke="none"/>';
  var BLUSH2 = '<ellipse cx="11.6" cy="27" rx="4.6" ry="3.1" fill="#F0514E" opacity=".62" stroke="none"/><ellipse cx="36.4" cy="27" rx="4.6" ry="3.1" fill="#F0514E" opacity=".62" stroke="none"/>';
  var M_SMILE = '<path d="M17.4 29.4c1.9 2.7 4.6 4 6.6 4s4.7-1.3 6.6-4"/>';
  var M_SMALL = '<path d="M20.4 30.4c1.2 1.7 5.8 1.7 7 0"/>';
  var M_FLAT = '<path d="M19.6 31.4h8.8"/>';
  var M_FROWN = '<path d="M17.6 33.4c1.9-2.7 4.6-4 6.6-4s4.7 1.3 6.6 4"/>';
  var M_WAVE = '<path d="M19.4 31.4c1.5-2.2 3.1 2.2 4.6 0s3.1 2.2 4.6 0"/>';
  var M_OPEN = '<path d="M16.6 29.2h14.8c0 5.3-3.3 8.1-7.4 8.1s-7.4-2.8-7.4-8.1z" fill="#4A3212" stroke="none"/><path d="M20.4 36.2c.8-1.8 6.4-1.8 7.2 0a4.6 4.6 0 0 1-7.2 0z" fill="#F2756F" stroke="none"/>';
  var M_O = '<ellipse cx="24" cy="31.6" rx="3.3" ry="4.1" fill="#4A3212" stroke="none"/>';
  var M_TONGUE = '<path d="M18.2 29.6h11.6c0 3.9-2.6 5.9-5.8 5.9s-5.8-2-5.8-5.9z" fill="#4A3212" stroke="none"/><path d="M21.2 34.2h5.6v2.3a2.8 2.8 0 0 1-5.6 0z" fill="#F2756F" stroke="none"/>';
  var M_SMUG = '<path d="M19 31.6c2.6 2.4 6.6 1.6 8.6-1.4"/>';
  var TEAR_L = '<path d="M14.6 24.8c1.8 3 2.1 4.8 1.5 5.9a1.9 1.9 0 0 1-3.4-.2c-.6-1.2 0-2.9 1.9-5.7z" fill="#6EC6FF" stroke="none"/>';
  var TEAR_R = '<path d="M33.4 24.8c1.9 2.8 2.5 4.5 1.9 5.7a1.9 1.9 0 0 1-3.4.2c-.6-1.1-.3-2.9 1.5-5.9z" fill="#6EC6FF" stroke="none"/>';
  var STREAM = '<path d="M14.2 24h3.4v10.4a1.7 1.7 0 0 1-3.4 0z" fill="#6EC6FF" stroke="none"/><path d="M30.4 24h3.4v10.4a1.7 1.7 0 0 1-3.4 0z" fill="#6EC6FF" stroke="none"/>';
  var SWEAT = '<path d="M37.6 11.4c2.4 3.6 3.2 5.8 2.4 7.2a2.5 2.5 0 0 1-4.5-.2c-.8-1.5-.1-3.8 2.1-7z" fill="#6EC6FF" stroke="none"/>';
  var ANGER = '<path d="M33.8 10.6c1.3.6 2 1.6 2.1 3M37.8 11.8c-.5 1.3-1.4 2.1-2.8 2.5" stroke="#E0453C" stroke-width="2.2" fill="none" stroke-linecap="round"/>';
  var ZZZ = '<path d="M31 6h5l-5 5.6h5" stroke="#8C9BC2" stroke-width="1.8" fill="none" stroke-linecap="round" stroke-linejoin="round"/><path d="M38 13h3.6l-3.6 4h3.6" stroke="#8C9BC2" stroke-width="1.6" fill="none" stroke-linecap="round" stroke-linejoin="round"/>';

  // ── 表情清單（id、名稱＝插進訊息的代號、圖）────────────────
  var L = [
    ['smile', '微笑', face(E_DOT + M_SMILE)],
    ['grin', '大笑', face(E_UP + M_OPEN)],
    ['giggle', '偷笑', face(E_DN + M_SMALL, BLUSH)],
    ['shy', '害羞', face(E_UP + M_SMALL, BLUSH2)],
    ['blush', '臉紅', face(E_DOT + M_SMILE, BLUSH2)],
    ['love', '愛心眼', face(E_HEART + M_SMILE, BLUSH)],
    ['kiss', '親親', face('<path d="M14 22.4c1.4-3.6 5.6-3.6 7 0"/><circle cx="30.5" cy="21" r="2.8" fill="#4A3212" stroke="none"/><ellipse cx="25" cy="31.4" rx="3" ry="2.4"/>', heart(38, 28, 0.78, '#F2445F'))],
    ['airkiss', '飛吻', face(E_DN + '<ellipse cx="24" cy="31.4" rx="3.2" ry="2.5"/>', heart(37.5, 25, 0.68, '#F2445F') + heart(43, 16.5, 0.44, '#FF8DA1'))],
    ['wink', '眨眼', face('<circle cx="17.5" cy="21" r="2.8" fill="#4A3212" stroke="none"/><path d="M27 22.4c1.4-3.6 5.6-3.6 7 0"/>' + M_SMILE)],
    ['proud', '得意', face(E_DN + M_SMUG, '<path d="M38 20.6c2.8-1 4.6-.6 6 .8M38 25c2.6.2 4 1 4.8 2.4" stroke="#FFB13F" stroke-width="2" fill="none" stroke-linecap="round"/>')],
    ['sly', '壞笑', face(E_HALF + M_SMUG)],
    ['cry', '哭', face(E_DN + M_FROWN + BROW_SAD, TEAR_L + TEAR_R)],
    ['sob', '大哭', face(BROW_SAD + E_DN + M_OPEN, STREAM)],
    ['grieve', '委屈', face(BROW_SAD + E_WIDE + M_WAVE, '<ellipse cx="17.5" cy="24.4" rx="2.2" ry="1.6" fill="#6EC6FF" opacity=".75"/><ellipse cx="30.5" cy="24.4" rx="2.2" ry="1.6" fill="#6EC6FF" opacity=".75"/>')],
    ['sad', '難過', face(BROW_SAD + E_DOT + M_FROWN)],
    ['angry', '生氣', face(BROW_ANG + E_DOT + M_FROWN, ANGER)],
    ['rage', '炸毛', face(BROW_ANG + E_X + M_OPEN, ANGER + '<path d="M10.4 12.6c1.2 1 1.6 2.2 1.2 3.6M6.6 16.4c1.4.4 2.2 1.2 2.6 2.6" stroke="#E0453C" stroke-width="2.2" fill="none" stroke-linecap="round"/>')],
    ['meh', '無奈', face(E_FLAT + M_WAVE, SWEAT)],
    ['roll', '翻白眼', face(E_ROLL + M_FLAT)],
    ['sweat', '汗', face(E_DN + M_SMALL, SWEAT)],
    ['wow', '驚訝', face(E_WIDE + M_O)],
    ['shock', '嚇到', face(BROW_SAD + E_WIDE + M_OPEN, '<path d="M7.4 9.6l3.4 3.2M40.6 9.6l-3.4 3.2M4.6 21h4M43.4 21h-4" stroke="#8C9BC2" stroke-width="2" fill="none" stroke-linecap="round"/>')],
    ['think', '思考', face('<path d="M13.4 16.2c2.2-1.6 4.6-1.6 6.8 0"/>' + E_SML + '<path d="M20.4 31.6c2 1.4 4.6 1.4 6.6 0"/>', '<circle cx="39" cy="33" r="3.4" fill="#fff" opacity=".9"/><circle cx="44" cy="38.4" r="2" fill="#fff" opacity=".75"/>')],
    ['huh', '疑惑', face('<path d="M13.4 16.6c2.2-2 4.6-2 6.8 0"/>' + E_SML + '<path d="M20.4 31.4c1.6 1.6 3.4 1.6 6.6-.4"/>', '<path d="M37.2 10.6a3.4 3.4 0 1 1 3.6 5c-.8.5-1.1 1.2-1.1 2.2" stroke="#8C9BC2" stroke-width="2.4" fill="none" stroke-linecap="round"/><circle cx="39.6" cy="22.4" r="1.5" fill="#8C9BC2"/>')],
    ['sleepy', '睏', face(E_HALF + M_SMALL, '<path d="M38.4 14.4c2.3 3.4 3 5.5 2.2 6.8a2.4 2.4 0 0 1-4.2-.2c-.8-1.4-.1-3.6 2-6.6z" fill="#6EC6FF" stroke="none"/>')],
    ['sleep', '睡覺', face(E_DN + '<ellipse cx="24" cy="31.8" rx="2.6" ry="3.2" fill="#4A3212" stroke="none"/>', ZZZ)],
    ['blank', '發呆', face(E_SML + '<path d="M21.6 31.6h4.8"/>', '<circle cx="34" cy="10" r="1.5" fill="#8C9BC2"/><circle cx="39" cy="10" r="1.5" fill="#8C9BC2"/><circle cx="44" cy="10" r="1.5" fill="#8C9BC2"/>')],
    ['hope', '期待', face(E_STAR + M_OPEN, BLUSH)],
    ['moved', '感動', face('<path d="M14 22.6c1.4-3.6 5.6-3.6 7 0"/><path d="M27 22.6c1.4-3.6 5.6-3.6 7 0"/>' + M_SMALL, TEAR_L + TEAR_R + BLUSH)],
    ['facepalm', '捂臉', face(BROW_SAD + E_DN + M_WAVE, '<g fill="url(#h)" stroke="#8A5A22" stroke-width="1.5" stroke-linejoin="round"><rect x="9.6" y="25.4" width="6.8" height="15.6" rx="3.4" transform="rotate(-9 13 33.2)"/><rect x="16.8" y="23.8" width="6.8" height="17.2" rx="3.4" transform="rotate(-3 20.2 32.4)"/><rect x="24" y="23.8" width="6.8" height="17.2" rx="3.4" transform="rotate(3 27.4 32.4)"/><rect x="31.2" y="25.4" width="6.8" height="15.6" rx="3.4" transform="rotate(9 34.6 33.2)"/></g>')],
    ['zip', '閉嘴', face(E_DOT, '<path d="M16 31.4h16" stroke="#4A3212" stroke-width="2.4" stroke-linecap="round" fill="none"/><path d="M18 29.6v3.6M22 29.6v3.6M26 29.6v3.6M30 29.6v3.6" stroke="#4A3212" stroke-width="1.5" stroke-linecap="round" fill="none"/>')],
    ['shh', '噓', face(E_DOT + '<path d="M20.8 31.4c1.3 1.5 5.1 1.5 6.4 0"/>', '<rect x="21.2" y="24.6" width="5.8" height="20" rx="2.9" fill="url(#h)" stroke="#8A5A22" stroke-width="1.6"/><path d="M24.1 29.4v10" stroke="#8A5A22" stroke-opacity=".4" stroke-width="1.2" fill="none" stroke-linecap="round"/>')],
    ['tongue', '吐舌', face(E_UP, M_TONGUE + BLUSH)],
    ['yum', '饞', face(E_DN + '<path d="M17.6 29.2c2 2.6 4.6 3.8 6.6 3.8s4.6-1.2 6.6-3.8"/>', '<path d="M26.4 32.6h3.2v4.4a1.6 1.6 0 0 1-3.2 0z" fill="#6EC6FF" stroke="none"/>')],
    ['dizzy', '暈', face('<path d="M20.6 21a3.2 3.2 0 1 1-3.2-3.2 3.2 3.2 0 0 1 2.2 5.4" /><path d="M33.8 21a3.2 3.2 0 1 1-3.2-3.2 3.2 3.2 0 0 1 2.2 5.4"/>' + M_WAVE)],
    ['sick', '病', face(E_X + M_WAVE, '<rect x="14" y="27" width="20" height="10" rx="4" fill="#DCEBFF" stroke="#8FA8CE" stroke-width="1.4"/><path d="M14 30h20" stroke="#8FA8CE" stroke-width="1.2" fill="none"/>')],
    ['cool', '酷', face(M_SMUG, '<path d="M9.6 17h28.8l-1 3.4c-.6 2-2.2 3.4-4.4 3.4h-3.6c-2 0-3.4-1.2-4-3l-.6-1.8h-1.4l-.6 1.8c-.6 1.8-2 3-4 3h-3.6c-2.2 0-3.8-1.4-4.4-3.4z" fill="#2B3456" stroke="#151B30" stroke-width="1.2" stroke-linejoin="round"/><path d="M12.6 19.4c1.4-.6 3-.7 4.6-.2" stroke="#fff" stroke-opacity=".5" stroke-width="1.4" fill="none" stroke-linecap="round"/>')],
    ['hug', '抱抱', face(E_DN + M_SMALL, BLUSH + '<g fill="url(#h)" stroke="#8A5A22" stroke-width="1.6"><ellipse cx="8.8" cy="33.4" rx="6.6" ry="5.2" transform="rotate(-22 8.8 33.4)"/><ellipse cx="39.2" cy="33.4" rx="6.6" ry="5.2" transform="rotate(22 39.2 33.4)"/></g><g fill="none" stroke="#8A5A22" stroke-opacity=".4" stroke-width="1.2" stroke-linecap="round"><path d="M6.4 30.4l3.4 5M11 28.8l3 5.2M36.6 28.8l-3 5.2M41.2 30.4l-3.4 5"/></g>')],
    // 手勢
    ['like', '讚', raw('<rect x="14.4" y="21" width="20" height="17.4" rx="7.4" fill="url(#h)" stroke="#8A5A22" stroke-width="1.8"/><rect x="14.6" y="9.6" width="8" height="14.4" rx="4" fill="url(#h)" stroke="#8A5A22" stroke-width="1.8"/><path d="M22.6 26.6h10M22.6 32.4h10" stroke="#8A5A22" stroke-opacity=".45" stroke-width="1.4" fill="none" stroke-linecap="round"/>')],
    ['clap', '鼓掌', raw('<g stroke="#8A5A22" stroke-width="1.8" fill="url(#h)"><rect x="7.6" y="20" width="16" height="13" rx="6.5" transform="rotate(-16 15.6 26.5)"/><rect x="24.4" y="20" width="16" height="13" rx="6.5" transform="rotate(16 32.4 26.5)"/></g><path d="M24 7.6v4.4M14.2 10.4l2.4 3.8M33.8 10.4l-2.4 3.8" stroke="#FFB13F" stroke-width="2.3" stroke-linecap="round" fill="none"/>')],
    ['wave', '揮手', raw('<g fill="url(#h)" stroke="#8A5A22" stroke-width="1.6"><rect x="17.4" y="8.6" width="5.4" height="17" rx="2.7"/><rect x="23" y="6.6" width="5.4" height="19" rx="2.7"/><rect x="28.6" y="8.6" width="5.4" height="17" rx="2.7"/><rect x="33.8" y="13" width="5.2" height="12.6" rx="2.6"/><rect x="15.6" y="19" width="24" height="20" rx="9.4"/></g><path d="M10.6 17.4a9.4 9.4 0 0 0 0 13.2M5.6 13.6a15.4 15.4 0 0 0 0 20.8" fill="none" stroke="#FFB13F" stroke-width="2.3" stroke-linecap="round"/>')],
    ['fingerheart', '比心', raw('<rect x="13" y="22.4" width="22" height="17.2" rx="8" fill="url(#h)" stroke="#8A5A22" stroke-width="1.8"/><path d="M18.6 27.6h10.8" stroke="#8A5A22" stroke-opacity=".45" stroke-width="1.4" fill="none" stroke-linecap="round"/>' + heart(24, 13.6, 1.25, 'url(#r)'))],
    ['plead', '拜託', raw('<g fill="url(#h)" stroke="#8A5A22" stroke-width="1.8" stroke-linejoin="round"><path d="M23 8.4c-5.4 6.4-9.4 12.6-9.4 18.4 0 6.2 4.2 10.6 9.4 10.6z"/><path d="M25 8.4c5.4 6.4 9.4 12.6 9.4 18.4 0 6.2-4.2 10.6-9.4 10.6z"/></g>' + star(8, 13, 0.62, '#FFC94A') + star(40.4, 16, 0.5, '#FFC94A'))],
    ['ok', '好的', raw('<g fill="url(#h)" stroke="#8A5A22" stroke-width="1.7" stroke-linejoin="round"><rect x="24.6" y="6.6" width="5.6" height="18" rx="2.8"/><rect x="30" y="9.4" width="5.6" height="15.2" rx="2.8"/><rect x="35.2" y="13.4" width="5.4" height="11.2" rx="2.7"/><rect x="18.4" y="22" width="22.4" height="18.4" rx="8.6"/><path d="M19.4 23.4a7.8 7.8 0 1 0 1.6 14" fill="none" stroke-width="5.2" stroke-linecap="round"/></g>')],
    ['fight', '加油', raw('<rect x="12" y="16.6" width="24" height="20.4" rx="9.4" fill="url(#h)" stroke="#8A5A22" stroke-width="1.8"/><path d="M17.6 23h11.4M17.6 29h11.4" stroke="#8A5A22" stroke-opacity=".45" stroke-width="1.5" fill="none" stroke-linecap="round"/><path d="M38.4 19.4l4.6-4M40 27h4.6M38 33.6l4 3.4" stroke="#FFB13F" stroke-width="2.3" stroke-linecap="round" fill="none"/>')],
    // 物件
    ['heart', '愛心', raw(heart(24, 25, 3.1, 'url(#r)') + '<path d="M16.2 16.6a4.6 4.6 0 0 1 4.4-2.4" stroke="#fff" stroke-opacity=".6" stroke-width="2.6" fill="none" stroke-linecap="round"/>')],
    ['broken', '碎心', raw('<g transform="translate(24 25) scale(3.1)"><path d="M-.6 3.6C-5.1-.3-6.3-2.6-6.3-4.6A3.5 3.5 0 0 1-.6-6.5l.6 2-1.6 1.6 1.4 1.5-1.2 1.8 1.8 1.4z" fill="url(#r)"/><path d="M.6 3.6l-1.2-1.8 1.8-1.4-1.2-1.8L1.6-2.9 0-4.5l.4-2a3.5 3.5 0 0 1 5.9 1.9c0 2-1.4 4.3-5.7 8.2z" fill="url(#r)" opacity=".82"/></g>')],
    ['star', '星星', raw(star(24, 24, 3.3, '#FFC94A') + star(24, 24, 1.5, '#FFF0B8'))],
    ['moon', '月亮', raw('<path d="M30 6a19 19 0 1 0 12 32A20 20 0 0 1 30 6z" fill="#FFD67A" stroke="#D9A42C" stroke-width="1.4" stroke-linejoin="round"/>' + star(37.6, 12.6, 0.58, '#FFF0B8'))],
    ['sun', '太陽', raw('<circle cx="24" cy="24" r="10.4" fill="#FFC94A" stroke="#E09C21" stroke-width="1.4"/><path d="M24 4.6v5M24 38.4v5M4.6 24h5M38.4 24h5M10.2 10.2l3.6 3.6M34.2 34.2l3.6 3.6M37.8 10.2l-3.6 3.6M13.8 34.2l-3.6 3.6" stroke="#FFB13F" stroke-width="2.8" stroke-linecap="round" fill="none"/>')],
    ['rain', '下雨', raw('<path d="M14.6 25.6a7.4 7.4 0 0 1 .8-14.7 9.4 9.4 0 0 1 17.6-1.2 7.2 7.2 0 0 1-1 15.9z" fill="#E6EEFC" stroke="#9FB4D8" stroke-width="1.5" stroke-linejoin="round"/><path d="M16.6 30.4l-2.4 7M24 30.4l-2.4 7M31.4 30.4L29 37.4" stroke="#6EC6FF" stroke-width="2.8" stroke-linecap="round" fill="none"/>')],
    ['umbrella', '傘', raw('<path d="M5.4 25.6a18.6 18.6 0 0 1 37.2 0c-3-2.4-6.2-2.4-9.3 0-3.1-2.4-6.2-2.4-9.3 0-3.1-2.4-6.2-2.4-9.3 0-3.1-2.4-6.3-2.4-9.3 0z" fill="#F2756F" stroke="#C4453F" stroke-width="1.4" stroke-linejoin="round"/><path d="M24 25.6v12.2a3.6 3.6 0 0 1-7.2 0" stroke="#8A5A22" stroke-width="2.6" fill="none" stroke-linecap="round"/><path d="M24 7v-2.4" stroke="#8A5A22" stroke-width="2.2" fill="none" stroke-linecap="round"/>')],
    ['coffee', '咖啡', raw('<path d="M9.6 17.4h24v12.4a9.4 9.4 0 0 1-9.4 9.4h-5.2a9.4 9.4 0 0 1-9.4-9.4z" fill="#FFF3DF" stroke="#8A5A22" stroke-width="1.8" stroke-linejoin="round"/><path d="M11.6 19.6h20v4.4h-20z" fill="#8A5A22" opacity=".75"/><path d="M33.6 20.6h3.4a5 5 0 0 1 0 10h-3.4" fill="none" stroke="#8A5A22" stroke-width="1.8"/><path d="M16 12.6c-1.6-2 .4-3.4 0-5.4M23 12.6c-1.6-2 .4-3.4 0-5.4M30 12.6c-1.6-2 .4-3.4 0-5.4" stroke="#C9A76A" stroke-width="1.8" stroke-linecap="round" fill="none"/>')],
    ['cake', '蛋糕', raw('<rect x="8.6" y="24" width="30.8" height="14.4" rx="3.4" fill="#FFF3DF" stroke="#8A5A22" stroke-width="1.7"/><path d="M8.6 28.4c3 0 3 2.6 6 2.6s3-2.6 6-2.6 3 2.6 6 2.6 3-2.6 6-2.6 3 2.6 6.8 2.6" fill="none" stroke="#F2756F" stroke-width="2.4" stroke-linecap="round"/><rect x="21.8" y="13.6" width="4.4" height="10.4" rx="1.6" fill="#F2756F" stroke="#C4453F" stroke-width="1.2"/><path d="M24 13.4c-2.4-2.2 0-4.2 0-6 0 1.8 2.4 3.8 0 6z" fill="#FFC94A" stroke="none"/>')],
    ['flower', '花', raw('<g fill="#F2756F" stroke="#C4453F" stroke-width="1.3"><ellipse cx="24" cy="12.6" rx="5.4" ry="7"/><ellipse cx="34.2" cy="20" rx="5.4" ry="7" transform="rotate(72 34.2 20)"/><ellipse cx="30.3" cy="32" rx="5.4" ry="7" transform="rotate(144 30.3 32)"/><ellipse cx="17.7" cy="32" rx="5.4" ry="7" transform="rotate(216 17.7 32)"/><ellipse cx="13.8" cy="20" rx="5.4" ry="7" transform="rotate(288 13.8 20)"/></g><circle cx="24" cy="23.4" r="5.4" fill="#FFC94A" stroke="#E09C21" stroke-width="1.3"/>')],
    ['letter', '信', raw('<rect x="6.6" y="12" width="34.8" height="24" rx="3.6" fill="#FFF3DF" stroke="#8A5A22" stroke-width="1.8"/><path d="M6.6 15.4L24 27.4l17.4-12" fill="none" stroke="#8A5A22" stroke-width="1.8" stroke-linejoin="round"/>' + heart(36, 31.4, 0.78, 'url(#r)'))],
    ['bell', '鈴鐺', raw('<path d="M24 7.6a10.6 10.6 0 0 1 10.6 10.6c0 7 1.8 9.6 3.4 11.6H10a17 17 0 0 0 3.4-11.6A10.6 10.6 0 0 1 24 7.6z" fill="#FFC94A" stroke="#D9A42C" stroke-width="1.7" stroke-linejoin="round"/><path d="M19.4 33.4a4.6 4.6 0 0 0 9.2 0" fill="#FFC94A" stroke="#D9A42C" stroke-width="1.7"/><circle cx="24" cy="6" r="2.2" fill="#D9A42C"/>')],
    ['gift', '禮物', raw('<rect x="7.6" y="19" width="32.8" height="20.4" rx="3" fill="#F2756F" stroke="#C4453F" stroke-width="1.6"/><rect x="6" y="13" width="36" height="7.4" rx="2.4" fill="#FF938E" stroke="#C4453F" stroke-width="1.6"/><path d="M24 13v26.4" stroke="#FFC94A" stroke-width="3.4" fill="none"/><path d="M24 13c-4.6 0-8-1.4-8-4s4.4-2.4 8 4c3.6-6.4 8-6.6 8-4s-3.4 4-8 4z" fill="#FFC94A" stroke="#D9A42C" stroke-width="1.3" stroke-linejoin="round"/>')],
    ['coin', '虹幣', raw('<circle cx="24" cy="24" r="18.4" fill="url(#a)" stroke="#C47F1C" stroke-width="1.6"/><circle cx="24" cy="24" r="13.6" fill="none" stroke="#C47F1C" stroke-opacity=".55" stroke-width="1.2"/><path d="M14.4 27.4a9.6 9.6 0 0 1 19.2 0" fill="none" stroke="#F2756F" stroke-width="2.6" stroke-linecap="round"/><path d="M18 27.4a6 6 0 0 1 12 0" fill="none" stroke="#FFC94A" stroke-width="2.4" stroke-linecap="round"/><path d="M21.6 27.4a2.4 2.4 0 0 1 4.8 0" fill="none" stroke="#6EC6FF" stroke-width="2.2" stroke-linecap="round"/>')],
    ['fire', '火苗', raw('<path d="M24 5c8 7.4 12.4 13 12.4 19.6A12.4 12.4 0 0 1 11.6 24.6C11.6 20 14 16.4 17 13.6c.2 3.4 1.4 5.4 3 6.2-.6-5.6 1-10.4 4-14.8z" fill="#FF8A3D" stroke="#DB5C1E" stroke-width="1.4" stroke-linejoin="round"/><path d="M24 20.6c3.8 3.6 5.8 6.4 5.8 9.4a5.8 5.8 0 0 1-11.6 0c0-2.6 1.6-5.4 5.8-9.4z" fill="#FFC94A" stroke="none"/>')],
    ['note', '音符', raw('<path d="M19.4 32V10.4l16-3.4v18" fill="none" stroke="#6E7FB8" stroke-width="2.8" stroke-linecap="round" stroke-linejoin="round"/><ellipse cx="14.6" cy="32.6" rx="6" ry="4.8" transform="rotate(-18 14.6 32.6)" fill="#6E7FB8"/><ellipse cx="30.6" cy="29" rx="5.4" ry="4.4" transform="rotate(-18 30.6 29)" fill="#6E7FB8"/>')]
  ];

  var BY = {}, NAMES = [];
  L.forEach(function (x) {
    var o = { id: x[0], n: x[1], svg: x[2], tok: '[' + x[1] + ']' };
    o.uri = 'data:image/svg+xml;charset=utf-8,' + encodeURIComponent(x[2]);
    BY[o.tok] = o; BY[o.id] = o; NAMES.push(x[1]);
  });
  // 代號比對：[微笑] 這種，長的名字排前面才不會被短的先吃掉
  var RE = null;
  function build() {
    RE = new RegExp('\\[(' + NAMES.slice().sort(function (a, b) { return b.length - a.length; }).join('|') + ')\\]', 'g');
  }
  build();
  // 畫面轉簡體之後代號也會變成簡體（愛心眼 → 爱心眼），所以兩種寫法都要認得
  var synced = false;
  function sync() {
    if (synced || !window.YWHans || typeof window.YWHans.conv !== 'function') return;
    synced = true;
    var add = [];
    L.forEach(function (x) {
      var o = BY[x[0]], sn = '';
      try { sn = window.YWHans.conv(o.n); } catch (e) { sn = ''; }
      if (sn && sn !== o.n && !BY['[' + sn + ']']) { BY['[' + sn + ']'] = o; add.push(sn); }
    });
    if (add.length) { NAMES = NAMES.concat(add); build(); }
  }

  window.WEMO = {
    list: L.map(function (x) { return BY[x[0]]; }),
    get: function (k) { return BY[k] || null; },
    re: function () { sync(); RE.lastIndex = 0; return RE; },
    has: function (s) { sync(); RE.lastIndex = 0; return RE.test(String(s || '')); }
  };
})();
