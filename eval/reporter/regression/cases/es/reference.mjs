export function leerFicha(linea) {
  const campos = [];
  let campo = '';
  let escape = false;
  for (const caracter of linea) {
    if (escape) {
      if (caracter !== '|' && caracter !== '\\') throw new SyntaxError('Escape inválido');
      campo += caracter;
      escape = false;
    } else if (caracter === '\\') {
      escape = true;
    } else if (caracter === '|') {
      campos.push(campo.trim());
      campo = '';
    } else {
      campo += caracter;
    }
  }
  if (escape) throw new SyntaxError('Escape incompleto');
  campos.push(campo.trim());
  return campos;
}
