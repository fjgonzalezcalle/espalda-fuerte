# Lector

Lector de libros ePub para Android, pensado para leer en inglés: al dejar pulsada una palabra aparece su traducción al español, sin conexión.

- **Diccionario** de unas 57 000 entradas. Reconoce formas conjugadas y plurales (*gave → give*, *wolves → wolf*) y expresiones (*gave it up → give up*). Sin soltar el dedo se puede arrastrar para elegir varias palabras.
- **Traducir la frase con Google**: abre el traductor (necesita internet y envía a Google esa frase).
- **Mis palabras**: guarda la palabra con la frase del libro, permite repasar tapando la traducción y exporta a CSV.
- **Lectura**: biblioteca con portadas, posición recordada, índice, marcadores, búsqueda, cuatro fondos, letra, márgenes, paso de página con los botones de volumen.
- Los libros, el avance y las palabras se guardan solo en el móvil. No abre libros con DRM.

## Estructura

| Carpeta | Contenido |
| --- | --- |
| `web/` | La aplicación: `epub.js` lee el archivo, `diccionario.js` busca, `app.js` es la interfaz |
| `android/` | Envoltorio nativo: ventana, voz, abrir y guardar archivos |
| `herramientas/` | Generar el diccionario, el cuento de muestra y el APK |
| `pruebas/` | `node pruebas/prueba.js` recorre la aplicación en un móvil simulado (requiere Playwright) |

Para probarla en un navegador: `python3 -m http.server -d web`.

## Compilar

`CLAVE=clave.keystore CONTRASENA=… herramientas/hacer-apk.sh lector.apk`. Los requisitos están en el propio script. Hay que firmar siempre con la misma clave (no está en el repositorio) y subir `versionCode` en cada versión.

## Licencias de terceros

- `web/dict.json`: adaptado de [@langle/en-es](https://www.npmjs.com/package/@langle/en-es), con datos de Wikcionario, Wiktionary y Wikidata y algunas acepciones escritas u ordenadas por IA. [CC BY-SA 4.0](https://creativecommons.org/licenses/by-sa/4.0/deed.es). Cambios: selección de entradas y nuevo formato.
- `web/fuentes/`: Literata, SIL Open Font License (texto incluido).
