export function leerFicha(linea) {
  const campos = [];
  let campo = '';
  let escapado = false;
  for (const caracter of linea) {
    if (escapado) {
      if (caracter !== '|' && caracter !== '\\') {
        throw new SyntaxError('Escape no válido');
      }
      campo += caracter;
      escapado = false;
    } else if (caracter === '\\') {
      escapado = true;
    } else if (caracter === '|') {
      campos.push(campo.trim());
      campo = '';
    } else {
      campo += caracter;
    }
  }
  campos.push(campo.trim());
  return campos;
}
