import {angelPanel,angelBtn,turnKeys,usablePanelButton,occasion,angelDay} from './panels.mjs';
import {norm} from '../../qqbot/commands.mjs';

// QQ interactions and command buttons both return through normal routing.
const pages=[
  ['今日精選','簽到','今日運勢','吃什麼','天氣','歡迎預覽','學習'],
  ['角色時光','角色列表','角色資料','角色世界書','表情','音樂','寵物'],
  ['遊戲與學習','遊戲大廳','排行榜','學習','錯題本','學習報告','認識大家'],
  ['個人中心','我的','每日任務','主題','使用記錄','設定','幫助']
];
export function menuIntent(input,previous){
  const q=norm(input).replace(/^[\/]/,'').replace(/[\s\u200b-\u200f\u2060\ufeff]+/g,'').replace(/[?!。]+$/,'').replaceAll('页','頁');
  if(/^(?:下[一]?頁|翻頁|上[一]?頁|返回首頁)$/.test(q)&&previous){
    return '/菜單 '+(q==='返回首頁'?1:1+(previous-1+(q.startsWith('上')?-1:1)+pages.length)%pages.length);
  }
  if(/^(?:返回首頁|主選單|主菜單|功能大全|有什麼好玩的|能做什麼|有哪些功能|打開菜單|看看菜單)$/.test(q))return '/菜單 1';
  const match=q.match(/^(?:菜單|選單|menu|功能選單)(?:第?([1-4])頁?)?$/);
  return match?'/菜單 '+(match[1]||1):input;
}

const menuLabels={歡迎預覽:'歡迎卡片',我的:'個人檔案',設定:'偏好設定',幫助:'幫助中心',學習:'語言學習',表情:'表情工坊',音樂:'音樂中心',寵物:'寵物中心',主題:'主題工坊',角色列表:'選擇角色',吃什麼:'美食助手',簽到:'每日簽到',天氣:'天氣預報',管理面板:'群管理'};
export function rolePanel(role,page=1,welcome=false,opts={}){
  const {group=false,trusted=false,theme,pol,services={},now=Date.now(),callback=false}=opts;
  const [title,...items]=pages[page-1]||pages[0];
  const speaker=role?.name||'Angel';
  if(welcome)return angelPanel({title:'大家好，我是'+speaker+'！',body:'很高興加入這裡！想聊天就 @ 我，傳「菜單」看看能玩什麼。',kind:'welcome',group:true,callback,theme,buttons:[angelBtn('開啟菜單','菜單',{primary:true})]});
  if(!group&&page===1)items[3]='MCP';
  if(!group&&page===3)items[5]='工作流';
  if(group&&trusted&&page===3)items[5]='管理面板';
  const keys=items.map(k=>angelBtn(menuLabels[k]||k,k,{admin:k==='管理面板'}))
    .filter(b=>usablePanelButton(b,group,trusted,pol,services));
  const greeting=occasion(angelDay(now))||['今天想做點什麼？','挑個角色聊聊，或換一種心情。','挑戰一局，或練習一門語言。','在這裡查看進度，調整你的偏好。'][page-1];
  return angelPanel({title:speaker+'  ·  '+title+'   '+page+'/'+pages.length,
    body:greeting,group,callback,theme,buttons:[...keys,...turnKeys(page,pages.length)]});
}
