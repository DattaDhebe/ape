Al importar el catálogo de la biblioteca, algunos títulos se dividen en varias columnas. Corrige `leerFicha(linea)` en `subject.mjs` para que devuelva un array de cadenas en el orden original.

Cada línea representa una ficha. El carácter `|` separa los campos. Dentro de un campo, `\|` representa una barra vertical y `\\` representa una sola barra invertida. Cualquier otra secuencia de escape, incluida una barra invertida suelta al final, debe provocar un `SyntaxError`.

Quita los espacios en blanco de los extremos de cada campo con `trim()` y conserva los espacios interiores. Mantén los campos vacíos, incluso al principio y al final. Una línea vacía representa un único campo vacío.
