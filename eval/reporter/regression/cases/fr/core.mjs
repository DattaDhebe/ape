import assert from 'node:assert/strict';
import test from 'node:test';
import { bilanColis } from './subject.mjs';

const message = (id, revision, etat) => ({ id, revision, etat });

test('compte chaque colis une seule fois', () => {
  const messages = [
    message('FR-7', 1, 'en_attente'),
    message('FR-9', 1, 'livre'),
    message('FR-7', 2, 'en_route')
  ];
  assert.deepEqual(bilanColis(messages), { en_attente: 0, en_route: 1, livre: 1 });
});

test('un ancien message ne remet pas un colis livré en route', () => {
  const messages = [message('N2', 4, 'livre'), message('N2', 3, 'en_route')];
  assert.deepEqual(bilanColis(messages), { en_attente: 0, en_route: 0, livre: 1 });
});
