export function leerFicha(linea) {
  return linea.split(/(?<!\\)\|/).map(campo => {
    const texto = campo.replace(/\\([\s\S])?/g, (_, caracter) => {
      if (caracter !== '|' && caracter !== '\\') {
        throw new SyntaxError('Escape no válido');
      }
      return caracter;
    });
    return texto.trim();
  });
}
