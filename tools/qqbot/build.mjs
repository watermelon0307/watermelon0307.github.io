// Produce a standalone ES module for the hosted Worker. No secrets at build time.
import {readFileSync,writeFileSync} from 'node:fs';
import {createHash} from 'node:crypto';
import {angelThemes,artRoot} from './panels.mjs';
import {createRequire} from 'node:module';
import {readProfile} from './profiles.mjs';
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
// Bundle the same profiles used online so chat still works during catalogue updates.
const books=new Map();
lib.profiles={};
for(const r of lib.roles){
  if(!books.has(r.book))books.set(r.book,read('docs/characters-'+r.book+'.md'));
  const profile=readProfile(r,books.get(r.book));
  if(!profile)throw Error('無法讀取公開角色卡 '+r.id);
  lib.profiles[r.id]=profile;
}
const escape=s=>String(s).replaceAll('&','&amp;').replaceAll('<','&lt;').replaceAll('>','&gt;').replaceAll('"','&quot;');
const opts=lib.roles.map(r=>'<option value="'+escape(r.id)+'">'+escape(r.name)+' · '+escape(r.title)+'</option>').join('');
export const html=read('tools/qqbot/admin.html').replace('<!-- ROLE_OPTIONS -->',()=>opts);
if(process.argv[1]?.endsWith('/build.mjs')&&process.argv[2]){
  const posters={};
  for(const [theme] of angelThemes)for(const kind of ['welcome','hub']){
    const name=theme+'-'+kind+'.png';
    const bytes=readFileSync(new URL('qqbot/angel/'+name,root));
    const digest=alg=>createHash(alg).update(bytes).digest('hex');
    posters[artRoot+name]={md5:digest('md5'),sha1:digest('sha1'),sha256:digest('sha256'),size:bytes.length};
  }
  const files=['qqbot/commands','qqbot/library','qqbot/games','qqbot/world','tools/qqbot/profiles','tools/qqbot/panels','tools/qqbot/concierge','tools/qqbot/studio','tools/qqbot/arrival','tools/qqbot/menu','tools/qqbot/groups','tools/qqbot/chat','tools/qqbot/gateway','tools/qqbot/material','tools/qqbot/transport','tools/qqbot/foreground','tools/qqbot/background','tools/qqbot/bot'];
  const src=files.map(f=>read(f+'.mjs').replace(/^import .*?;\n/gm,'').replace(/^export /gm,'')).join('\n');
  const welcome=readFileSync(new URL('qqbot/angel/angel-welcome.png',root)).toString('base64');
  writeFileSync(process.argv[2],src.replace('/*PUBLIC_QQ_ART*/{}',JSON.stringify(posters)).replace("/*PINNED_WELCOME*/''",JSON.stringify(welcome))+'\nexport default start('+[html,{...lib,liveProfiles:true},{supabaseUrl,supabasePublishableKey}].map(v=>JSON.stringify(v)).join(',')+');\n');
  console.log('角色',lib.roles.length,'題目',Object.values(lib.banks).flat().length);
}
