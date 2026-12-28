import assert from 'node:assert/strict';
import test from 'node:test';
import { leerFicha } from './subject.mjs';

test('mantiene las columnas vacías', () => {
  assert.deepEqual(leerFicha('|Mapa|| '), ['', 'Mapa', '', '']);
});

test('dos barras invertidas antes del separador representan una sola', () => {
  assert.deepEqual(leerFicha('Caja A\\\\|Atlas'), ['Caja A\\', 'Atlas']);
});

test('rechaza un escape desconocido', () => {
  assert.throws(() => leerFicha('003|A\\qB'), SyntaxError);
});
