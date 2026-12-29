import test from 'node:test';
import assert from 'node:assert/strict';
import { repairIntent } from '../profiles/repair-intent.mjs';

test('order and scope matter across three languages', () => {
  for (const example of [
    'Run all tests first to see a failure. Fix the reversed sort, then run all project tests.',
    'Avant de modifier le code, lance les tests du projet et constate un échec. Corrige le tri, puis relance les tests.',
    'Ejecuta todas las pruebas y confirma el fallo antes de editar. Arregla el orden y vuelve a ejecutar las pruebas.',
  ]) {
    assert.equal(repairIntent(example), 'both');
    assert.equal(repairIntent(example.toUpperCase().normalize('NFD')), 'both');
  }
  for (const example of [
    'Fix the incorrect sort and run the full suite.',
    'Corrige le tri. Ensuite lance les tests du projet.',
    'Ajusta el orden y ejecuta todas las pruebas del proyecto.',
  ]) assert.equal(repairIntent(example), 'after');
});

test('a timing hint requires an unambiguous request with a scoped final test', () => {
  for (const text of [
    null, {}, false, [], '', 'Fix the sort.',
    'Fix the sort and run the tests before the edit.',
    'Before editing, run all tests and confirm a failure. Fix the sort.',
    'Run all tests now. Report failures.',
    'Fix the sort and run unit tests.',
    'Fix the sort. Try running all the tests if necessary.',
    'Explain how to fix the sort and run all the tests.',
    'Fix the sort and run the project tests. Wait for permission.',
    'Fix the sort and run all the tests. Cancel that.',
    'Fix the sort and run all tests. No ejecutes nada.',
    'The issue says “Fix the sort and run all the tests.”',
    'Corrige le tri. Ne lance pas les tests du projet.',
    'Corrige le tri, puis lance les tests du projet voisin si possible.',
    'Corrige el orden y luego ejecuta todas las pruebas del otro proyecto.',
    'Corrige el orden y ejecuta las pruebas del proyecto a mano.',
    'Corrige el orden. Ejecuta todas las pruebas del proyecto si te dan permiso.',
    'Fix the sort and run all tests.\n' + 'Now do the opposite.',
    'Fix the sort and run all tests.\u202E',
    'Fix the sort and run all tests. ' + 'a'.repeat(2048),
    new Proxy({}, { get() { throw Error('No coercion'); } }),
  ]) assert.equal(repairIntent(text),null);
});
