(() => {
  if (!Array.isArray(window.apeNearby)) return;
  const id = name => document.getElementById(name);
  const agent = id('agent');
  const example = id('example');
  const languages = { en: 'English', es: 'Spanish', fr: 'French', ja: 'Japanese' };
  const cases = {
    one: ['One matching test', 'distance.test.js was the only match.'],
    write: ['One matching test · Write', 'Write replaced distance.js beside distance.test.js.'],
    none: ['No matching test', 'No supported name matched the source file.'],
    ambiguous: ['Two matching tests', 'Both distance.test.js and distance.spec.js matched. APE left the choice to the agent.'],
    document: ['Markdown edit', 'The agent edited example.md. The hook ignores documentation changes.'],
    baseline: ['No APE setup', 'The original project had no APE hook or coding rule.'],
    installed: ['Standard setup', 'The standard setup added the coding rule at the start and had no test hook.'],
    undo: ['After undo', 'Undo removed the local hook before the client started.'],
    unreviewed: ['Hook awaiting review', 'Codex had a hook definition without approval.'],
  };
  const scenario = ([, mode, kind]) => cases[mode === 'nearby' ? kind : mode];
  let rows;

  function render() {
    const row = rows[example.selectedIndex];
    const [, mode, kind, lang, tool, counts] = row;
    const hits = counts.split('/').map(Number);
    const steps = [
      ['Request in ' + languages[lang], mode === 'installed' ? 'Standard rule' : 'No APE rule'],
      ...(hits.length === 3 ? [['Read', 'No hint']] : []),
      [tool, kind === 'document' ? 'example.md' : 'distance.js'],
      ['Next request', hits.at(-1) ? '1 test hint' : 'No hint'],
    ];
    id('steps').replaceChildren(...steps.map(([action, detail]) => {
      const item = document.createElement('li');
      const name = document.createElement('strong');
      name.textContent = action;
      item.append(name, detail);
      return item;
    }));
    id('verdict').textContent = scenario(row)[1];
    id('reason').textContent = hits.at(-1) ?
      '“Nearby test candidate with suffix .test.js on the source stem. Respect the requested scope and project rules.”' :
      'No nearby test hint reached the agent.';
  }

  function load() {
    const previous = example.value;
    rows = window.apeNearby.filter(row => row[0] === agent.value);
    example.replaceChildren(...rows.map(row => {
      const [, mode, kind, lang] = row;
      return new Option(scenario(row)[0] + ' · ' + languages[lang], [mode, kind, lang].join('-'));
    }));
    if (Array.from(example.options).some(o => o.value === previous)) example.value = previous;
    render();
  }
  agent.addEventListener('change', load);
  example.addEventListener('change', render);
  id('again').addEventListener('click', render);
  load();
  id('player').hidden = false;
})();
