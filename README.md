# ProfesorSofia

App web de refuerzo escolar jugando (3º de Primaria). Versión compilada; los datos del jugador se guardan solo en su dispositivo.

## Catálogo de colegios
La carpeta `centros/` se genera con `generador-centros/` a partir de los datos abiertos oficiales de cada comunidad autónoma
y se renueva sola el día 1 de cada mes (`.github/workflows/actualizar-centros.yml`).
Cada comunidad cita su fuente y su licencia en `centros/region-*.json`; los datos de cada comunidad son de su administración
(las licencias están indicadas, entre ellas CC BY 4.0 y, para Galicia, CC BY-SA 4.0).
