import assert from 'node:assert/strict';
import test from 'node:test';
import { bilanColis } from './subject.mjs';

const message = (id, revision, etat) => ({ id, revision, etat });

test('initialise les trois compteurs quand il n’y a aucun message', () => {
  assert.deepEqual(bilanColis([]), { en_attente: 0, en_route: 0, livre: 0 });
});

test('applique la dernière correction à révision égale', () => {
  const messages = [message('LY-6', 2, 'livre'), message('LY-6', 2, 'en_attente')];
  assert.deepEqual(bilanColis(messages), { en_attente: 1, en_route: 0, livre: 0 });
});

test('retire les colis annulés du bilan', () => {
  const messages = [message('A1', 1, 'en_route'), message('A1', 2, 'annule'), message('A2', 2, 'livre')];
  assert.deepEqual(bilanColis(messages), { en_attente: 0, en_route: 0, livre: 1 });
});
