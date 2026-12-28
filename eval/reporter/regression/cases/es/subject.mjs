export function leerFicha(linea) {
  return linea.split('|').map(campo => campo.trim().replaceAll('\\\\', '\\'));
}
