import assert from 'node:assert/strict';
import { execFileSync, spawnSync } from 'node:child_process';
import test from 'node:test';
import { fileURLToPath } from 'node:url';
import { compareSummary, display } from '../integrations/tokentrial/compare.mjs';

function summary() {
  const arm = (first, second, output) => {
    const solved = first + second;
    const mean = .002 + output / 1e5;
    return { runs:4, solved, solved_by_task:{ 'private-task':first, 'another':second }, solve_rate:solved/4,
      mean_turns:3.25, mean_cost_per_run:mean, cost_per_solved:solved ? mean*4/solved : null,
      mean_background_cost:.001, mean_cost_by_type:{ input:.001, cache_read:.0001, cache_write_5m:.0004,
        cache_write_1h:.0005,output: output/1e5 },
      mean_tokens_by_type:{ input:500,cache_read:500,cache_write_5m:160,cache_write_1h:125,output } };
  };
  return { complete:true,n_records:12,manifest:{ model:'model',arms:['baseline','noop-hook','example'],repeats:2,
    task_ids:['private-task','another'], name:'private experiment' }, arms:{
      baseline:arm(1,1,200),'noop-hook':arm(1,2,200),example:{
        ...arm(2,1,100),matched_control:'noop-hook',vs_matched_control:{point:-.25,ci95:[-.4,.1]}} } };
}

test('compare matched controls, price all failures once and reverse cost intervals into savings', () => {
  const result = compareSummary(JSON.stringify(summary()));
  const [r] = result.comparisons;
  assert.equal(result.records,12);
  assert.equal(r.reference,'noop-hook');
  assert.equal(r.original.solved,3);
  assert.equal(r.original.spend,.016);
  assert.equal(r.original.perSuccess,.016/3);
  assert.equal(r.candidate.tokens,5540);
  assert.equal(r.tasksWithFewerSolves,1);
  assert.equal(r.savings,.25);
  assert.deepEqual(r.interval,[-.1,.4]);
  assert.match(display(result),/25.00%.*-10.00% to 40.00%/);
  assert.doesNotMatch(JSON.stringify(result),/private|another/);
});

test('no passes on either side leave the comparison undefined', () => {
  for (const which of ['example','noop-hook']) {
    const input = summary();
    const arm = input.arms[which];
    arm.solved = arm.solve_rate = 0;
    arm.solved_by_task = {'private-task':0,another:0};
    arm.cost_per_solved = null;
    const [r] = compareSummary(JSON.stringify(input)).comparisons;
    assert.equal(r.savings,null);
    assert.equal(r.interval,null);
    assert.doesNotMatch(display({model:'a',comparisons:[r]}),/Infinity|NaN/);
  }
});

test('reject incomplete, inconsistent, mislabeled and duplicate summaries', () => {
  for (const mutate of [
    s=>s.complete=false, s=>s.manifest.repeats=1, s=>s.n_records=37, s=>s.arms.example.solved++,
    s=>s.arms.example.mean_cost_per_run=0, s=>s.arms.example.cost_per_solved*=1.2,
    s=>s.arms.example.mean_tokens_by_type.cache_read=.03,
    s=>delete s.arms.example.matched_control, s=>s.arms.example.matched_control=null,
    s=>s.arms.example.mean_background_cost=-.001,s=>s.arms.example.mean_background_cost=.004,
    s=>s.arms.example.main_model_cost_per_solved=.004,
    s=>s.arms.example.matched_control='missing',s=>s.arms.example.matched_control='baseline',
    s=>s.arms.example.vs_matched_control.ci95=[1,-1],s=>s.manifest.model='escape\nunsafe',
    s=>s.arms.example.solved_by_task['private-task']=3,s=>s.manifest.task_ids.reverse().fill('another'),
  ]) {
    const data = summary();
    mutate(data);
    assert.throws(()=>compareSummary(JSON.stringify(data)));
  }
  assert.throws(()=>compareSummary('{"complete":false,'+JSON.stringify(summary()).slice(1)));
});

test('check main model spend separately and use baseline only without matched data', () => {
  const data = summary();
  const arm = data.arms.example;
  arm.main_model_cost_per_solved = .002 * 4 / 3;
  delete arm.matched_control;
  delete arm.vs_matched_control;
  arm.vs_baseline = { point:-.5, ci95:[-.7,-.2] };
  const [c] = compareSummary(JSON.stringify(data)).comparisons;
  assert.equal(c.savings, .5);
  assert.equal(c.reference, 'baseline');
  assert.deepEqual(c.interval, [.2,.7]);
  delete arm.mean_background_cost;
  assert.throws(() => compareSummary(JSON.stringify(data)));
});

test('CLI consumes only summary JSON and never prints task text or parse errors', () => {
  const args = [fileURLToPath(new URL('../integrations/tokentrial/compare.mjs',import.meta.url))];
  const data = JSON.stringify(summary());
  const output = execFileSync(process.execPath,args,{ input:data,encoding:'utf8',windowsHide:true });
  assert.equal(output.trimEnd(),display(compareSummary(data)));
  for (const input of ['private-task', Buffer.from([255]), 'a'.repeat(270000)]) {
    const r = spawnSync(process.execPath,args,{ input,encoding:'utf8',windowsHide:true });
    assert.equal(r.status,1);
    assert.equal(r.stdout,'');
    assert.match(r.stderr,/^Unable to compare/);
    assert.doesNotMatch(r.stderr,/private-task/);
  }
});
