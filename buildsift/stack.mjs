import {choose} from './core.mjs';

// Each state retains the cheapest compatible prefix for a given set of pins
// and output format. Bound the search explicitly rather than dropping options.
export function assemble(stages) {
  if (!Array.isArray(stages) || !stages.length || stages.length > 12)
    throw Error('Expected 1 to 12 ordered stages');
  const names = new Set();
  const diagnostics = [];
  let states = [{steps:[], pins:{}, score:0, minutes:0}];
  for (const stage of stages) {
    if (!stage.name?.trim() || names.has(stage.name)) throw Error('Use unique stage names');
    names.add(stage.name);
    const {winner,alternatives,excluded} = choose(stage.checks,stage.trials);
    const next = new Map();
    const rejected = new Set();
    const candidates = winner ? [winner,...alternatives] : [];
    for (const trial of candidates) {
      if (!trial.input?.trim() || !trial.output?.trim() || !trial.fixture?.trim())
        throw Error('Each trial needs input, output and fixture identifiers');
      if (trial.fixture !== stage.fixture) {
        rejected.add(trial.name+' used a different fixture');
        continue;
      }
      for (const state of states) {
        const prior = state.steps.at(-1);
        if (prior && prior.output !== trial.input) {
          rejected.add(prior.name+' emits '+prior.output+' but '+trial.name+' needs '+trial.input);
          continue;
        }
        const key = trial.name.toLowerCase();
        if (state.pins[key] && state.pins[key] !== trial.sha) {
          rejected.add(trial.name+' requires conflicting revisions');
          continue;
        }
        const pins = {...state.pins,[key]:trial.sha};
        const candidate = {
          steps:[...state.steps,{...trial,stage:stage.name}], pins,
          score:state.score+trial.priorityScore, minutes:state.minutes+trial.cost
        };
        const signature = JSON.stringify([trial.output,Object.entries(pins).sort()]);
        const current = next.get(signature);
        if (!current || compare(candidate,current)<0) next.set(signature,candidate);
        if (next.size>10000) throw Error('Narrow the candidate set before comparing more than 10,000 combinations');
      }
    }
    diagnostics.push({stage:stage.name,excluded,rejected:[...rejected]});
    if (!next.size) return {plan:null,blockedAt:stage.name,diagnostics};
    states = [...next.values()];
  }
  states.sort(compare);
  return {plan:states[0],diagnostics,verification:'Host trial evidence and declared interfaces. Run an end-to-end test before shipping.'};
}

function compare(a,b) {
  return b.score-a.score || a.minutes-b.minutes || Object.keys(a.pins).length-Object.keys(b.pins).length;
}
