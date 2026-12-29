// Self-contained README animations. No external fonts, scripts, or remote data.
// The same measurements also power the interactive Pages comparisons.
import { writeFile } from 'node:fs/promises';
import { pathToFileURL } from 'node:url';
import { published } from '../eval/agent/cache-repeat/report.mjs';
import { compare } from '../eval/agent/warm-path/report.mjs';
import { build } from './export-models.mjs';

const escape = text => String(text).replaceAll('&','&amp;').replaceAll('<','&lt;').replaceAll('>','&gt;');
const num = n => Number(n.toFixed(2));
const money = value => '$' + value.toFixed(7);
const change = n => n == null ? 'Undefined' : !n ? 'No change' :
  (n > 0 ? '−' : '+') + (100*Math.abs(n)).toFixed(2)+'%';
const hue = n => !n ? 'muted' : n > 0 ? 'gain' : 'loss';

const theme = `
svg{
  --paper:#f5f8fc;--ink:#122943;--soft:#4d617b;--track:#dee7f1;--rule:#c4d3e3;
  --old:#64799b;--new:#5b47d6;--gain:#00765b;--loss:#b4392c;
  --surface:#ffffff;--edge:#617da1;--side:#c7d5eb;--blue:#2467ba;--blueTint:#dceaff;
  --violetTint:#e8e5ff;--mint:#c2f2e2;--wire:#94a9c3;--dot:#c4d9ec;
}
@media(prefers-color-scheme:dark){
  svg{
    --paper:#0d1c30;--ink:#f0f6ff;--soft:#b7c9e0;--track:#273d56;--rule:#344b64;
    --old:#98b2d3;--new:#ad9dff;--gain:#5de4c0;--loss:#ff9887;
    --surface:#192f49;--edge:#94add2;--side:#2f5073;--blue:#79caff;--blueTint:#193e62;
    --violetTint:#372e69;--mint:#0c524c;--wire:#6487ac;--dot:#335273;
  }
}
text{font-family:Arial,"Liberation Sans",sans-serif;font-variant-numeric:tabular-nums;fill:var(--ink)}
.muted{fill:var(--soft)} .gain{fill:var(--gain)} .loss{fill:var(--loss)} .new{fill:var(--new)} .blue{fill:var(--blue)}
.bold{font-weight:700} .paper{fill:var(--paper)} .rule{fill:var(--rule)}
.old{fill:var(--old)} .track{fill:var(--track)}
@media(prefers-reduced-motion:reduce){*{animation:none!important;transition:none!important}}
`;
function drawing(small,height,title,desc,css) {
  const w = small ? 360 : 900;
  const parts = [`<svg xmlns="http://www.w3.org/2000/svg" role="img" aria-labelledby="title desc" width="${w}" height="${height}" viewBox="0 0 ${w} ${height}">
<title id="title">${escape(title)}</title>
<desc id="desc">${escape(desc)}</desc>
<style>${theme}${css}\n#quiet:target ~ *, #quiet:target ~ * *{animation:none!important}</style>
<g id="quiet"/>
<rect class="paper" width="${w}" height="${height}" rx="18"/>`];
  const add = s => parts.push(s);
  const label = (x,y,s,size=16,cls='',anchor='start') =>
    add(`<text x="${x}" y="${y}" font-size="${size}" class="${cls}" text-anchor="${anchor}">${escape(s)}</text>`);
  const rect = (x,y,width,h,cls,r=0) =>
    add(`<rect x="${x}" y="${y}" width="${num(width)}" height="${h}" rx="${r}" class="${cls}"/>`);
  return {label,add,rect,w,svg:()=>parts.join('\n')+'\n</svg>\n'};
}

function architecture(small) {
  const stages = [
    ['APE setup','Add the coding rule','to project guides.'],
    ['Coding agent','Load project rules','with your request.'],
    ['Edits and tests','Change the files and','check the result.'],
  ];
  const {add,label,svg} = drawing(small,small?381:278,'How APE works in a coding project',
    'One-time setup adds a rule to project guides. A fresh agent session reads project instructions and your request. The agent edits code and checks its work. Tracking is optional.',
    `.plate{stroke:var(--edge);stroke-width:1.6;stroke-linejoin:round;fill:var(--surface)}
.side{fill:var(--side);stroke:var(--edge);stroke-width:1.4;stroke-linejoin:round}
.mark{fill:none;stroke-linecap:round;stroke-linejoin:round}
.flow{stroke-dasharray:10 90;animation:flow 4s linear infinite}
.cursor{animation:blink 1.5s ease-in-out infinite}
.guide{animation:lift 4s ease-in-out infinite}
.tick{stroke-dasharray:48;animation:check 4s ease-in-out infinite}
@keyframes flow{from{stroke-dashoffset:10}42%,100%{stroke-dashoffset:-90}}
@keyframes lift{0%,48%,100%{transform:translateY(0)}20%{transform:translateY(-7px)}}
@keyframes blink{50%{opacity:.25}}
@keyframes check{0%,56%{stroke-dashoffset:48}75%,100%{stroke-dashoffset:0}}`);

  // Each plate is drawn in local coordinates on a shallow oblique plane.
  const base = `<path class="side" d="M0 94H144V0l3 6v94H3Z"/>
<rect class="plate" width="144" height="94" rx="4"/>`;
  const project = `<g transform="translate(0 24)">${base}</g>
<g transform="translate(0 12)">${base}</g>
<g class="guide">${base}
<path fill="var(--blueTint)" d="M9 9H135V34H9Z"/>
<path class="mark" stroke="var(--blue)" stroke-width="4" d="M19 21h55M113 21h12m-6-6v12"/>
<path class="mark" stroke="var(--wire)" stroke-width="5" d="M17 48h69M17 63h108M17 78h57"/>
<path class="mark" stroke="var(--blue)" stroke-width="5" d="M102 48h23M88 78h30"/></g>`;
  const agent = `<g transform="translate(0 14)">${base}
<path d="M4 1H140Q143 1 143 5V22H1V5Q1 1 4 1" fill="var(--violetTint)"/>
<g fill="var(--new)"><circle cx="13" cy="11" r="3.5"/><circle cx="26" cy="11" r="3.5"/><circle cx="39" cy="11" r="3.5"/></g>
<path class="mark" stroke="var(--new)" stroke-width="5" d="M17 36l10 8-10 8m21-8h50"/>
<rect class="new cursor" x="97" y="36" width="7" height="17" rx="1"/>
<path class="mark" stroke="var(--wire)" stroke-width="5" d="M18 66h106M18 80h55"/>
<path class="mark" stroke="var(--new)" stroke-width="5" d="M87 80h27"/></g>`;
  const checks = `<g transform="translate(0 14)">${base}
<path d="M9 10H135V31H9Z" fill="var(--mint)"/>
<path class="mark" stroke="var(--gain)" stroke-width="4.5" d="M18 20l5 5 10-11m11 6h69M17 44l5 5 10-11m-15 28 5 5 10-11"/>
<path class="mark" stroke="var(--wire)" stroke-width="5" d="M44 44h64M44 67h38"/></g>
<g transform="translate(125 70) matrix(.83 -.3 .67 1.2 0 0)">
<circle r="23" fill="var(--gain)" stroke="var(--paper)" stroke-width="3"/>
<path class="mark tick" stroke="var(--paper)" stroke-width="5" d="M-10 0l7 7 14-15"/></g>`;
  const art = [project,agent,checks];
  add(`<defs><pattern id="dots" width="14" height="14" patternUnits="userSpaceOnUse"><circle cx="2" cy="2" r=".9" fill="var(--dot)"/></pattern></defs>
<rect x="6" y="6" width="${small?132:888}" height="${small?369:162}" rx="14" fill="url(#dots)"/>`);
  for (let i=0;i<3;i++) {
    const center = 150+i*300, y=18+128*i;
    const matrix = small ? `.59 .1475 -.3245 .4012 45 ${y+4}` : `1 .25 -.55 .68 ${center-46} 26`;
    add(`<g transform="matrix(${matrix})">${art[i]}</g>`);
    const [title,a,b]=stages[i];
    if (small) {
      label(154,y+22,title,19,'bold');
      label(154,y+46,a,16,'muted');
      label(154,y+66,b,16,'muted');
    } else {
      label(center,197,title,22,'bold','middle');
      label(center,223,a,18,'muted','middle');
      label(center,245,b,18,'muted','middle');
    }
    if (i===2) continue;
    const route = small ? `M73 ${y+87}v33` : `M${center+105} 88h82`;
    const arrow = small ? `M67 ${y+114}l6 6 6-6` : `M${center+179} 81l8 7-8 7`;
    add(`<g class="mark"><path d="${route} ${arrow}" stroke="var(--wire)" stroke-width="2"/>
<path class="flow" pathLength="100" d="${route}" stroke="var(--${i?'gain':'new'})" stroke-width="5" style="animation-delay:${i*1.3}s"/></g>`);
  }
  return svg();
}

const movement = `
.bar{transform-box:fill-box;transform-origin:left center;animation:rise 6s cubic-bezier(.24,.8,.3,1) infinite}
.delta{transform-box:fill-box;transform-origin:center;animation:emphasize 6s ease-in-out infinite}
@keyframes rise{0%{transform:scaleX(0)}18%,91%{transform:scaleX(1)}100%{transform:scaleX(0)}}
@keyframes emphasize{0%,16%,63%,100%{transform:scale(1)}29%{transform:scale(1.06)}}
`;
const agents = { codex:'Codex',claude:'Claude Code' };
function costs(small,study) {
  const rows = study.display.rows.filter(r => r.language==='all' && r.workload==='all' &&
    !r.repeat && r.from==='baseline' && r.to==='optimized');
  const prices = [study.rates,study.full];
  const panels = rows.map(row=>({
    agent:agents[row.agent], passes:row.baseline.first+' → '+row.optimized.first+' / '+row.baseline.attempts,
    estimates:prices.map(price=>compare(row,price)),
  }));
  const max = Math.max(...panels.flatMap(p => p.estimates.flatMap(v => [v.a.perSuccess,v.b.perSuccess])));
  const { add, label, rect, w, svg } = drawing(small,small?593:366,'Estimated cost per success',
    panels.map(p=>p.agent+' first passes '+p.passes+', cost change with 10% reads '+change(p.estimates[0].savings)+
      ' and full input price '+change(p.estimates[1].savings)).join('. '),movement);
  const edge=small?16:28;
  label(edge,small?32:40,'Estimated cost per success',small?21:25,'bold');
  if (!small) label(w-edge,40,'Qwen3 4B Instruct   /   288 sessions',17,'muted','end');
  const names=['10% read price','Full input price'];
  const legend = (x,y,name,cls) => {
    rect(x,y-11,14,11,cls,3);
    label(x+20,y,name,small?14:16,'muted');
  };
  legend(edge,small?60:71,'Original','old');
  legend(small?118:148,small?60:71,'APE + stable context','new');
  if (!small) {
    label(edge,111,'First passes',17,'muted bold');
    label(224,111,names[0],17,'muted bold');
    label(564,111,names[1],17,'muted bold');
  }
  for (const [i,p] of panels.entries()) {
    const y=(small?78:124)+i*(small?239:98);
    rect(edge,y,w-2*edge,1,'rule');
    label(edge,y+(small?28:40),p.agent,small?19:21,'bold');
    label(small?w-edge:edge,y+(small?28:68),p.passes,small?16:19,'muted',small?'end':'start');
    for (const [j,result] of p.estimates.entries()) {
      const x=small?edge:224+340*j;
      const top=small?y+53+j*91:y+12;
      if (small) label(x,top+4,names[j],15,'muted bold');
      const width=small?198:118;
      const formatted=change(result.savings);
      label(small?w-edge:x+270,small?top+4:top+43,formatted,small?18:20,
        'bold delta '+hue(result.savings),small?'end':'middle');
      for (const [k,side] of [result.a,result.b].entries()) {
        const rowY=top+(small?17:15)+k*26;
        rect(x,rowY,width,15,'track',4);
        add(`<g style="animation-delay:${num(i*.3+j*.12+k*.25)}s" class="bar">`);
        rect(x,rowY,width*side.perSuccess/max,15,k?'new':'old',4);
        add('</g>');
        label(small?w-edge:x+217,rowY+13,money(side.perSuccess),small?16:15,k?'new bold':'muted','end');
      }
    }
  }
  if (small) {
    label(edge,565,'Lower cost is better. Estimates include failures.',14,'muted');
    label(edge,584,'288 sessions on local Qwen3 4B Instruct.',14,'muted');
  } else {
    label(edge,344,'Lower cost is better. Both prices count every attempt. The stable setting is experimental.',17,'muted');
  }
  return svg();
}

function models(small,study) {
  const rows=study.models.map(({name,rows})=>({name,...rows.find(r=>!r.round && r.language==='all' && r.task==='all')}));
  const { add, label, rect, w, svg } = drawing(small,small?630:458,'Five models on the same requests',
    rows.map(r=>r.name+' '+r.baseline.passes+' to '+r.candidate.passes+' of '+r.baseline.attempts+
      ' correct, cost change per success '+change(r.saved)).join('. '),
    movement+`
.travel{animation:travel 6s cubic-bezier(.3,.7,.3,1) infinite}
@keyframes travel{0%,12%,100%{transform:translateX(0)}34%,82%{transform:translateX(var(--dx))}}
`);
  const edge=small?16:28;
  label(edge,small?31:41,small?'Five models, same requests':'Five models on the same requests',small?21:26,'bold');
  if(!small)label(w-edge,41,'640 calls   /   4 languages',17,'muted','end');
  label(edge,small?58:73,'Original prompt → shorter prompt',small?15:17,'muted');
  if (!small) {
    label(280,107,'First passes out of 64',17,'muted bold');
    label(669,107,'Tokens',17,'muted bold','end');
    label(w-edge,107,'Cost per pass',17,'muted bold','end');
  }
  for(const [i,r] of rows.entries()) {
    const y=(small?76:120)+i*(small?101:58);
    rect(edge,y,w-2*edge,1,'rule');
    label(edge,y+(small?24:36),r.name,small?17:19,'bold');
    const a=r.baseline,b=r.candidate;
    const pass=a.passes+' → '+b.passes;
    const format=t=>t.tokens.toLocaleString('en-US');
    label(small?w-edge:567,y+(small?24:36),small?pass+' / '+a.attempts:pass,small?16:18,'bold','end');
    const x=small?edge:280, lineY=y+(small?47:29), span=small?w-2*edge:186;
    const before=num(x+span*a.accuracy), after=num(x+span*b.accuracy);
    rect(x,lineY-3,span,6,'track',3);
    if (after!==before) rect(Math.min(before,after),lineY-3,Math.abs(after-before),6,hue(b.passes-a.passes),3);
    add(`<circle cx="${before}" cy="${lineY}" r="6" class="paper" stroke="var(--old)" stroke-width="3"/>
<circle cx="${after}" cy="${lineY}" r="5" class="new"/>
<g class="travel" style="--dx:${num(after-before)}px;animation-delay:${num(i*.24)}s">
<circle cx="${before}" cy="${lineY}" r="9" fill="none" stroke="var(--new)" stroke-width="2"/>
</g>`);
    const delta=100*(b.tokens/a.tokens-1);
    label(small?edge:669,y+(small?81:36),small?format(a)+' → '+format(b)+' tokens':
      (delta<0?'−':'+')+Math.abs(delta).toFixed(1)+'%',small?14:17,'muted',small?'start':'end');
    label(w-edge,y+(small?81:36),change(r.saved),small?16:19,'bold delta '+hue(r.saved),'end');
  }
  if (small) {
    label(edge,595,'Percentages show the cost change per pass.',15,'muted');
    label(edge,615,'Zero passes leave that change undefined.',15,'muted');
  } else {
    label(edge,439,'Fewer tokens can cost more per pass. DeepSeek-R1 had zero exact passes at the 128-token limit.',16,'muted');
  }
  return svg();
}

export async function animations() {
  const cache = await published();
  const {study} = await build();
  const files = new Map();
  for (const small of [false,true]) {
    const ext = small ? '-mobile.svg' : '.svg';
    files.set('architecture'+ext,architecture(small));
    files.set('cost-per-success'+ext,costs(small,cache));
    files.set('five-models'+ext,models(small,study));
  }
  return files;
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  for (const [name,data] of await animations()) {
    await writeFile(new URL('../assets/'+name,import.meta.url),data);
  }
}
