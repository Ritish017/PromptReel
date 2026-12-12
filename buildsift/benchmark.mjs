// Run explicitly reviewed local adapters from the CLI. The MCP server never
// accepts commands. Both the candidate and the verifier get input/output paths.
import {spawnSync} from 'node:child_process';
import {createHash} from 'node:crypto';
import {readFile,mkdtemp,copyFile,stat} from 'node:fs/promises';
import {resolve,join,basename} from 'node:path';
import {choose,save,repoName} from './core.mjs';

function run(command,input,output) {
  if(!Array.isArray(command) || !command.length || !command.every(s=>typeof s==='string'))
    throw Error('Provide an executable and arguments as an array');
  const [program,...args]=command;
  const result=spawnSync(program,[...args,input,output],{
    encoding:'utf8',timeout:120000,windowsHide:true,maxBuffer:1024*1024
  });
  if(result.error || result.status!==0)
    throw Error(result.error?.message || result.stderr.slice(-500) || 'Process failed');
  return result.stdout;
}
async function hash(file) {
  const digest=createHash('sha256');
  const {createReadStream}=await import('node:fs');
  for await(const chunk of createReadStream(file)) digest.update(chunk);
  return digest.digest('hex');
}
const spec=JSON.parse(await readFile(process.argv[2],'utf8'));
if(!/^[a-z0-9]{1,12}$/i.test(spec.extension)) throw Error('Invalid output extension');
const source=resolve(spec.input);
const fixture=await hash(source);
const directory=await mkdtemp(resolve('buildsift-run-'));
const trials=[];
for(const [index,candidate] of spec.candidates.entries()) {
  const {name,sha,cost,command}=candidate;
  repoName(name);
  const input=join(directory,index+'-input-'+basename(source));
  const output=join(directory,index+'-output.'+spec.extension);
  await copyFile(source,input);
  const trial={name,sha,cost,fixture,priorityScore:0,results:[]};
  try {
    if(await hash(input)!==fixture) throw Error('Source changed between trials');
    const start=performance.now();
    run(command,input,output);
    trial.elapsedMs=performance.now()-start;
    if(!(await stat(output)).size) throw Error('Empty output');
    const digest=await hash(output);
    const report=JSON.parse(run(spec.verify,input,output));
    if(await hash(input)!==fixture || await hash(output)!==digest) throw Error('Fixture or artifact changed');
    if(!Array.isArray(report.results)) throw Error('Verifier must return results');
    trial.artifact={path:output,sha256:digest};
    trial.results=report.results;
    trial.priorityScore=spec.priority==='speed' ? -trial.elapsedMs : report.priorityScore ?? 0;
  } catch(error) { trial.error=error.message; }
  trials.push(trial);
}
const decision=choose(spec.checks,trials);
const lock=join(directory,'buildsift.lock.json');
await save(lock,{fixture,checks:spec.checks,trials,decision});
console.log(JSON.stringify({lock,winner:decision.winner?.name??null,artifact:decision.winner?.artifact}));
if(!decision.winner) process.exitCode=1;
