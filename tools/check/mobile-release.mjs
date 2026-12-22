// One command for the website or the installed Capacitor resources. This
// starts local test servers only. It does not sign, upload or use live accounts.
import {spawnSync} from 'node:child_process';
import {fileURLToPath} from 'node:url';

const args=process.argv.slice(2);
if(args.some(s=>!['--ios','--webkit'].includes(s))){
  console.error('node tools/check/mobile-release.mjs [--ios] [--webkit]');
  process.exit(2);
}
const ios=args.includes('--ios'), wk=args.includes('--webkit');
const cwd=fileURLToPath(new URL('../../',import.meta.url));
const env={...process.env,CHECK_PACKAGED_IOS:ios?'1':'0',CHECK_WEBKIT:wk?'1':'0'};
const run=(command,argv)=>{
  const result=spawnSync(command,argv,{cwd,env,stdio:'inherit'});
  if(result.error) throw result.error;
  if(result.status!==0) process.exit(result.status??1);
};
console.log(ios?'iOS 商店版網頁資源':'網站原始檔',wk?'WebKit':'Chromium');
if(ios) run('python3',['native/scripts/testflight_check.py']);
const tests=[
  'check/mobile-rotation','check/mobile-auth','check/guest-forum',
  'cloud-save-test/account-transfer',
  'mcp-bridge/phone-summary','tycoon-test/mobile','check/card-selection',
  'check/deduction-games','drawparty-test/mobile','hop-test/mobile',
  'check/store-build'
];
// The browser-only case expects a working web purchase form.
if(!ios) tests.push('check/games-forum-store');
for(const [i,test] of tests.entries()){
  const file='tools/'+test+'.e2e.mjs';
  console.log('['+(i+1)+'/'+tests.length+'] '+file);
  run(process.execPath,[file]);
}
console.log('✓ '+tests.length+' 組手機操作驗收完成');
