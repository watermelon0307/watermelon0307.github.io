// Produce a standalone ES module for the hosted Worker. No secrets at build time.
import {readFileSync,writeFileSync} from 'node:fs';
import {createRequire} from 'node:module';
import {library} from '../../qqbot/library.mjs';
const root=new URL('../../',import.meta.url);
const read=file=>readFileSync(new URL(file,root),'utf8');
const data=file=>JSON.parse(read(file));
const require=createRequire(root.href+'index.js');
global.window={};
require('./os/academy-data.js');
require('./yowen-auth-config.js');
const {supabaseUrl,supabasePublishableKey}=window.YOWEN_AUTH_CONFIG;
export const lib=library(data('roles/catalog.json'),data('roles/worlds.json'),data('os/academy/ja.json'),data('os/academy/ko.json'),window.AcademyData.LANGS);
// The public catalogue has tags, but omits how a character actually speaks.
// Use the same published cards as tools/roles/catalog.mjs. Export only public
// characterization, never unrevealed secrets, raw system prompts or audio keys.
const encoded=read('index.app.js').match(/ZdA\s*=\s*"data:application\/json;base64,([^"]+)/)?.[1];
if(!encoded)throw Error('找不到餘溫角色庫');
const cards=new Map(JSON.parse(Buffer.from(encoded,'base64')).map(row=>[row.id,row]));
const clip=(v,n)=>typeof v==='string'?v.trim().slice(0,n):'';
lib.profiles={};
for(const r of lib.roles){
  if(r.brief)continue;
  const card=cards.get(r.id);
  if(!card?.library||!card.fan||card.name!==r.name)continue;
  const d=card.data||{},show=card.showcase||{};
  lib.profiles[r.id]={
    identity:clip(d.occupation,100),point:clip(d.district,130),
    voice:clip(show.speaking||d.voice?.desc,180),motives:clip(show.portrayal?.basis||d.persona,160),
    limits:clip(show.boundary,200),attitude:clip(d.relation,110),
    circle:(d.circle||[]).slice(0,12).map(v=>[clip(v.name,28),clip(v.role,46),clip(v.personaLine,96)]),
    terms:(show.lexicon||[]).slice(0,12).map(([word,text])=>[clip(word,28),clip(text,84)])
  };
}
const escape=s=>String(s).replaceAll('&','&amp;').replaceAll('<','&lt;').replaceAll('>','&gt;').replaceAll('"','&quot;');
const opts=lib.roles.map(r=>'<option value="'+escape(r.id)+'">'+escape(r.name)+' · '+escape(r.title)+'</option>').join('');
export const html=read('tools/qqbot/admin.html').replace('<!-- ROLE_OPTIONS -->',()=>opts);
if(process.argv[1]?.endsWith('/build.mjs')&&process.argv[2]){
  const files=['qqbot/commands','qqbot/library','qqbot/games','qqbot/world','tools/qqbot/groups','tools/qqbot/chat','tools/qqbot/gateway','tools/qqbot/transport','tools/qqbot/foreground','tools/qqbot/background','tools/qqbot/bot'];
  const src=files.map(f=>read(f+'.mjs').replace(/^import .*?;\n/gm,'').replace(/^export /gm,'')).join('\n');
  writeFileSync(process.argv[2],src+'\nexport default start('+[html,lib,{supabaseUrl,supabasePublishableKey}].map(v=>JSON.stringify(v)).join(',')+');\n');
  console.log('角色',lib.roles.length,'題目',Object.values(lib.banks).flat().length);
}
