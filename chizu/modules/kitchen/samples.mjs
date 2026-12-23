// 第一次打開看得到的範例：一格有東西的冰箱、三道食譜、這週的菜單與要買的。
import { store } from '../../core/store.mjs';
import { foods, meals, recipes, wants } from './data.mjs';
import { readIngredient } from './recipe-text.mjs';
import { foodInfo } from './foods.mjs';

export function kitchenSamples({ day }) {
  const put = (book, d) => book.add(d, { sample: true, label: '範例' });
  store.tx('廚房範例', () => {
    for (const [title, place, qty, unit, d, size] of [['鮮乳', 'cold', 1, '瓶', 2, '936ml'], ['雞蛋', 'cold', 8, '顆', 12], ['板豆腐', 'cold', 1, '盒', 1], ['菠菜', 'cold', 1, '把', 0], ['小番茄', 'cold', 1, '盒', 4], ['高麗菜', 'cold', 0.5, '顆', 8], ['起司片', 'cold', 6, '片', 20], ['味噌', 'cold', 1, '', 60], ['水餃', 'frozen', 24, '顆', 70], ['雞腿肉', 'frozen', 2, '片', 40], ['冷凍蔬菜', 'frozen', 1, '包', 90], ['吐司', 'dry', 5, '片', 2], ['洋蔥', 'dry', 3, '顆', 18], ['義大利麵', 'dry', 1, '包', 150], ['香蕉', 'dry', 3, '根', 3]]) put(foods, { title, place, qty, unit, size: size || '', expire: day(d), guess: d > 6, bought: day(-2) });
    const list = [['番茄炒蛋', 2, 15, ['小番茄 1 盒', '雞蛋 3 顆', '蔥 1 根', '鹽 少許'], ['蛋打散加一點鹽，炒到半熟先盛起來', '番茄切塊，中火炒 3 分鐘出汁', '蛋倒回去拌一拌，撒蔥花起鍋'], 4], ['菠菜豆腐味噌湯', 2, 12, ['菠菜 1 把', '板豆腐 1 盒', '味噌 2 大匙', '水 600 ml'], ['水煮滾，豆腐切塊放進去煮 5 分鐘', '菠菜切段，下鍋燙 1 分鐘', '關火，用濾網把味噌化開'], 2], ['奶油蘑菇雞腿義大利麵', 2, 30, ['義大利麵 200 g', '雞腿肉 1 片', '蘑菇 8 朵', '鮮奶油 100 ml', '洋蔥 半顆', '黑胡椒 少許'], ['煮一大鍋水加鹽，下麵煮 8 分鐘', '雞腿皮朝下，中火煎 6 分鐘，切塊', '洋蔥、蘑菇炒軟，加鮮奶油煮 2 分鐘', '麵和雞腿放回去拌勻，撒黑胡椒'], 1]].map(([title, serves, minutes, items, steps, n]) => put(recipes, { title, serves, minutes, items: items.map(readIngredient), steps, cooked: n, cookedAt: day(-6 * n) }));
    put(meals, { title: list[1].title, recipeId: list[1].id, date: day(0), meal: 'dinner', serves: 2 }); put(meals, { title: list[2].title, recipeId: list[2].id, date: day(1), meal: 'dinner', serves: 2 });
    for (const [title, amount] of [['蘑菇', '1 盒'], ['鮮奶油', '1 瓶'], ['衛生紙', '1 串']]) put(wants, { title, amount, aisle: foodInfo(title).aisle, done: false });
  });
}
