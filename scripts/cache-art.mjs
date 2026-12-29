// The two studies have different tasks and cache schedules. Compare each
// intervention only to its own baseline. A negative cost change is cheaper.
import { writeFile } from 'node:fs/promises';
import { pathToFileURL } from 'node:url';
import { compare, published as first } from '../eval/agent/warm-path/report.mjs';
import { published as repeat } from '../eval/agent/cache-repeat/report.mjs';
import { sheet, variants } from './benchmark-art.mjs';

const percent = value => value === null ? 'Unknown' :
  (value < 0 ? '−' : value > 0 ? '+' : '') + (100*Math.abs(value)).toFixed(2) + '%';

function row({ display, rates, full }, agent, study) {
  const match = display.rows.find(r => r.from === 'baseline' && r.to === 'optimized' &&
    r.agent === agent && !r.repeat && r.language === 'all' && r.workload === 'all');
  const { baseline:a, optimized:b } = match;
  const delta = price => {
    const { savings } = compare(match, price);
    return savings === null ? null : -savings;
  };
  return {
    study, name: agent === 'codex' ? 'Codex' : 'Claude Code',
    passes: a.first + ' → ' + b.first, n:a.attempts,
    tokens: a.unknown || b.unknown ? null : b.tokens / a.tokens - 1,
    read: delta(rates), full: delta(full),
  };
}

function chart(rows, mobile, colors) {
  const title = 'Estimated cost per success';
  const description = rows.map(r => r.name + ', ' + r.study + '. Correct ' + r.passes + ' of ' + r.n +
    ', tokens ' + percent(r.tokens) + ', cost change with discounted reads ' + percent(r.read) +
    ', at full price ' + percent(r.full) + '.').join(' ');
  const { w, rect, label, draw } = sheet(mobile,colors,mobile?648:418,title,description);
  const edge = mobile ? 18 : 32;
  const right = w-edge;
  label(edge,mobile?34:43,title,mobile?23:29,'ink',700);
  label(mobile?edge:right,mobile?59:43,'Original → APE + stable context',mobile?16:18,
    'muted',500,mobile?'start':'end');
  if (!mobile) {
    label(edge,74,'Each row compares 48 matched attempts. Lower cost per success is better.',18,'muted');
    for (const [x,name] of [[32,'Study'],[172,'Correct'],[278,'Tokens'],[408,'Cost at 10% read price'],[664,'Cost at full price']]) {
      label(x,112,name,17,'muted',700);
    }
  }
  // Every bar uses the same scale and starts at the vertical zero mark.
  const limit = Math.max(1,...rows.flatMap(r => [r.read,r.full]).map(Math.abs));
  function cost(x,y,value) {
    const size = mobile ? 135 : 150;
    const origin = x+size/2;
    const length = value === null ? 0 : Math.abs(value)*size/(2*limit);
    const ink = value === null || !value ? 'muted' : value < 0 ? 'gain' : 'loss';
    rect(x,y-11,size,12,'neither',3);
    if (length) rect(value < 0 ? origin-length : origin,y-11,length,12,ink);
    rect(origin-0.65,y-15,1.3,20,'muted');
    label(x+(mobile?221:234),y,percent(value),mobile?16:18,ink,700,'end');
  }
  for (const [i,r] of rows.entries()) {
    const head = (mobile?104:154) + Math.floor(i/2) * (mobile?260:121);
    if (!(i%2)) {
      rect(edge,head-29,w-2*edge,1,'line');
      label(edge,head,r.name,20,'ink',700);
      if (mobile) {
        label(201,head,'Correct / '+r.n,14,'muted',500,'middle');
        label(right,head,'Tokens',14,'muted',500,'end');
      }
    }
    const y = head + 32 + (i%2)*(mobile?108:35);
    label(edge,y,r.study,mobile?16:18,'ink',500);
    label(mobile?201:172,y,r.passes,mobile?17:18,'ink',700,mobile?'middle':'start');
    label(mobile?right:278,y,percent(r.tokens),mobile?16:18,'muted',500,mobile?'end':'start');
    if (mobile) {
      label(edge,y+29,'10% read price',15,'muted');
      label(edge,y+56,'Full input price',15,'muted');
    }
    cost(mobile?141:408,y+(mobile?29:0),r.read);
    cost(mobile?141:664,y+(mobile?56:0),r.full);
  }
  if (mobile) {
    label(edge,603,'Left of zero = lower cost per success.',15,'muted');
    label(edge,627,'Each study used a different set of tasks.',15,'muted');
  } else {
    label(edge,391,'Different tasks and cache schedules. A minus sign means fewer tokens or lower cost per success.',16,'muted');
  }
  return draw();
}

export function renderStudies(earlier, replication) {
  const rows = ['codex','claude'].flatMap(agent =>
    [row(replication,agent,'Replication'),row(earlier,agent,'First study')]);
  return variants('cache-comparison', (mobile,colors) => chart(rows,mobile,colors));
}

export async function figures() {
  return renderStudies(await first(),await repeat());
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  for (const [file,svg] of await figures()) await writeFile(new URL('../assets/'+file,import.meta.url),svg);
}
