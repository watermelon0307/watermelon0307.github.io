// 遊戲大廳的目錄。每款遊戲是自己的頁面（page）；封面是它自己的畫面（covers/<page>.webp）
const g=(page,name,kinds,line,seats='')=>({page,name,kinds:kinds.split(' '),line,seats});
export const GAMES=[
  g('BoardClub','桌遊俱樂部','board','五子棋、黑白棋、城市夜話'),
  g('Werewolf','狼人殺','riddle','入夜行動，白天投票','6–12 人'),
  g('Mystery','迷霧劇場','riddle','搜證、對質、多重結局','AI 主持'),
  g('CatPanic','失控貓咪','card','別抽到失控的那一張','2–6 人'),
  g('Tycoon','餘溫大富翁','board','三座微縮世界','2–6 人'),
  g('EternalNight','永夜圓桌','riddle','遠征、投票、藏好身份','5–10 人'),
  g('CardClub','虹色失序','card','對色出牌，剩一張要喊','2–10 人'),
  g('Hop','兔兔跳跳','party','按住蓄力，放開就跳','1–8 人'),
  g('ChessClub','西洋棋','board','十級對手，八種棋風','1–2 人'),
  g('XiangqiClub','中國象棋','board','對弈、殘局、每日棋題','1–2 人'),
  g('DrawParty','傳話遊戲','party','你寫、我畫、下一個猜','2–16 人'),
  g('Undercover','誰是臥底','riddle','只有一個人的詞不一樣','3–16 人'),
  g('LiarManor','謊言公館','card','蓋牌出手，敢不敢揭穿','2–6 人'),
  g('HeartPanic','大心臟','card','喊到就拍，最慢的收牌','2–16 人'),
  g('TrpgClub','冒險者公會','quest','AI 主持，骰子說了算','1–6 人'),
  g('Scripts','劇本庫','riddle','你決定故事往哪裡走','1 人'),
];
export const game=page=>GAMES.find(x=>x.page===page)||null;
export const KINDS=[['','全部'],['card','紙牌'],['board','棋盤'],['riddle','推理'],['party','派對']];
