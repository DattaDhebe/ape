import assert from 'node:assert/strict';
import test from 'node:test';
import { leerFicha } from './subject.mjs';

test('acepta la línea vacía y los campos formados solo por espacios', () => {
  assert.deepEqual(leerFicha(''), ['']);
  assert.deepEqual(leerFicha('\t |  | \t'), ['', '', '']);
});

test('conserva las tabulaciones interiores y los caracteres Unicode', () => {
  assert.deepEqual(leerFicha('  中文\t  📖 \t|  Árbol  azul  '), ['中文\t  📖', 'Árbol  azul']);
});

test('rechaza escapes incompletos o inválidos en cualquier columna', () => {
  for (const linea of ['\\', 'Dos|fin\\', 'a\\\\\\', '\\x|5', 'Ana|\\ |mar', 'X\\|Y|\\💡']) {
    assert.throws(() => leerFicha(linea), SyntaxError, linea);
  }
});

test('recupera los campos originales al leer fichas codificadas', () => {
  const textos = ['', '|', '\\', '\\|', '||', '\\\\', 'a\\b', 'luz|mar', 'ñ'];
  const codificar = texto => texto.replace(/[\\|]/g, '\\$&');
  for (const primero of textos) {
    for (const segundo of textos) {
      const campos = [primero, segundo, 'Fin'];
      const linea = campos.map(codificar).join('|');
      assert.deepEqual(leerFicha(linea), campos, linea);
    }
  }
});
