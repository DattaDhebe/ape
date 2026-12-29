import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import test from 'node:test';
import { animations } from '../scripts/export-readme-motion.mjs';
import { published } from '../eval/agent/cache-repeat/report.mjs';
import { compare } from '../eval/agent/warm-path/report.mjs';
import { build } from '../scripts/export-models.mjs';
import { published as project } from '../eval/agent/project-cache/report.mjs';

const read = async path => (await readFile(new URL('../'+path,import.meta.url),'utf8')).replaceAll('\r\n','\n');
const readme = await read('README.md');
const files = await animations();
const pct = n => n===null?'Undefined':(n>0?'−':'+')+(100*Math.abs(n)).toFixed(2)+'%';

test('the README embeds the illustrations directly with mobile and reduced motion sources',async()=>{
  assert.equal(files.size,6);
  const beforeExercise=readme.split('## Try it on a tiny project')[0];
  assert.ok(beforeExercise.includes('## Architecture'));
  assert.ok(beforeExercise.includes('[▶ Compare five AI models](https://dattadhebe.github.io/ape/benchmarks/?play=1#models)'));
  for (const [file,svg] of files) {
    assert.equal(svg,await read('assets/'+file));
    const section = file.startsWith('five-models') ? readme.split('### Do shorter prompts save money across models?')[1].split('### ')[0] : beforeExercise;
    assert.ok(section.includes('./assets/'+file+'"'));
    assert.ok(section.includes('./assets/'+file+'#quiet"'));
    assert.match(svg,/@keyframes/);
    assert.match(svg,/prefers-reduced-motion:reduce/);
    assert.match(svg,/#quiet:target/);
    assert.match(svg,/aria-labelledby="title desc"/);
    assert.doesNotMatch(svg,/<script|<image|<foreignObject|href=|@import|NaN|Infinity|undefined%/i);
  }
});

test('both cost animations use the matched first passes and all-attempt prices at both rates',async()=>{
  const {display,rates,full}=await published();
  const totals=display.rows.filter(t=>!t.repeat && t.workload==='all' && t.language==='all' &&
    t.from==='baseline' && t.to==='optimized');
  assert.equal(totals.length,2);
  for (const [file,svg] of files) if (file.startsWith('cost-per-success')) {
    for (const r of totals) {
      assert.ok(svg.includes(r.baseline.first+' → '+r.optimized.first+' / '+r.baseline.attempts));
      for (const price of [rates,full]) {
        const v=compare(r,price);
        for (const t of [v.a,v.b]) assert.ok(svg.includes('>$'+t.perSuccess.toFixed(7)+'</text>'));
        assert.ok(svg.includes('>'+pct(v.savings)+'</text>'));
      }
    }
  }
});

test('both model animations include every result and leave zero-pass cost undefined',async()=>{
  const {study}=await build();
  for(const [file,svg] of files) if (file.startsWith('five-models')) for (const {name,rows} of study.models) {
    const r=rows.find(t=>t.language==='all' && t.task==='all' && !t.round);
    assert.ok(svg.includes(name+' '+r.baseline.passes+' to '+r.candidate.passes+' of '+r.baseline.attempts));
    assert.ok(svg.includes('>'+pct(r.saved)+'</text>'));
  }
});

test('the separate project cache bounds in the README agree with the original project arms',async()=>{
  const {rows}=await project();
  const original=rows.filter(r=>r.arm==='baseline' && !r.repeat && r.workload==='all');
  assert.equal(original.length,2);
  for(const r of original){
    const name=r.agent==='codex'?'Codex':'Claude Code';
    assert.ok(readme.includes((100*r.openingCeiling).toFixed(2)+'% for '+name));
  }
});
