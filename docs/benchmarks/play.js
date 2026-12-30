'use strict';

(() => {
  const byId = id => document.getElementById(id);
  const choose = byId('experiment');
  const play = byId('play');
  const motion = matchMedia('(prefers-reduced-motion: reduce)');
  const controls = Array.from(document.querySelectorAll('[data-measure]'));
  const measures = controls.map(button => button.dataset.measure);
  const metadata = {
    state:['APE + latest run','Five clients · 240 attempts · English, Spanish, French and Japanese',
      'Both full-history baselines had zero passes. Cost savings per success are undefined. Six calls lacked usage. Compare within each client.',
      '../state/'],
    repeat:['APE + stable context','288 sessions · New requests, one cold start per four tasks',
      'The new tasks used more tokens with both agents. Compare the two cache prices to see how discounts affect the result.',
      '../languages/warm-path.html?study=repeat'],
    first:['APE + stable context','288 sessions · Earlier requests, one cold start per 24 tasks',
      'This study used different tasks and a longer cache history. Both clients lost some previously correct answers.',
      '../languages/warm-path.html'],
    models:['Shorter prompt','32 practice cases · English, Spanish, Hindi and Japanese · Two rounds',
      'Each model answered directly. DeepSeek-R1 hit the 128-token limit on 125 of 128 calls. Grok has no measured run here.',
      '../languages/models.html'],
    short:['APE guide','72 cold sessions · Classification and extraction · Two rounds',
      'All three clients used the same local Qwen3 4B model. Qwen Code is the coding agent.',
      '../reporter/feedback.html#other-agents'],
    repairs:['With search','144 sessions · 18 JavaScript repairs · Two rounds',
      'One Codex charge is missing. Its recorded usage is a lower bound. A verified repair required the working change and the requested test results.',
      '../reporter/patch-search.html'],
    reporter:['Guide + reporter','15 projects · Two rounds · Original vs guide with regression checks',
      'At the 10% read price Claude Code spent 24.7% less overall but solved half as many tasks. Cost per successful task rose.',
      '../reporter/feedback.html#claude'],
    format:['Fixed answer format','480 sessions · Six languages · Build labels and dispatch IDs',
      'The prompts stayed the same. Each client had to return one allowed label or a correctly formatted ID.',
      '../languages/constraints.html'],
  };
  const data = { ...agentStudies };
  if (typeof modelStudy !== 'undefined') {
    const arm = v => ({ n:v.attempts, passed:v.passes, success:v.passes, input:v.input,
      output:v.output, reads:0, writes:0, fees:0, missing:0 });
    data.models = modelStudy.models.map(({name,rows}) => {
      const row = rows.find(t => !t.round && t.task==='all' && t.language==='all');
      return {name,lost:row.lost,gained:row.gained,before:arm(row.baseline),after:arm(row.candidate)};
    });
  } else choose.querySelector('[value="models"]').disabled = true;

  let measure = 0, price = 0.10, timer, nodes = [];
  const create = (tag, cls, text) => {
    const el = document.createElement(tag);
    if (cls) el.className = cls;
    if (text !== undefined) el.textContent = text;
    return el;
  };
  const press = (el,active) => el.setAttribute('aria-pressed',String(active));
  const number = n => n.toLocaleString('en-US');
  function metric(arm) {
    if (measure === 0) return arm.passed;
    if (measure === 1) return arm.input + arm.reads + arm.writes + arm.output;
    if (!arm.success || arm.missing) return null;
    const spend = (arm.input + arm.reads*price + arm.writes*(price===1 ? 1 : 1.25) + arm.output*4)/1e6;
    return (spend + arm.fees)/arm.success;
  }
  function format(val,arm) {
    if (val === null) return arm.missing ? 'Unknown' : 'No passes';
    if (!measure) return val+' / '+arm.n;
    if (measure===1) return (arm.missing ? '≥ ' : '') + number(val);
    return '$'+val.toFixed(7);
  }
  function delta(a,b,incomplete) {
    if (a === null || b === null || (measure && incomplete)) return ['—',''];
    const d = b-a;
    if (!d) return ['No change',''];
    const value = !measure ? Math.abs(d)+' '+(Math.abs(d)===1?'pass':'passes') :
      a ? Math.abs(100*d/a).toFixed(2)+'%' : number(Math.abs(d));
    return [(d>0?'+':'−')+value, (!measure ? d>0 : d<0) ? 'good':'bad'];
  }

  function mount(pair) {
    const row = create('article','result');
    const side = create('div','caption');
    side.append(create('h2','',pair.name),create('p','changes',pair.gained+' gained · '+pair.lost+' lost'));
    const bars = create('div','bars');
    const marks = ['before','after'].map((cls,i) => {
      const line = create('div','line '+cls);
      const label = create('span','sr',i ? metadata[choose.value][0] : 'Original');
      const track = create('div','track'), fill = create('div','fill'), text = create('span','amount');
      track.append(fill);
      line.append(label,track,text);
      bars.append(line);
      return {fill,text};
    });
    const change = create('strong','delta');
    row.append(side,bars,change);
    byId('chart').append(row);
    return {pair,marks,change};
  }

  function render(announce = true) {
    controls.forEach((btn,i) => press(btn,i===measure));
    press(byId('low'),price===0.1);
    press(byId('full'),price===1);
    const hasCache = nodes.some(({pair:p}) => p.before.reads || p.after.reads || p.before.writes || p.after.writes);
    byId('price').hidden = measure !== 2 || !hasCache;
    const max = !measure ? nodes[0].pair.before.n :
      Math.max(0,...nodes.flatMap(({pair:p}) => [metric(p.before),metric(p.after)])) || 1;
    for (const [index,{pair,marks,change}] of nodes.entries()) {
      const values = [pair.before,pair.after].map((arm,i) => {
        const value = metric(arm);
        const { fill, text } = marks[i];
        text.textContent = format(value,arm);
        const size = (value ?? 0) / max;
        const old = Number(fill.dataset.share ?? 0);
        fill.dataset.share = String(size);
        const transform = 'scaleX('+size+')';
        fill.style.transform = transform;
        if (!motion.matches && fill.animate) {
          for (const effect of fill.getAnimations()) effect.cancel();
          fill.animate([{transform:'scaleX('+old+')'},{transform}],{
            duration:780,delay:65*index + i*95,fill:'backwards',easing:'cubic-bezier(.23,.78,.24,1)',
          });
        }
        return value;
      });
      const [label,cls] = measure && pair.matched === false ? ['Inconclusive',''] :
        delta(...values,pair.before.missing || pair.after.missing);
      change.textContent = label;
      change.className = 'delta '+cls;
    }
    if (announce) byId('announce').textContent = controls[measure].textContent + '. ' +
      nodes.map(({pair,marks}) => pair.name+' '+marks.map(m => m.text.textContent).join(' to ')).join('. ');
  }
  let paused = false, due, delay;
  const stage = byId('stage');
  function stop(pause = false) {
    paused = pause && !!timer;
    if (paused) delay = Math.max(0,due-performance.now());
    clearTimeout(timer);
    timer = null;
    play.textContent = paused ? '▶ Resume' : '▶ Play metrics';
    press(play,false);
    stage.classList.toggle('paused',paused);
    if (!paused) stage.classList.remove('playing');
    for (const el of stage.querySelectorAll('.fill')) {
      if (!el.getAnimations) continue;
      for (const animation of el.getAnimations()) paused ? animation.pause() : animation.cancel();
    }
  }
  function schedule(ms) {
    due = performance.now()+ms;
    timer = setTimeout(() => {
      measure++;
      if (measure===measures.length-1) stop();
      else schedule(4000);
      render(false);
    },ms);
  }
  function start() {
    if (paused) {
      paused = false;
      stage.classList.remove('paused');
      for (const el of stage.querySelectorAll('.fill')) {
        if (el.getAnimations) for (const animation of el.getAnimations()) animation.play();
      }
      schedule(delay);
    } else {
      measure = 0;
      stage.classList.add('playing');
      schedule(4000);
      render(false);
    }
    play.textContent = 'Ⅱ Pause';
    press(play,true);
  }
  function select(id,auto) {
    stop();
    const key = Object.hasOwn(data,id) ? id : 'state';
    choose.value = key;
    const [after,scope,note,drill] = metadata[key];
    byId('scope').textContent = scope + (key==='models' ? '' : ' · Qwen3 4B Instruct');
    byId('after').textContent = after;
    byId('note').textContent = note;
    byId('drill').href = drill;
    byId('chart').replaceChildren();
    nodes = data[key].map(mount);
    byId('stage').hidden = false;
    if (auto && !motion.matches) start();
    else render();
  }
  play.addEventListener('click',() => timer ? stop(true) : start());
  controls.forEach((button,i) => button.addEventListener('click',() => { stop(); measure=i; render(); }));
  for (const [id,rate] of [['low',0.1],['full',1]]) {
    byId(id).addEventListener('click',() => { stop(); price=rate; render(); });
  }
  choose.addEventListener('change',() => {
    if (location.protocol !== 'file:') history.replaceState(null,'','#'+choose.value);
    select(choose.value,false);
  });
  addEventListener('hashchange',() => select(location.hash.slice(1),new URLSearchParams(location.search).get('play') === '1'));
  document.addEventListener('visibilitychange',() => { if (document.hidden && timer) stop(true); });
  motion.addEventListener('change',() => { if (motion.matches) { stop(); render(); } });
  select(location.hash.slice(1),new URLSearchParams(location.search).get('play') === '1');
})();
