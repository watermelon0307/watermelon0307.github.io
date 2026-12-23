// 公式編輯器的鍵盤：只有資料。鍵面就是那條公式自己，□ 是要填的地方。
//   [畫在鍵上的, 打進去的, 名字]；打進去的字裡 ‸ 是打完之後游標停的地方，選起來的字會放在那裡
const names = 'pm 正負 mp 負正 times 乘 div 除 cdot 點乘 ne 不等於 approx 約等於 equiv 恆等於 sim 相似 cong 全等 propto 正比 le 小於等於 ge 大於等於 ll 遠小於 gg 遠大於 infty 無限大 partial 偏微分 nabla 梯度 in 屬於 notin 不屬於 subset 包含於 subseteq 包含於或等於 cup 聯集 cap 交集 emptyset 空集合 forall 對所有 exists 存在 neg 非 land 且 lor 或 therefore 所以 because 因為 angle 角 triangle 三角形 perp 垂直 parallel 平行 degree 度 ldots 省略號 cdots 置中的省略號 hbar 約化普朗克常數 ell 手寫的l to 趨近於 leftarrow 左箭頭 leftrightarrow 雙向箭頭 Rightarrow 推得 Leftarrow 反推 Leftrightarrow 等價 mapsto 對應到 uparrow 上箭頭 downarrow 下箭頭 rightleftharpoons 可逆反應 longrightarrow 長箭頭'.split(' ');
const NAME = new Map(names.flatMap((x, i) => (i % 2 ? [] : [[x, names[i + 1]]])));
const cmd = (t) => t.split(' ').map((w) => ['\\' + w, '\\' + w + ' ', NAME.get(w) || w]);
const typed = (t) => t.split(' ').map((c) => [c, c, c]);
export const PAGES = [
  ['常用', [
    ['A=\\pi r^2', '圓面積'], ['a^2+b^2=c^2', '畢氏定理'], ['x=\\frac{-b\\pm\\sqrt{b^2-4ac}}{2a}', '二次方程式的解'], ['A=P\\left(1+\\frac{r}{n}\\right)^{nt}', '複利'],
    ['\\bar{x}=\\frac{1}{n}\\sum_{i=1}^{n}x_i', '平均數'], ['\\sigma=\\sqrt{\\frac{1}{n}\\sum_{i=1}^{n}(x_i-\\mu)^2}', '標準差'], ['\\begin{cases}x+y=5\\\\2x-y=1\\end{cases}', '聯立方程式'], ['\\begin{pmatrix}a&b\\\\c&d\\end{pmatrix}', '矩陣'],
    ['f\'(x)=\\lim_{h\\to 0}\\frac{f(x+h)-f(x)}{h}', '導數'], ['\\int_a^b f(x)\\,dx=F(b)-F(a)', '定積分'], ['c^2=a^2+b^2-2ab\\cos C', '餘弦定理'], ['\\binom{n}{k}=\\frac{n!}{k!(n-k)!}', '組合'],
    ['\\sum_{k=0}^{\\infty}ar^k=\\frac{a}{1-r}', '等比級數'], ['e^{i\\pi}+1=0', '歐拉恆等式']
  ].map(([t, n]) => [t, t, n])],
  ['數字', [...typed('7 8 9'), ['\\div', '\\div ', '除'], ...typed('x y 4 5 6'), ['\\times', '\\times ', '乘'], ...typed('a b 1 2 3 - n i 0 . = + ( ) , : ! / < >')]],
  ['結構', [
    ['\\frac{□}{□}', '\\frac{‸}{}', '分數'], ['□^{□}', '^{‸}', '上標、次方'], ['□_{□}', '_{‸}', '下標'], ['\\sqrt{□}', '\\sqrt{‸}', '根號'], ['\\sqrt[□]{□}', '\\sqrt[‸]{}', '幾次方根'], ['\\left(□\\right)', '\\left(‸\\right)', '括號，會跟著長高'],
    ['\\sum_{□}^{□}', '\\sum_{‸}^{}', '總和'], ['\\prod_{□}^{□}', '\\prod_{‸}^{}', '連乘'], ['\\int_{□}^{□}', '\\int_{‸}^{}', '積分'], ['\\iint_{□}', '\\iint_{‸}', '二重積分'], ['\\oint_{□}', '\\oint_{‸}', '環積分'], ['\\lim_{□}', '\\lim_{‸\\to }', '極限'],
    ['\\left|□\\right|', '\\left|‸\\right|', '絕對值'], ['\\left[□\\right]', '\\left[‸\\right]', '中括號'], ['\\left\\{□\\right\\}', '\\left\\{‸\\right\\}', '大括號'], ['\\binom{□}{□}', '\\binom{‸}{}', '組合數'], ['\\vec{□}', '\\vec{‸}', '向量'], ['\\overline{□}', '\\overline{‸}', '上面一條線'],
    ['\\begin{pmatrix}□&□\\\\□&□\\end{pmatrix}', '\\begin{pmatrix}‸&\\\\&\\end{pmatrix}', '矩陣，& 換一格、\\\\ 換一列'], ['\\begin{vmatrix}□&□\\\\□&□\\end{vmatrix}', '\\begin{vmatrix}‸&\\\\&\\end{vmatrix}', '行列式'], ['\\begin{cases}□\\\\□\\end{cases}', '\\begin{cases}‸\\\\\\end{cases}', '分成幾種情況'], ['\\hat{□}', '\\hat{‸}', '尖帽'], ['\\text{文字}', '\\text{‸}', '中文或說明文字'], ['\\boxed{□}', '\\boxed{‸}', '框起來']
  ]],
  ['符號', [...cmd('pm times div cdot ne approx le ge ll gg equiv propto infty partial nabla in notin subset subseteq cup cap emptyset forall exists neg land lor therefore because angle triangle perp parallel sim cong degree ldots cdots'), ['\\%', '\\%', '百分比'], ...[['R', '實數'], ['N', '自然數'], ['Z', '整數'], ['Q', '有理數'], ['C', '複數']].map(([c, n]) => ['\\mathbb{' + c + '}', '\\mathbb{' + c + '}', n]), ...cmd('hbar ell to leftarrow leftrightarrow Rightarrow Leftarrow Leftrightarrow mapsto uparrow downarrow rightleftharpoons longrightarrow'), ['\\xrightarrow{□}', '\\xrightarrow{‸}', '上面有字的箭頭']]],
  ['希臘', cmd('alpha beta gamma delta epsilon zeta eta theta lambda mu nu xi pi rho sigma tau phi varphi chi psi omega Gamma Delta Theta Lambda Xi Pi Sigma Phi Psi Omega kappa iota upsilon varepsilon vartheta')],
  ['函數', [...cmd('sin cos tan cot sec csc arcsin arccos arctan sinh cosh tanh ln log'), ['\\log_{□}', '\\log_{‸}', '指定底數的對數'], ...cmd('exp max min sup inf gcd det dim arg')]]
];
