/* chizu
{
  "id": "mandala", "name": "曼陀羅九宮格", "version": "1.0.0", "author": "芝芝", "icon": "grid-3x3", "chizu": ">=1.0.0",
  "desc": "一個目標拆成八個方向，每個方向再想八件事。",
  "canvas": [{ "id": "grid", "name": "曼陀羅九宮格", "icon": "grid-3x3", "group": "idea" }]
}
*/
const TONES = ['sea', 'matcha', 'strawberry', 'taro', null, 'caramel', 'cocoa', 'gray', 'sea'], SIZE = 112, GAP = 8, BLOCK = SIZE * 3 + GAP * 2 + 28;
chizu.canvas('grid', () => {
  const b = chizu.board();
  for (let k = 0; k < 9; k++) for (let i = 0; i < 9; i++) {
    const x = (k % 3) * BLOCK + (i % 3) * (SIZE + GAP), y = Math.floor(k / 3) * BLOCK + Math.floor(i / 3) * (SIZE + GAP), core = k === 4, mid = i === 4, side = core && !mid ? i : k, text = core && mid ? '寫下你的目標' : core ? `方向 ${i < 4 ? i + 1 : i}` : mid ? `方向 ${k < 4 ? k + 1 : k}` : '';
    b.box(text, x, y, SIZE, SIZE, core && mid ? 'cheese' : mid || core ? TONES[side] : null, { bold: core && mid, fontSize: core && mid ? 18 : 15 });
  }
  return b.doc();
});
