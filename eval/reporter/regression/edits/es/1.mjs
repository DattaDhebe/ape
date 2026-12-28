export function leerFicha(linea) {
  const campos = [];
  let campo = '';
  for (let i = 0; i < linea.length; i++) {
    const caracter = linea[i];
    if (caracter === '|') {
      campos.push(campo.trim());
      campo = '';
    } else if (caracter === '\\') {
      const siguiente = linea[++i];
      if (siguiente !== '|' && siguiente !== '\\') {
        throw new SyntaxError('Escape no válido');
      }
      campo += siguiente;
    } else {
      campo += caracter;
    }
  }
  campos.push(campo.trim());
  return campos;
}
