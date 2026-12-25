'use strict';

// Two fixed saves from the in-memory reminders.json exercise. The second
// save needs a manual check because only the first gets automatic feedback.
{
  const el = id => document.getElementById(id);
  const button = el('restore');
  const feedback = el('feedback');
  const first = { label: button.textContent, note: feedback.textContent };
  let fixed = false;
  button.addEventListener('click', () => {
    fixed = !fixed;
    el('stage').textContent = fixed ? 'Second save' : 'First save';
    el('value').textContent = fixed ? '3' : '2';
    el('check').textContent = fixed ? 'Pass' : 'Fail';
    el('check').className = fixed ? 'pass' : 'fail';
    el('count').textContent = fixed ? '2 of 2' : '1 of 2';
    button.textContent = fixed ? 'Replay the first edit' : first.label;
    feedback.textContent = fixed ?
      'Both tests pass. A manual check after the second save confirms an interval of 15 minutes and 3 repeats.' :
      first.note;
  });
  button.hidden = false;
}
