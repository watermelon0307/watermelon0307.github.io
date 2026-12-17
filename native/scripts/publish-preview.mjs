// main only. GitHub can persist a draft and then return 500 to the creator.
// Reconcile each write by ID and digest. Never replace files or issue a
// second write on an ambiguous result. A workflow rerun can finish a draft.
import {createHash} from 'node:crypto';
import {createReadStream} from 'node:fs';
import {lstat} from 'node:fs/promises';
import {basename, resolve} from 'node:path';
import {fileURLToPath} from 'node:url';
import {setTimeout as delay} from 'node:timers/promises';

const platforms = {
  android: {file:'warmth-android.apk', title:'Android'},
  ios: {file:'warmth-ios-unsigned.ipa', title:'iPhone'}
};
function requireState(ok, reason) {
  if (!ok) throw Error(reason);
}
const transient = status => [0,408,425,500,502,503,504].includes(status);

export async function publishPreview({repo, ref, sha, run, platform, path, notes, token},
                                     {request=fetch, wait=delay}={}) {
  const spec = Object.hasOwn(platforms,platform) && platforms[platform];
  requireState(spec && typeof path==='string' && basename(path) === spec.file,'封裝檔與平台不符');
  requireState(ref === 'refs/heads/main' && /^[a-f0-9]{40}$/.test(sha) &&
    /^[1-9]\d*$/.test(run) && /^[\w-]+\/[\w-][\w.-]*$/.test(repo) &&
    typeof token==='string' && token.trim() && typeof notes==='string' && notes.trim(),'缺少正確的 main 發布資料');
  const tag = `${platform}-b${run}`, title = `餘溫 ${spec.title}（第 ${run} 版）`;
  const file = await lstat(path);
  requireState(file.isFile() && file.size > 0 && file.size < 2**31,'封裝檔不完整或過大');
  const hash = createHash('sha256');
  for await (const chunk of createReadStream(path)) hash.update(chunk);
  const digest = 'sha256:'+hash.digest('hex');

  // Never forward credentials to a redirect or a server-provided upload URL.
  async function api(method, suffix, payload, upload=false) {
    const host = upload ? 'uploads.github.com' : 'api.github.com';
    const headers = {'Accept':'application/vnd.github+json','User-Agent':'warmth-release',
      'Authorization':'Bearer '+token,'X-GitHub-Api-Version':'2022-11-28'};
    const init = {method, headers, redirect:'error', signal:AbortSignal.timeout(upload ? 360000 : 20000)};
    if (upload) {
      headers['Content-Type']='application/octet-stream';
      headers['Content-Length']=String(file.size);
      init.body=createReadStream(path);
      init.duplex='half';
    } else if (payload) {
      headers['Content-Type']='application/json';
      init.body=JSON.stringify(payload);
    }
    try {
      const r = await request(`https://${host}/repos/${repo}${suffix}`,init);
      if (!r.ok) {
        // An upload error may include a large HTML response. Discard it
        // without echoing request data or treating a 403 as a lost response.
        try { await r.body?.cancel(); } catch {}
        return {status:r.status};
      }
      return {status:r.status, value:await r.json()};
    } catch {
      return {status:0};
    } finally {
      if (upload) init.body.destroy();
    }
  }
  async function read(suffix, allowMissing=false) {
    for (let attempt=0; ; attempt++) {
      const r=await api('GET',suffix);
      if (allowMissing && r.status===404) return null;
      if (r.status===200 && r.value) return r.value;
      if (attempt>=2 || !transient(r.status)) throw Error('讀取 GitHub 發行資料失敗，HTTP '+r.status);
      await wait(1000*2**attempt);
    }
  }
  async function checkTag() {
    const ref=await read('/git/ref/tags/'+tag,true);
    if (ref) requireState(ref.object?.type==='commit' && ref.object.sha===sha,'同名標籤指向不同提交');
    return ref;
  }
  function validate(r) {
    requireState(r && Number.isSafeInteger(r.id) && r.id>0 && r.tag_name===tag &&
      r.target_commitish===sha && r.prerelease===true && typeof r.draft==='boolean' &&
      r.author?.login==='github-actions[bot]' && r.name===title && r.body===notes &&
      Array.isArray(r.assets),'發行資料不符，保留原版並停止');
    requireState(r.assets.length<=1 && r.assets.every(a=>a.name===spec.file),'有其他附件，停止發布');
    const asset=r.assets[0];
    if (asset?.state==='uploaded') {
      requireState(asset.size===file.size && (asset.digest==null || asset.digest===digest),'既有附件大小或 SHA-256 不符');
    }
    return r;
  }
  async function find() {
    // Drafts are absent from the tag lookup endpoint. Use the repository
    // list with the workflow's existing contents:write permission.
    const matches=[];
    for (let page=1;;page++) {
      const releases=await read('/releases?per_page=100&page='+page);
      requireState(Array.isArray(releases),'無法確認草稿清單');
      matches.push(...releases.filter(r=>r.tag_name===tag));
      if (releases.length<100) break;
      requireState(page<20,'尚未讀完發行清單，停止建立草稿');
    }
    requireState(matches.length<=1,'同名草稿超過一份');
    return matches.length ? validate(matches[0]) : null;
  }
  const complete = r => r?.assets[0]?.state==='uploaded' && r.assets[0].digest===digest;
  async function reconcile(result, lookup, done, step) {
    const accepted=result.status>=200 && result.status<300;
    if (!accepted && !transient(result.status) && result.status!==422) {
      throw Error(step+'失敗，HTTP '+result.status);
    }
    for (const ms of [0,1000,2000,4000]) {
      if (ms) await wait(ms);
      const state=await lookup();
      if (done(state)) return state;
    }
    throw Error(step+'後未確認成功，HTTP '+result.status+'。保留現況，不重複寫入');
  }

  await checkTag();
  let release=await find();
  if (!release) {
    const created=await api('POST','/releases',{
      tag_name:tag, target_commitish:sha, prerelease:true, draft:true, name:title, body:notes
    });
    release=await reconcile(created,find,Boolean,'建立草稿');
  }
  const id=release.id, route='/releases/'+id;
  async function refresh() {
    const r=validate(await read(route));
    requireState(r.id===id,'草稿識別碼已變更');
    return r;
  }
  if (release.draft && !release.assets.length) {
    const sent=await api('POST',route+'/assets?name='+encodeURIComponent(spec.file),null,true);
    release=await reconcile(sent,refresh,complete,'上傳封裝檔');
  }
  requireState(complete(release),'附件尚未上傳完成或缺少 SHA-256，保留原檔並停止');
  if (release.draft) {
    await checkTag();
    release=await refresh();
    requireState(complete(release),'發布前附件有變動，停止發布');
    if (release.draft) {
      const published=await api('PATCH',route,{draft:false, prerelease:true, make_latest:'false'});
      release=await reconcile(published,refresh,r=>!r.draft && complete(r),'發布預先發行版');
    }
  }
  requireState(!release.draft && complete(release),'未確認公開附件');
  await reconcile({status:200},checkTag,Boolean,'確認已發布標籤');
  return {tag, id, bytes:file.size, digest};
}

if (process.argv[1] && resolve(process.argv[1])===fileURLToPath(import.meta.url)) {
  const [platform,path,notes]=process.argv.slice(2);
  const {GH_REPO:repo,GITHUB_REF:ref,GITHUB_SHA:sha,GITHUB_RUN_NUMBER:run,GH_TOKEN:token}=process.env;
  try {
    console.log('已確認預先發行版',await publishPreview({repo,ref,sha,run,platform,path,notes,token}));
  } catch (error) {
    console.error(error.message);
    process.exitCode=1;
  }
}
