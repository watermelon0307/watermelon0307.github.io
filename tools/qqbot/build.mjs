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
const escape=s=>String(s).replaceAll('&','&amp;').replaceAll('<','&lt;').replaceAll('>','&gt;').replaceAll('"','&quot;');
const opts=lib.roles.map(r=>'<option value="'+escape(r.id)+'">'+escape(r.name)+' · '+escape(r.title)+'</option>').join('');
export const html=read('tools/qqbot/admin.html').replace('<!-- ROLE_OPTIONS -->',()=>opts);
if(process.argv[1]?.endsWith('/build.mjs')&&process.argv[2]){
  const files=['qqbot/commands','qqbot/library','qqbot/games','qqbot/world','tools/qqbot/groups','tools/qqbot/chat','tools/qqbot/gateway','tools/qqbot/transport','tools/qqbot/foreground','tools/qqbot/background','tools/qqbot/bot'];
  const src=files.map(f=>read(f+'.mjs').replace(/^import .*?;\n/gm,'').replace(/^export /gm,'')).join('\n');
  writeFileSync(process.argv[2],src+'\nexport default start('+[html,lib,{supabaseUrl,supabasePublishableKey}].map(v=>JSON.stringify(v)).join(',')+');\n');
  console.log('角色',lib.roles.length,'題目',Object.values(lib.banks).flat().length);
}
