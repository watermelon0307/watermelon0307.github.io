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
const used=new Set(),titles=new Set(),pending=[],done=[],review=[],expanded=[];
const waiting=[],unconfirmed=[],gameImages=[];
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
      else if (card.source.type==='game' && card.avatar)gameImages.push(card.id);
      added.push(name===card.name?name:name+'（庫名「'+card.name+'」）');
    }else if(Object.values(series[pack]?.reviewed||{}).some(r=>r.id===card.id)){
      assert(card.showcase?.chapter?.dialogue?.length===3 && fs.existsSync('.'+card.showcase.still),card.name);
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
  if(missing.length)pending.push('| '+(i+1)+' | '+title+' | '+missing.length+' | '+missing.join('、')+(check?'。'+check.note:'')+' |');
}
assert(Object.values(series).every(p=>titles.has(p.title)));
assert([...identityChecks.keys()].every(title=>titles.has(title)));
const written=Object.values(series).reduce((n,p)=>n+p.count,0);
const revised=Object.values(series).reduce((n,p)=>n+Object.keys(p.reviewed||{}).length,0);
const summary=rows.length+' 組作品，共 '+count+' 項。本次新增文字卡 '+written+' 項，其中 '+(written-waiting.length-unconfirmed.length-gameImages.length)+' 項已配劇照，'+gameImages.length+' 項採遊戲角色圖，'+unconfirmed.length+' 項已配角色圖待核對，'+waiting.length+' 項待補圖。原有角色已增補劇照與故事 '+revised+' 項，原有角色待核對 '+(used.size-written-revised)+' 項，待建 '+(count-used.size)+' 項。';
const table=(name,data)=>['## '+name,'','| 序號 | 作品 | 項數 | 角色與形態 |','|---:|---|---:|---|',...data,''];
const result=['# 餘溫角色庫進度表','',summary,'',
  '[公開圖鑑依作品核對年齡](character-ages.md) · [未登入瀏覽角色](https://watermelon0307.github.io/roles/)','',
  '同名角色按作品分開計數。不同時期、化名和形態可共用同一人物的版本。記憶管理局含 FM-001 至 FM-020 和另列的七項。中野、朝日奈兩家依名單補全姓氏。','',
  '「新增」指工作分支已包含角色人設、故事和標籤。正式站上線情況另計。遊戲版以遊戲官網人物圖或畫面為準，動畫版另核對劇照。','',
  ...table('新增設定集',done),...(unconfirmed.length?['## 已配圖，待核對正片','',...unconfirmed,'']:[]),
  ...(waiting.length?['## 待補動畫截圖','',...waiting,'']:[]),...table('原有角色，已增補故事及動畫頭像選項',expanded),...table('已有角色，待逐一核對',review),...table('待建清單',pending)].join('\n');
const out='docs/character-progress.md';
if(process.argv.includes('--check'))assert(read(out)===result,'角色進度表需更新');
else fs.writeFileSync(out,result);
console.log(summary);
