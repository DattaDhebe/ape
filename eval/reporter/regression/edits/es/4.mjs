export function leerFicha(linea) {
  const campos = [''];
  for (let i = 0; i < linea.length; i++) {
    let caracter = linea[i];
    if (caracter === '|') {
      campos.push('');
      continue;
    }
    if (caracter === '\\') {
      caracter = linea[++i];
      if (caracter !== '|' && caracter !== '\\') {
        throw new SyntaxError('Escape no válido');
      }
    }
    campos[campos.length - 1] += caracter;
  }
  return campos;
}
