import {readFile, writeFile, mkdir, rename, rm} from 'node:fs/promises';
import {dirname} from 'node:path';
import {randomUUID} from 'node:crypto';

export const day = 86400000;
const repoPattern = /^[A-Za-z0-9_-][A-Za-z0-9_.-]*\/[A-Za-z0-9_-][A-Za-z0-9_.-]*$/;
export function repoName(value) {
  if (typeof value !== 'string' || !repoPattern.test(value)) throw Error('Expected owner/repository');
  return value;
}
export async function json(url) {
  const headers = {'User-Agent':'BuildSift', Accept:'application/json'};
  if (new URL(url).hostname === 'api.github.com' && process.env.GITHUB_TOKEN)
    headers.Authorization = 'Bearer ' + process.env.GITHUB_TOKEN;
  if (process.env.BUILDSIFT_OFFLINE === '1') throw Error('Offline mode');
  const res = await fetch(url, {headers, signal:AbortSignal.timeout(8000), redirect:'error'});
  if (!res.ok) throw Error(new URL(url).hostname + ' returned HTTP ' + res.status);
  return res.json();
}
export async function readCatalog(path) {
  try { return JSON.parse(await readFile(path, 'utf8')); }
  catch (e) { if(e.code === 'ENOENT') return {items:[], feeds:{}}; throw e; }
}
export async function save(path, data) {
  await mkdir(dirname(path), {recursive:true});
  const temp = path + '.' + randomUUID();
  try { await writeFile(temp, JSON.stringify(data,null,2) + '\n'); await rename(temp,path); }
  finally { await rm(temp,{force:true}); }
}
export async function refresh(previous, get=json, now=Date.now()) {
  const items = new Map(previous.items.map(r=>[r.name.toLowerCase(),r]));
  const feeds = {...previous.feeds}, errors = [];
  for (const view of ['rising','daily']) {
    if (now - (feeds[view] ?? 0) < day) continue;
    try {
      const page = await get('https://promptreels.vercel.app/api/repos?view='+view);
      const rows = page.items?.filter(r=>repoPattern.test(r.name) && Number.isFinite(r.stars));
      if (!rows?.length) throw Error('empty or invalid response');
      for (const row of rows) {
        const key=row.name.toLowerCase(), old=items.get(key) ?? {};
        items.set(key,{...old,...row, observedAt:now,
          trendingGain:view==='daily' ? row.gain : old.trendingGain,
          trendingAt:view==='daily' ? now : old.trendingAt});
      }
      feeds[view]=now;
    } catch(e) { errors.push(view+' — '+e.message); }
  }
  return {items:[...items.values()],feeds,errors};
}
const synonyms = new Map([
  ['captions','subtitles'],['caption','subtitles'],['subtitle','subtitles'],
  ['transcribe','transcription'],['transcribing','transcription'],['asr','transcription'],
  ['videos','video'],['reels','video'],['reel','video'],['editor','editing'],
  ['render','rendering'],['exporting','export'],['tests','testing'],['test','testing']
]);
const words = s => [...new Set((s.toLowerCase().match(/[\p{L}\p{M}\p{N}+#]+/gu) ?? [])
  .map(token=>synonyms.get(token) ?? token))];
export async function discover(query,catalog,get=json) {
  if(typeof query!=='string' || !query.trim() || query.length>200) throw Error('Supply a short capability query');
  const candidates=new Map(catalog.items.filter(r=>!r.inactive).map(r=>[r.name.toLowerCase(),r]));
  let searchError;
  try {
    const page=await get('https://api.github.com/search/repositories?per_page=20&q='+encodeURIComponent(query+' archived:false fork:false'));
    for(const r of page.items) {
      const key=r.full_name.toLowerCase();
      candidates.set(key,{...candidates.get(key),name:r.full_name,desc:r.description,lang:r.language,
        topics:r.topics,stars:r.stargazers_count,license:r.license?.spdx_id,observedAt:Date.now(),liveMatch:true});
    }
  } catch(e) { searchError=e.message; }
  const terms=words(query);
  const hits=[...candidates.values()].map(r=>{
    const tokens=new Set(words([r.name,r.desc,r.lang,...(r.topics??[])].join(' ')));
    return {...r,matched:terms.filter(t=>tokens.has(t)),unconfirmed:terms.filter(t=>!tokens.has(t))};
  }).filter(r=>r.liveMatch || r.matched.length)
    .sort((a,b)=>b.matched.length-a.matched.length || Number(!!b.liveMatch)-Number(!!a.liveMatch) ||
      (b.stars??0)-(a.stars??0) || a.name.localeCompare(b.name));
  return {candidates:hits.slice(0,12),searchError,feedErrors:catalog.errors,feedCheckedAt:catalog.feeds};
}
const api='https://api.github.com/repos/';
export async function inspect(name,get=json) {
  const base=api+repoName(name);
  const meta=await get(base);
  const head=await get(base+'/commits/'+encodeURIComponent(meta.default_branch));
  const sha=head.sha, ref='?ref='+sha;
  const [tree,readme]=await Promise.all([get(base+'/git/trees/'+head.commit.tree.sha+'?recursive=1'),
    get(base+'/readme'+ref).catch(()=>null)]);
  const paths=tree.tree.filter(x=>x.type==='blob').map(x=>x.path);
  return {name:meta.full_name,sha,license:meta.license?.spdx_id,archived:meta.archived,
    stars:meta.stargazers_count,checkedAt:new Date().toISOString(),treeTruncated:tree.truncated,
    skills:paths.filter(p=>/(^|\/)SKILL\.md$/i.test(p)).slice(0,250),
    manifests:paths.filter(p=>/(^|\/)(package\.json|pyproject\.toml|Cargo\.toml|requirements\.txt|go\.mod)$/.test(p)).slice(0,40),
    readme:readme?.content ? Buffer.from(readme.content,'base64').toString('utf8').slice(0,14000) : null};
}
export async function skill(name,sha,path,get=json) {
  if(typeof sha!=='string' || !/^[a-f0-9]{40}$/.test(sha) || typeof path!=='string' ||
    !path.split('/').every(p=>p && p!=='.' && p!=='..') || !/(^|\/)SKILL\.md$/i.test(path)) throw Error('Expected a pinned SKILL.md path');
  const r=await get(api+repoName(name)+'/contents/'+path.split('/').map(encodeURIComponent).join('/')+'?ref='+sha);
  if(r.type!=='file' || r.encoding!=='base64' || r.size>100000) throw Error('Unsupported skill file');
  return {name,sha,path,text:Buffer.from(r.content,'base64').toString('utf8')};
}
export function choose(checks,trials) {
  if(!Array.isArray(checks)||!checks.length || checks.some(c=>typeof c!=='string'||!c.trim()) || new Set(checks).size!==checks.length)
    throw Error('Provide distinct required checks');
  if(!Array.isArray(trials)||!trials.length) throw Error('Provide candidate trials');
  const eligible=[], excluded=[];
  for(const t of trials) {
    repoName(t.name);
    if(!/^[a-f0-9]{40}$/.test(t.sha) || !Number.isFinite(t.cost) || !Number.isFinite(t.priorityScore) || t.cost<0) throw Error('Expected a revision and nonnegative integration cost');
    const missing=checks.filter(c=>!t.results?.some(r=>r.check===c && r.pass===true && typeof r.evidence==='string' && r.evidence.trim()) ||
      t.results.some(r=>r.check===c && r.pass!==true));
    if(missing.length) excluded.push({name:t.name,missing});
    else eligible.push(t);
  }
  eligible.sort((a,b)=>b.priorityScore-a.priorityScore || a.cost-b.cost || a.name.localeCompare(b.name));
  return {winner:eligible[0]??null,alternatives:eligible.slice(1),excluded,basis:'Caller-supplied trial evidence; all required checks must pass, followed by highest measured priority score and lowest estimated integration cost.'};
}


