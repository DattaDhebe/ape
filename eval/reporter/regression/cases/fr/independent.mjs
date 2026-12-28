import assert from 'node:assert/strict';
import test from 'node:test';
import { bilanColis } from './subject.mjs';

const message = (id, revision, etat) => ({ id, revision, etat });

test('respecte la casse des identifiants dès la révision zéro', () => {
  const messages = [
    message('Q', 0, 'en_attente'),
    message('q', 0, 'en_attente'),
    message('Q', 0, 'en_attente'),
    message('007', 0, 'en_route'),
    message('7', 0, 'livre')
  ];
  assert.deepEqual(bilanColis(messages), { en_attente: 2, en_route: 1, livre: 1 });
});

test('accepte une reprise après annulation et ignore une annulation périmée', () => {
  const messages = Object.freeze([
    message('B', 9, 'annule'),
    message('C', 11, 'livre'),
    message('B', 10, 'en_route'),
    message('C', 8, 'annule')
  ].map(Object.freeze));
  assert.deepEqual(bilanColis(messages), { en_attente: 0, en_route: 1, livre: 1 });
});

test('départage les révisions maximales malgré les mises à jour intercalées', () => {
  const messages = [
    message('X', 8, 'livre'),
    message('Y', 5, 'annule'),
    message('X', 6, 'en_attente'),
    message('X', 8, 'annule'),
    message('Y', 5, 'en_route'),
    message('X', 7, 'en_route'),
    message('Y', 1, 'livre')
  ];
  assert.deepEqual(bilanColis(messages), { en_attente: 0, en_route: 1, livre: 0 });
});

test('le bilan reste stable quel que soit l’ordre des révisions distinctes', () => {
  const lot = [
    message('V', 12, 'livre'),
    message('V', 2, 'en_attente'),
    message('W', 3, 'annule'),
    message('W', 1, 'en_route'),
    message('U', 0, 'livre')
  ];
  function verifier(recus, restants) {
    if (restants.length === 0) {
      assert.deepEqual(bilanColis(recus), { en_attente: 0, en_route: 0, livre: 2 });
    }
    for (const suivant of restants) {
      verifier([...recus, suivant], restants.filter(m => m !== suivant));
    }
  }
  verifier([], lot);
});
