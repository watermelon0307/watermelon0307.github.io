// Skills：一份寫給助手看的做事方法（SKILL.md：開頭是 name、description，下面是內容）。
// 平常只讓助手知道名稱和用途，真的要用時才讀全文，不佔對話長度。
// 存成 kind:'skill' 物件：{ title, desc, body, on, from 從哪來, icon, who:null 每位助手都能用｜[助手 id], files:[{ name, text }] 附檔, base? }
// 內建的（skills-builtin.mjs）也能改：改過的欄位另存一筆 base:'<內建 id>' 蓋上去，刪掉那一筆就是還原。
import { nowISO } from '../core/time.mjs';
import { store } from '../core/store.mjs';
import { BUILTIN_SKILLS } from './skills-builtin.mjs';

export function parseSkill(text, name = '') {
  const m = /^\uFEFF?---\s*\r?\n([\s\S]*?)\r?\n---\s*\r?\n?/.exec(text), head = {}; let key = null;
  if (m) for (const line of m[1].split(/\r?\n/)) { const k = /^([A-Za-z_-]+):\s*(.*)$/.exec(line); if (k) { key = k[1].toLowerCase(); head[key] = k[2].replace(/^[>|]-?\s*$/, '').replace(/^(["'])(.*)\1$/, '$2'); } else if (key && /^\s+\S/.test(line)) head[key] = (head[key] + ' ' + line.trim()).trim(); }
  const body = (m ? text.slice(m[0].length) : text).trim(); if (!body) throw new Error('這份檔案沒有內容');
  return { title: (head.name || name || /^#\s+(.+)$/m.exec(body)?.[1] || '未命名的技能').slice(0, 80), desc: (head.description || body.replace(/^#.*$/m, '').trim().split(/\n/)[0] || '').slice(0, 400), body };
}
export const skillToText = (s) => `---\nname: ${s.title}\ndescription: ${(s.desc || '').replace(/\n/g, ' ')}\n---\n\n${s.body}\n`;

// ---------- 讀取 ----------
const FIELDS = ['title', 'desc', 'body', 'on', 'icon', 'who', 'files'];
const overlay = (b, o) => (o ? { ...b, ...Object.fromEntries(FIELDS.filter((k) => o[k] !== undefined && (o[k] !== null || k === 'who')).map((k) => [k, o[k]])), changed: o.id, updatedAt: o.updatedAt } : b);
const overrides = () => new Map(store.all('skill').filter((o) => o.base).map((o) => [o.base, o]));
// 全部技能（連關掉的）：內建在前、自己加的在後
export const allSkills = () => { const over = overrides(); return [...BUILTIN_SKILLS.map((b) => overlay(b, over.get(b.id))), ...store.all('skill', { archived: false }).filter((o) => !o.base)]; };
export const skillList = () => allSkills().filter((s) => s.on !== false);
export const skillOf = (id) => allSkills().find((s) => s.id === id) || null;
export const skillFits = (s, personaId) => !s.who || s.who.includes(personaId);
export const skillsFor = (persona) => skillList().filter((s) => skillFits(s, persona.id) && (!persona.skills?.length || persona.skills.includes(s.id)));
export const findSkill = (name,persona) => { const n = String(name || '').trim().toLowerCase(), list = persona ? skillsFor(persona) : skillList(); return list.find((s) => s.id === name || s.title === name) || list.find((s) => s.title.toLowerCase() === n) || null; };
// 助手讀技能時拿到的內容：全文，再加上附檔清單（附檔用 file 指定才給）
export function readSkill(name, file, persona) {
  const s = findSkill(name,persona); if (!s) throw new Error('沒有這個技能');
  if (file) { const f = (s.files || []).find((x) => x.name === file); if (!f) throw new Error(`「${s.title}」沒有「${file}」這個附檔`); return { skill: s, text: f.text }; }
  return { skill: s, text: s.files?.length ? `${s.body}\n\n附檔（需要時再用 use_skill 的 file 參數讀）：\n${s.files.map((f) => '- ' + f.name).join('\n')}` : s.body };
}

// ---------- 修改 ----------
// 版本只保留文字。還原時保留目前的啟用狀態、助手名單和附件，包括已移除的權限。
const snapshot=s=>({title:s.title,desc:s.desc||'',body:s.body||''});
export function revisions(id){
  const s=skillOf(id);
  return (s?.changed?store.get(s.changed):s)?.texts||[];
}
export function saveSkill(id, patch) {
  const s=skillOf(id);
  if(!s)throw Error('已找不到這個技能。');
  const prev=snapshot(s),next=snapshot({...s,...patch});
  if(JSON.stringify(prev)!==JSON.stringify(next)){
    const texts=[{...prev,at:nowISO()},...revisions(id)].slice(0,10);
    let length=0;
    patch={...patch,texts:texts.filter(r=>(length+=r.body.length+r.title.length+r.desc.length)<=1200000)};
  }
  const b = BUILTIN_SKILLS.find((x) => x.id === id); if (!b) return store.update(id, patch);
  const o = overrides().get(id);
  return o ? store.update(o.id, patch) : store.create('skill', { title: b.title, ...patch, base: id }, { label: `修改技能「${b.title}」` });
}
export function filterSkills(all,query='',topic='',status='all'){
  const words=query.toLocaleLowerCase().trim().split(/\s+/);
  return all.filter(s=>(!topic||topic===groupOf(s))&&(status==='all'||(status==='on')===(s.on!==false))
    &&words.every(w=>!w||[s.title,s.id,s.desc,groupOf(s)].join(' ').toLocaleLowerCase().includes(w)));
}
export const groupOf=s=>s.topic||(s.builtin?'常用技能':'自訂');
export function resetSkill(id) { const s = skillOf(id); if (s?.changed) store.remove(s.changed, { label: `還原技能「${s.title}」` }); }
