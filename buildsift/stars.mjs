import {repoName} from './core.mjs';

// Only the scheduled job scans the complete retained catalog. Interactive searches
// already receive current counts for their live GitHub matches.
export async function updateStars(catalog,token,now=Date.now(),request=fetch) {
  for(let start=0;start<catalog.items.length;start+=50) {
    const batch=catalog.items.slice(start,start+50);
    const fields=batch.map((item,index)=>{
      const [owner,name]=repoName(item.name).split('/').map(JSON.stringify);
      return 'r'+index+':repository(owner:'+owner+',name:'+name+'){nameWithOwner stargazerCount isArchived}';
    });
    const response=await request('https://api.github.com/graphql',{method:'POST',redirect:'error',
      headers:{Authorization:'Bearer '+token,'Content-Type':'application/json','User-Agent':'BuildSift'},
      signal:AbortSignal.timeout(30000),body:JSON.stringify({query:'{'+fields.join(' ')+'}'})});
    if(!response.ok) throw Error('Star refresh returned HTTP '+response.status);
    const body=await response.json();
    if(!body.data || body.errors?.some(e=>e.type!=='NOT_FOUND')) throw Error('Incomplete GitHub star response');
    for(const [i,row] of batch.entries()) {
      const current=body.data['r'+i];
      if(!current || current.isArchived) {row.inactive=true;continue;}
      row.inactive=false;
      row.name=current.nameWithOwner;
      row.stars=current.stargazerCount;
      row.observedAt=now;
      const today=new Date(now).toISOString().slice(0,10);
      const snapshots=(row.starHistory??[]).filter(s=>s.date!==today);
      snapshots.push({date:today,stars:row.stars});
      row.starHistory=snapshots.slice(-8);
      const yesterday=new Date(now-86400000).toISOString().slice(0,10);
      const prior=snapshots.find(s=>s.date===yesterday);
      row.dailyStarChange=prior ? row.stars-prior.stars : null;
    }
  }
  return catalog;
}
