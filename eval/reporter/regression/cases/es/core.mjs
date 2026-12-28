import assert from 'node:assert/strict';
import test from 'node:test';
import { leerFicha } from './subject.mjs';

test('separa los datos de la ficha y recorta los márgenes', () => {
  assert.deepEqual(leerFicha(' 156 | El faro | 1962 '), ['156', 'El faro', '1962']);
});

test('mantiene la barra vertical que forma parte del título', () => {
  assert.deepEqual(leerFicha('42|Sur \\| Norte|Poesía'), ['42', 'Sur | Norte', 'Poesía']);
});
