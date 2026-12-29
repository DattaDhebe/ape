// Generate GitHub-compatible figures from the same immutable measurements
// as the interactive comparisons. No network access or plotting dependency.
import { writeFile } from 'node:fs/promises';
import { pathToFileURL } from 'node:url';
import { published as repairs } from '../eval/agent/patch-search/report.mjs';

const themes = {
  light: { paper:'#f6f9fc', ink:'#15283f', muted:'#445970', line:'#ced9e6',
    kept:'#465ac3', gain:'#087961', loss:'#bb3b28', neither:'#d6e0eb', mark:'#ffffff' },
  dark: { paper:'#111e30', ink:'#eef6ff', muted:'#b4c4dd', line:'#324762',
    kept:'#93a6ff', gain:'#56d6b3', loss:'#ff937f', neither:'#344b63', mark:'#0e1d2e' },
};
const escape = s => String(s).replaceAll('&','&amp;').replaceAll('<','&lt;').replaceAll('>','&gt;');
const names = { codex:'Codex', claude:'Claude Code' };

export function sheet(mobile, colors, height, title, description) {
  const w = mobile ? 380 : 930;
  const box = [];
  const rect = (x,y,width,h,fill,r=0) => box.push('<rect x="' + x + '" y="' + y +
    '" width="' + width + '" height="' + h + '" rx="' + r + '" fill="' + colors[fill] + '"/>');
  const label = (x,y,text,size=16,color='ink',weight=400,anchor='start') => box.push(
    '<text x="' + x + '" y="' + y + '" fill="' + colors[color] + '" font-size="' + size +
    '" font-weight="' + weight + '" text-anchor="' + anchor + '">' + escape(text) + '</text>');
  const draw = () => [
    '<svg xmlns="http://www.w3.org/2000/svg" width="' + w + '" height="' + height +
      '" viewBox="0 0 ' + w + ' ' + height + '" role="img" aria-labelledby="title desc">',
    '<title id="title">' + escape(title) + '</title>',
    '<desc id="desc">' + escape(description) + '</desc>',
    '<g font-family="Arial, Liberation Sans, sans-serif" style="font-variant-numeric:tabular-nums">',
    ...box, '</g>', '</svg>', '',
  ].join('\n');
  rect(0,0,w,height,'paper',16);
  return { w, rect, label, draw };
}

function repairChart(rows, mobile, colors) {
  const bits = rows.map(({agent, primary:p}) => names[agent] + ' ' + p.a.first + ' → ' +
    p.b.first + ' of ' + p.a.attempts + ' verified, ' + p.gained + ' gained and ' + p.lost + ' lost.');
  const { w,rect,label,draw } = sheet(mobile,colors,mobile?502:364,
    'Verified repairs with and without a tested suggestion', bits.join(' '));
  const edge = mobile ? 18 : 32;
  label(edge,mobile?33:43,'Which fixes still passed?',mobile?23:29,'ink',700);
  label(edge,mobile?56:72,'18 projects × two rounds per agent',mobile?15:18,'muted');
  if (!mobile) label(w-edge,43,'Original → with search',18,'muted',500,'end');
  for (const [i,{agent,primary:p}] of rows.entries()) {
    const y = (mobile ? 101 : 120) + i * (mobile ? 193 : 112);
    const right = w-edge;
    rect(edge,y-29,w-2*edge,1,'line');
    label(edge,y+2,names[agent],mobile?19:21,'ink',700);
    label(right,y+2,p.a.first+' → '+p.b.first+' verified',mobile?17:21,'ink',700,'end');
    const categories = [
      ['kept',p.a.first-p.lost,'Both'], ['gain',p.gained,'Gained'],
      ['loss',p.lost,'Lost'], ['neither',p.a.attempts-p.a.first-p.gained,'Neither'],
    ];
    const cell = (x,top,width,height,kind) => {
      rect(x,top,width,height,kind,3);
      if (kind === 'loss' || kind === 'gain') {
        rect(x + (width-9)/2,top+(height-2)/2,9,2,'mark');
        if (kind === 'gain') rect(x+(width-2)/2,top+(height-9)/2,2,9,'mark');
      }
    };
    let pos = 0;
    const across = mobile ? 18 : 36;
    const step = (w - 2*edge + 3) / across;
    for (const [j,[key,n,caption]] of categories.entries()) {
      for (let k=0;k<n;k++,pos++) cell(edge+Math.round(step*(pos%across)),
        y+17+22*Math.floor(pos/across), Math.round(step)-3, 19,key);
      const x = edge + j*(mobile ? 87 : 169);
      const top = y + (mobile?77:53);
      cell(x,top-12,14,14,key);
      label(x+20,top,caption+(mobile?'':'  '+n),mobile?14:17,'muted',500);
      if (mobile) label(x+20,top+25,n,18,'ink',700);
    }
    const change = p.savings === null ? 'Cost change unknown' :
      (100*Math.abs(p.savings)).toFixed(2)+'% '+(p.savings > 0?'lower':'higher')+' cost per fix';
    label(mobile?edge:right,y+(mobile?137:53),change,mobile?15:17,
      p.savings===null?'muted':p.savings>0?'gain':'loss',700,mobile?'start':'end');
  }
  label(edge,mobile?473:336,mobile?'One square per matched pair.':'Each square represents one matched pair. The missing Codex charge prevents an exact cost comparison.',mobile?14:16,'muted');
  if (mobile) label(edge,492,'One Codex charge was missing.',14,'muted');
  return draw();
}

export function variants(name, render) {
  const out = new Map();
  for (const [mode,colors] of Object.entries(themes)) for (const mobile of [false,true]) {
    out.set(name+(mobile?'-mobile':'')+'-'+mode+'.svg',render(mobile,colors));
  }
  return out;
}

export async function figures() {
  const { rows } = await repairs();
  const all = rows.filter(t => t.language==='all' && t.filter==='all' && t.repeat===0);
  return variants('verified-repairs', (mobile, colors) => repairChart(all, mobile, colors));
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  for (const [file,svg] of await figures()) await writeFile(new URL('../assets/'+file,import.meta.url),svg);
}
