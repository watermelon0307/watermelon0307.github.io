import {t,lang} from './strings.mjs';

// Each chapter offers a first fork, two possible detours, a reunion, and a
// closing decision. The passport keeps both outcomes on a later visit.
export const places={
  tide:{name:'白瀨町',en:'SHIRASE',line:'一封沒有門牌的信',stops:[
    ['海邊小站','座椅下壓著一封信，地址只有「聽得見潮聲的房子」。','搭上慢車','車票印著一座燈塔。','沿沙灘走','腳印在退潮的地方拐了個彎。'],
    ['鹽風列車','車掌遞來一張泛黃的時刻表，末班車那一行被畫成了波浪。','描下波浪','線條重疊成港口的輪廓。','問起末班車','車掌指向窗外的渡口。'],
    ['玻璃沙丘','潮池裡閃著一大一小兩塊海玻璃。','撿起青色的','青色玻璃上有一枚船錨。','撿起透明的','透過玻璃看見遠處的帆。'],
    ['舊渡口','渡船靠岸了。船頭掛著一串收件人留下的風鈴。','辨認鈴聲','坡頂傳來一模一樣的回音。','跟著船貓','小貓停在一段藍色石階前。'],
    ['聽潮屋','門廊下，老郵差正在等最後一封信。他把回信交給你們。','把回信寄往春天','來年第一班船多了一袋花種。','把回信寄往冬天','海面落雪時，窗邊亮起一盞燈。']
  ]},
  peak:{name:'九霄境',en:'NINE SKIES',line:'尋找雲上的第七音',stops:[
    ['雲門','山門上只掛了六枚銅鈴。雲裡卻傳來第七個音。','攀上竹梯','竹梯通往雲間的觀星臺。','走過索橋','橋下升起一群白鶴。'],
    ['觀星臺','石盤上的星位在慢慢轉動，只有北邊留著一個空格。','對準北方','星光落在石階的缺口。','倒轉星盤','晨星照出一首藏起來的曲子。'],
    ['鶴影橋','白鶴落在橋頭，翅膀上沾著一點金粉。','等牠帶路','羽翼捲起一條金色的雲路。','沿金粉尋找','橋尾有一雙沾著金粉的木屐。'],
    ['調音坊','製鈴師攤開手掌。缺少的聲音，要用一路聽見的東西來換。','留下一段風聲','鈴心裡多了一顆竹珠。','留下一段腳步聲','鈴心裡多了一粒山石。'],
    ['七音峰','第七枚鈴停在雲海上方，等著最後一陣風。','掛在山門','山下的人也能聽到雲的樂章。','掛在峰頂','每次日出，飛鳥都有了合唱的伴奏。']
  ]},
  grove:{name:'星森嶼',en:'STARWOOD',line:'借一束長夜的光',stops:[
    ['苔徑','森林裡的夜晚比海上長。圖書館的燈油只剩一滴。','朝湖邊走','有一行小小的光點貼著湖面。','鑽進樹洞','木梯往地下延伸，深處透出綠光。'],
    ['月鏡湖','湖心浮著一朵會跟月亮一起開合的花。','用葉子接露水','露水把月亮收進葉脈。','畫下花瓣','月光停在紙上的每一道線裡。'],
    ['根下長廊','苔蘚把一段段樹根照得像鐵道。','順著鐵道走','抵達一座小小的螢火車站。','輕敲樹根','成串的孢子飄向地面。'],
    ['裝幀室','館員正在做一本夜裡能讀的書，封面缺了最後一筆。','畫一扇窗','打開書，便能看見窗外的星星。','畫一扇門','書頁間亮起一條回家的路。'],
    ['林間書屋','第一位小讀者翻到末頁，問光會留多久。','留在館藏','書脊亮了起來，整排書架都有了微光。','借給下一位','每次翻頁，島上便多一盞閱讀燈。']
  ]},
  lights:{name:'渡星燈會',en:'LANTERN FAIR',line:'三個世界的夜行列車',stops:[
    ['邀請函','海螺、銅鈴與發光的葉子一起響了。這是燈會的入場暗號。','登上彩車','彩車駛向集市的工坊。','加入遊行','手鼓聲一路引到水邊。'],
    ['燈籠攤','攤主送你們一盞空白紙燈，請畫上遠方的風景。','畫潮水','紙面浮起會呼吸的波紋。','畫雲朵','燈穗緩緩向天上飄。'],
    ['河岸舞臺','樂隊還少一段前奏。指揮把鼓棒遞了過來。','敲兩下','河面亮起一排一排的光。','輕刷鼓面','岸邊的燈花跟著搖曳。'],
    ['星光展廊','三個世界的旅行者把各自的紀念品擺在同一張桌上。','交換一枚貝殼','帶回了一片會唱歌的葉子。','交換一枚書籤','帶回了一枚永遠指向海的指針。'],
    ['末班月臺','今晚最後的列車開向新的清晨。','送一盞燈回家','燈影落在小屋的窗框上。','讓燈留在車上','下一位旅人上車時，有光替他照路。']
  ]}
};
export const cities={center:'霓虹中心區',alley:'舊巷市集',academy:'學院區',harbor:'星港娛樂區',green:'綠帶住宅區',seawall:'海堤外區'};
export const rooms={ocean:'深海夢遊',vapor:'蒸汽夢境',christmas:'聖誕雪屋',valentine:'巧克力信屋',gothic:'薔薇夜宴'};
export const goods={
  desk:'長桌',stool:'圓凳',shelf:'書櫃',pot:'茶几',mat:'織毯',lamp:'立燈',basket:'小眠窩',plant:'星芽盆栽',
  buoy:'燈塔',chime:'風鈴架',fiddle:'月鏡花',mobile:'燈會紙燈',tower:'新霓塔',gem:'夢境水晶'
};
export const skies={auto:'跟著時間',clear:'晴空',sunset:'黃昏',rain:'雨天',night:'夜晚',snow:'雪景'};
export const pets={cat:'小貓',fox:'小狐狸',none:'不顯示'};
export const date=ms=>new Date(ms).toLocaleDateString(lang(),{year:'numeric',month:'short',day:'numeric'});
export const land=k=>t(k==='city'?'新霓市':k==='room'?'3D 房間':places[k].name);
export function entry(code){
  const [k,id]=code.split('-');
  if(id){
    const town=k==='city';
    return {k,area:land(k),name:t((town?cities:rooms)[id]),action:t('旅行留念'),
      result:t(town?'從像素城市帶回一枚行政區章。':'從立體房間帶回一枚主題章。')};
  }
  const path=k.slice(0,-2),i=Number(k.at(-2)),j=Number(k.at(-1)),r=places[path].stops[i];
  return {k:path,area:land(path),name:t(r[0]),action:t(r[2+j*2]),result:t(r[3+j*2])};
}
export function caption(card){
  const a=entry(card.code);
  return [a.area+' · '+a.name,a.action+' — '+a.result,card.note].filter(Boolean).join('\n');
}
export function journalFile(card,id){
  const a=entry(card.code);
  return {op:'create',id,kind:'text',title:[a.area,a.name,date(card.at),id.slice(0,6)].join(' · '),text:caption(card)};
}
