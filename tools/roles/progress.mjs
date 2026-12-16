// 以作品 + 姓名核對。角色形態保留獨立需求列，既有卡可使用別名。
import fs from 'node:fs';
import assert from 'node:assert/strict';
import {fileURLToPath} from 'node:url';
process.chdir(fileURLToPath(new URL('../../',import.meta.url)));
const read=p=>fs.readFileSync(p,'utf8');
const series=JSON.parse(read('tools/roles/series.json'));
const db=JSON.parse(Buffer.from(read('index.app.js').match(/ZdA\s*=\s*"data:application\/json;base64,([^"]+)/)[1],'base64'));
const aliases=new Map([
  ['大理寺日誌|邱神紀','official_dali_qiushenji'],
  ['凸變英雄X|洛璃','official_herox_loli'],
  ['凸變英雄X|龍少','official_herox_dragon'],
  ['主播女孩重度依賴|超絕最可愛天使醬','official_kangel']]);
// 尚無可用人物稿的作品也保留原要求與查證結果，避免把近似字當作別名。
const identityChecks = new Map([
  ['黑門', {
    names: ['郭嘉', '童一', '張曉旭'],
    note: '在 [B 站《黑門》配音表](https://api.bilibili.com/pgc/view/web/season?season_id=35215) 和[動畫演員表](https://zh.moegirl.org.cn/黑门)尚未確認這三位的身分。表中的圖毅、張曉全未證實是對應別名，暫不套用。'
  }]
]);
const rows=read('tools/roles/roster.txt').trim().split('\n');
const used=new Set(),titles=new Set(),done=[],review=[],expanded=[];
// 依委託名單各段的起訖作品分區，讓同區新增或刪除作品時不必改行號。
// 跨媒體依指定版本歸類，例如彈丸論破收在遊戲版。
const groups=new Map(['日漫','國漫','歐美動畫','遊戲與虛擬歌手'].map(name=>[name,{rows:[],total:0}]));
const works=rows.map(row=>row.split('|')[0]);
const sections=new Map();
for(const [name,first,last] of [
  ['日漫','咒術迴戰','死亡筆記'],
  ['遊戲與虛擬歌手','彈丸論破系列','彈丸論破系列'],
  ['日漫','約定的夢幻島','Happy Sugar Life'],
  ['國漫','時光代理人','記憶管理局'],
  ['日漫','地縛少年花子君','聲之形'],
  ['遊戲與虛擬歌手','世界計畫 Project SEKAI','東方Project'],
  ['日漫','終結的熾天使','神椿市建設中。'],
  ['歐美動畫','神秘小鎮大冒險 Gravity Falls','Murder Drones']
]){
  const start=works.indexOf(first),end=works.indexOf(last);
  assert(start>=0 && end>=start && groups.has(name),'請核對作品分區 '+first+' 至 '+last);
  for(const work of works.slice(start,end+1)){
    assert(!sections.has(work),'分區重複 '+work);
    sections.set(work,groups.get(name));
  }
}
const waiting=[],unconfirmed=[],gameImages=[],singerImages=[];
let count=0;
for(const [i,row] of rows.entries()){
  const [title,names,extra]=row.split('|');
  assert(title && names && !extra && !titles.has(title),row);
  titles.add(title);
  const list=names.split('、');
  assert(new Set(list).size===list.length && list.every(x=>x && x===x.trim()),title);
  const pack=Object.keys(series).find(key=>series[key].title===title);
  const missing=[],previous=[],added=[],updated=[];
  for(const name of list){
    const alias=aliases.get(title+'|'+name);
    const cards=db.filter(c=>c.source?.work===title && (alias?c.id===alias:c.name===name));
    assert(cards.length<=1,'角色重複 '+title+name);
    count++;
    const card=cards[0];
    const issue=series[pack]?.unresolved?.[name];
    assert(!card || !issue,'已建卡但仍標記未核實 '+name);
    if(!card){missing.push(issue?name+'（'+issue+'）':name);continue;}
    assert(!used.has(card.id),card.id);
    used.add(card.id);
    if(pack && card.id.startsWith('official_'+pack+'_')){
      assert(card.data?.tags?.core?.includes(title) && card.data.background && card.data.opening && card.data.systemExtra);
      if(card.showcase?.pendingAvatar){
        assert(!card.avatar);
        waiting.push('- 《'+title+'》'+name+'　'+card.showcase.pendingAvatar+'。');
      }else assert(card.avatar?.startsWith('/avatars/') && fs.existsSync('.'+card.avatar),name);
      const note=card.showcase?.profile?.find(([key])=>key==='頭像來源')?.[1];
      if(note && note.includes('待核對'))unconfirmed.push('- 《'+title+'》'+name+'　'+note+'。');
      else if (card.source.type==='virtual' && card.avatar)singerImages.push(card.id);
      else if (card.source.type==='game' && card.avatar)gameImages.push(card.id);
      added.push(name===card.name?name:name+'（庫名「'+card.name+'」）');
    }else if(Object.values(series[pack]?.reviewed||{}).some(r=>r.id===card.id)){
      assert(card.showcase?.dialogue?.length===3 && fs.existsSync('.'+card.showcase.still),card.name);
      updated.push(card.name);
    }else previous.push(name===card.name?name:name+'（庫名「'+card.name+'」）');
  }
  if(pack){
    assert(added.length===series[pack].count,title);
    assert(fs.existsSync('docs/characters-'+pack+'.md'));
    done.push('| '+(i+1)+' | ['+title+'](characters-'+pack+'.md) | '+added.length+' | '+added.join('、')+' |');
  }
  if(updated.length)expanded.push('| '+(i+1)+' | ['+title+'](characters-'+pack+'.md) | '+updated.length+' | '+updated.join('、')+' |');
  if(previous.length)review.push('| '+(i+1)+' | '+title+' | '+previous.length+' | '+previous.join('、')+' |');
  const check=identityChecks.get(title);
  if(check)assert(check.names.every(name=>missing.includes(name)),title+' 的人物待查說明需更新');
  const group=sections.get(title);
  assert(group,'請為作品指定分區 '+title);
  if(missing.length){
    group.rows.push('| '+(i+1)+' | '+title+' | '+missing.length+' | '+missing.join('、')+(check?'。'+check.note:'')+' |');
    group.total+=missing.length;
  }
}
assert(Object.values(series).every(p=>titles.has(p.title)));
assert([...identityChecks.keys()].every(title=>titles.has(title)));
const written=Object.values(series).reduce((n,p)=>n+p.count,0);
const revised=Object.values(series).reduce((n,p)=>n+Object.keys(p.reviewed||{}).length,0);
const summary=rows.length+' 組作品，共 '+count+' 項。本次新增文字卡 '+written+' 項，其中 '+(written-waiting.length-unconfirmed.length-gameImages.length-singerImages.length)+' 項採動畫劇照或角色圖，'+singerImages.length+' 項採虛擬歌手形象圖，'+gameImages.length+' 項採遊戲角色圖，'+unconfirmed.length+' 項已配角色圖待核對，'+waiting.length+' 項待補圖。原有角色已增補劇照與對話 '+revised+' 項，原有角色待核對 '+(used.size-written-revised)+' 項，待建 '+(count-used.size)+' 項。';
const table=(name,data,prefix='## ')=>[prefix+name,'','| 序號 | 作品 | 項數 | 角色與形態 |','|---:|---|---:|---|',...data,''];
const totals=[...groups.values()].reduce((sum,g)=>sum+g.total,0);
assert.equal(totals,count-used.size);
const game=groups.get('遊戲與虛擬歌手');
const anime=[...groups.values()].reduce((n,g)=>n+g.rows.length,0)-game.rows.length;
const pending=['## 待建清單','',
  '動漫還有 '+anime+' 部作品、'+(totals-game.total)+' 個角色或形態待建。部分完成的作品只列缺少的角色。已有人設的缺圖項目另見上方紀錄。','',
  '| 分區 | 待建作品 | 待建角色與形態 |','|---|---:|---:|',
  ...[...groups].map(([name,g])=>'| '+(g.total?'['+name+'](#'+name+')':name)+' | '+g.rows.length+' | '+g.total+' |'),'',
  ...[...groups].flatMap(([name,g])=>g.total?table(name,g.rows,'### '):[])];
const result=['# 餘溫角色庫進度表','',summary,'',
  '[待建清單](#待建清單) · [公開圖鑑依作品核對年齡](character-ages.md) · [未登入瀏覽角色](https://watermelon0307.github.io/roles/)','',
  '同名角色按作品分開計數。不同時期、化名和形態可共用同一人物的版本。記憶管理局沿用原有 FM 編號，已移除的角色不再列入待建清單。中野、朝日奈兩家依名單補全姓氏。','',
  '「新增」指工作分支已包含角色人設、原作經歷和標籤。正式站上線情況另計。遊戲版以遊戲官網人物圖或畫面為準，動畫版另核對劇照。','',
  ...table('新增設定集',done),...(unconfirmed.length?['## 已配圖，待核對正片','',...unconfirmed,'']:[]),
  ...(waiting.length?['## 待補動畫截圖','',...waiting,'']:[]),...table('原有角色，已增補對話及動畫頭像選項',expanded),...table('已有角色，待逐一核對',review),...pending].join('\n');
const out='docs/character-progress.md';
if(process.argv.includes('--check'))assert(read(out)===result,'角色進度表需更新');
else fs.writeFileSync(out,result);
console.log(summary);
