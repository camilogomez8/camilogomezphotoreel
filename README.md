# Camilo Gómez · Photo Reel

A stereo-viewer style reel of my concert and city photographs. Spin the reel, look through the viewer.

**Personalized link:** add `?para=Name` to the address and the reel says "a reel for Name".

## Cómo funciona

- Esta página solo muestra la aplicación de Google Apps Script que lee las fotos de la carpeta **Front Row** en Google Drive.
- Las fotos sueltas en Front Row se reparten en discos de 10 (Live · A, B, C...). Cada subcarpeta es un disco aparte.
- Orden: nombre del archivo. Pie de foto: descripción del archivo en Drive.
- Para ver cambios al instante: agregar `?refresh=1` al enlace.
- Si cambia la dirección `/exec` de Apps Script, actualizar la constante `EXEC` en `index.html`.

Fotos © Camilo Gómez Forero · [@camilogomez8](https://www.instagram.com/camilogomez8/)
