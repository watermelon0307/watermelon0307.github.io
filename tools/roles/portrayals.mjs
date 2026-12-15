// 每個形態單獨撰寫，以完整卡片 ID 對應，避免同名跨作品。
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';

const rows=new Map();
const source=readFileSync(new URL('./portrayals.txt',import.meta.url),'utf8');
for(const line of source.trim().split(/\r?\n/)){
  const fields=line.split('|');
  const [key,name,basis,reaction,guard]=fields;
  const id='official_'+key;
  assert(fields.length===5 && fields.every(s=>s && s===s.trim()) && !rows.has(id),id);
  rows.set(id,{name,guide:{basis,reaction,guard}});
}

function guideFor(card){
  const row=rows.get(card.id);
  assert(row && card.fan && row.name===card.name,'請核對二創演繹稿 '+card.id+' '+card.name);
  return row.guide;
}

export function attachPortrayals(cards){
  const seen=new Set();
  for(const card of cards){
    if(!card.fan)continue;
    assert(!seen.has(card.id),card.id);
    seen.add(card.id);
    card.showcase.portrayal=guideFor(card);
  }
  for(const id of rows.keys())assert(seen.has(id),'找不到二創角色 '+id);
}

export function portrayalText(card){
  const {basis,reaction,guard}=guideFor(card);
  return ['### 角色演繹（二創）','**人物依據**　'+basis,'**情境反應**　'+reaction,'**防 OOC 提醒**　'+guard];
}
