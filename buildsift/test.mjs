import {test} from 'node:test';
import assert from 'node:assert/strict';
import {fileURLToPath} from 'node:url';
import {spawnSync} from 'node:child_process';
import {refresh,discover,inspect,skill,choose,day} from './core.mjs';

const sha='1'.repeat(40);
const sample={name:'test/caption',desc:'offline editor',stars:41,gain:4};
test('refresh preserves prior observations across failures and retries only stale feeds',async()=>{
  const first=await refresh({items:[],feeds:{}},async()=>({items:[sample]}),day*2);
  const second=await refresh(first,()=>assert.fail(),day*2+1);
  assert.deepEqual(first,second);
  const partial=await refresh(first,async u=>{
    if(u.endsWith('daily')) throw Error('unavailable');
    return {items:[{...sample,name:'test/new'}]};
  },day*3);
  assert.equal(partial.items.length,2);
  assert.equal(partial.feeds.daily,day*2);
  assert.equal(partial.errors.length,1);
});
test('offline discovery ranks capability coverage before stars',async()=>{
  const data={items:[sample,{name:'test/star',desc:'editor',stars:99999}]};
  const found=await discover('offline editor',data,async()=>{throw Error('offline');});
  assert.equal(found.candidates[0].name,sample.name);
  assert.equal(found.searchError,'offline');
});
test('inspection and skills use immutable revisions',async()=>{
  const get=async u=>{
    if(u.includes('/commits/')) return {sha,commit:{tree:{sha}}};
    if(u.includes('/git/trees/')) return {tree:[{type:'blob',path:'a/SKILL.md'}]};
    if(u.includes('/readme?') || u.includes('/contents/')){
      assert.ok(u.endsWith(sha));return {type:'file',size:5,encoding:'base64',content:'aGVsbG8='};
    }
    return {full_name:sample.name,default_branch:'main'};
  };
  const card=await inspect(sample.name,get);
  assert.deepEqual(card.skills,['a/SKILL.md']);
  assert.equal((await skill(card.name,card.sha,card.skills[0],get)).text,'hello');
  await assert.rejects(skill(card.name,sha,'../SKILL.md',get));
});
const trial=(name,pass,priorityScore=1)=>({name,sha,cost:10,priorityScore,results:[{check:'export',pass,evidence:'fixture A export log'}]});
test('rejects missing, conflicting and failed checks, ranks measured priority',()=>{
  const bad=trial('a/fail',false,1000), good=trial('a/pass',true), best=trial('a/best',true,2);
  assert.equal(choose(['export'],[bad,good,best]).winner.name,best.name);
  assert.equal(choose(['offline','export'],[good]).winner,null);
  good.results.push(bad.results[0]);
  assert.equal(choose(['export'],[good]).winner,null);
});
test('real stdio process initializes, lists tools and returns trial winner',()=>{
  const messages=[{method:'initialize'},{method:'tools/list'},{method:'tools/call',params:{name:'select',arguments:{checks:['export'],trials:[trial('a/pass',true)]}}}];
  const proc=spawnSync(process.execPath,[fileURLToPath(new URL('./server.mjs',import.meta.url))],{
    input:messages.map((m,i)=>JSON.stringify({jsonrpc:'2.0',id:i,...m})).join('\n')+'\n',encoding:'utf8'});
  assert.equal(proc.status,0,proc.stderr);
  const rows=proc.stdout.trim().split('\n').map(JSON.parse);
  assert.equal(rows[0].result.serverInfo.name,'BuildSift');
  assert.equal(rows[1].result.tools.length,4);
  assert.equal(JSON.parse(rows[2].result.content[0].text).winner.name,'a/pass');
});

test('scheduled star counts use consecutive UTC dates and ignore same-day retries',async()=>{
  const {updateStars}=await import('./stars.mjs');
  const data={items:[{name:'test/caption'}]};
  let stars=12;
  const get=async()=>({ok:true,json:async()=>({data:{r0:{nameWithOwner:'test/caption',stargazerCount:stars,isArchived:false}}})});
  await updateStars(data,'fixture',day*2,get);
  assert.equal(data.items[0].dailyStarChange,null);
  stars=10;
  await updateStars(data,'fixture',day*3,get);
  await updateStars(data,'fixture',day*3+1,get);
  assert.equal(data.items[0].dailyStarChange,-2);
  assert.equal(data.items[0].starHistory.length,2);
});
