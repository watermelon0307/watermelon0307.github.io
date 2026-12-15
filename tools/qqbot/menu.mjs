import {norm} from '../../qqbot/commands.mjs';

// Buttons are QQ type 2 commands. All actions return through normal routing.
const pages=[
  ['今日精選','簽到','今日運勢','角色資料','角色列表','遊戲大廳','學習'],
  ['角色時光','角色心情','角色日記','角色世界書','今日人設','今日身份','趣味稱號'],
  ['遊戲與學習','猜動漫','猜角色','排行榜','錯題本','學習報告','今日運勢'],
  ['我的餘溫','我的','背包','成就','設定','狀態','幫助']
];
export function menuIntent(input,previous){
  const q=norm(input).replace(/^[\/]/,'').replace(/\s+/g,'').replace(/[?!。]+$/,'').replaceAll('页','頁');
  if(/^(?:下[一]?頁|翻頁|上[一]?頁|返回首頁)$/.test(q)&&previous){
    return '/菜單 '+(q==='返回首頁'?1:1+(previous-1+(q.startsWith('上')?-1:1)+pages.length)%pages.length);
  }
  if(/^(?:返回首頁|主選單|主菜單|功能大全|有什麼好玩的|能做什麼|有哪些功能|打開菜單|看看菜單)$/.test(q))return '/菜單 1';
  const match=q.match(/^(?:菜單|選單|menu|功能選單)(?:第?([1-4])頁?)?$/);
  return match?'/菜單 '+(match[1]||1):input;
}

export function rolePanel(role,page=1,welcome=false){
  const [title,...items]=pages[page-1];
  const speaker=role?.name||'餘溫';
  const heading=welcome?'大家好，我是'+speaker+'！':speaker+'  ·  '+title+'   '+page+'/'+pages.length;
  const intro=welcome?'很高興加入這裡！想聊天就 @ 我，傳「菜單」看看能玩什麼。':'';
  const buttons=welcome?['菜單']:items;
  const lines=welcome?[intro,'/菜單']:Array.from({length:3},(_,i)=>buttons.slice(2*i,2*i+2).map(x=>'/'+x).join('　 ·　 '));
  if(!welcome)lines.push('翻頁請傳 /菜單 '+(page%pages.length+1)+'　·　/幫助');
  const button=(label,command=label)=>({
    id:'w'+page+'-'+(buttons.includes(command)?buttons.indexOf(command):'p'+command.slice(-1)),render_data:{label,visited_label:label,style:1},
    action:{type:2,permission:{type:2},data:'/'+command,enter:true,unsupport_tips:'請傳送 /'+command}
  });
  const rows=[];
  for(let i=0;i<buttons.length;i+=2)rows.push({buttons:buttons.slice(i,i+2).map(x=>button(x))});
  if(!welcome)rows.push({buttons:[button('上一頁','菜單 '+(page===1?pages.length:page-1)),button('下一頁','菜單 '+(page%pages.length+1))]});
  const portrait=/^\/avatars\/[a-zA-Z0-9_-]+\.(?:png|webp|jpe?g)$/.test(role?.avatar)?'![#144px #144px](https://watermelon0307.github.io'+role.avatar+')':'';
  return {text:[heading,...lines].join('\n'),keyboard:{content:{rows}},
    markdown:['# '+heading,portrait,...lines].filter(Boolean).join('\r')};
}
