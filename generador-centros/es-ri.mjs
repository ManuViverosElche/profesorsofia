/**
 * La Rioja. Fuente: Gobierno de La Rioja · Open Data La Rioja / IDErioja · «Centros educativos»
 * Ficha: https://web.larioja.org/dato-abierto/datoabierto?n=opd-995 (CC BY 4.0, ver https://datos.gob.es/es/catalogo/a17002943-centros-educativos)
 * Descarga: servicio WFS de IDErioja, capa `iderioja:centros_educativos` (GeoJSON), sin restricciones de acceso.
 *
 * Limitaciones de la fuente: no trae naturaleza (público/concertado/privado) ni código postal, y la localidad es el «núcleo urbano».
 * Régimen: la capa solo marca «Centro Privado Concertado» en 3 centros; el resto de privados con Primaria figuran como
 * «Centro Privado de Educación Infantil…». Contrastado con el «Libro de información escolar 2025-2026» (Gobierno de La Rioja,
 * larioja.org/educarioja-centros), que lista como concertados TODOS los centros privados con Infantil/Primaria/Especial
 * (26 de 26 coinciden con esta capa). Por eso aquí «Centro Privado …» con Primaria/Especial → 'conc'. Los centros docentes
 * privados extranjeros (Montessori) no tienen concierto → 'priv'. Si aparece un centro privado nuevo sin concierto, hay que revisarlo.
 */
import { escribirRegion, leerTexto } from './lib.mjs'

const URL_WFS =
  'https://ogc.larioja.org/iderioja/wfs?SERVICE=WFS&VERSION=2.0.0&REQUEST=GetFeature&TYPENAMES=iderioja:centros_educativos&outputFormat=application/json&count=5000'
const datos = JSON.parse(await leerTexto(URL_WFS))
const filas = datos.features.map((f) => f.properties)

/** Tipo de centro → régimen, solo para los que pueden tener alumnado de Primaria. */
function regimen(tipo = '') {
  if (/^(Colegio Rural Agrupado|Colegio de Educación Infantil y Primaria|Centro de Educación Obligatoria|Centro de Educación Especial)$/.test(tipo)) return 'pub'
  if (/^Centro Privado (de Educación (Infantil|Especial)|Concertado)/.test(tipo)) return 'conc'
  if (/^Centro Docente Privado Extranjero/.test(tipo)) return 'priv'
  return undefined
}

/** «C.E.I.P. San Prudencio» → «CEIP San Prudencio»; «(Logroño)» redundante se quita; otros paréntesis pasan a « - …». */
const limpiarNombre = (nombre, localidad, tipo) =>
  nombre
    .replace(/\b(?:[A-Z]\.){2,}\s*/g, (m) => m.replaceAll('.', '').trim() + ' ')
    // Un CRA tiene una fila por sede (`Base-X`, `Ábalos`…) con el mismo código: el nombre es el del CRA; el CEIP Las Gaunas, uno por etapa.
    .replace(/\s*\(([^)]*)\)/g, (_, t) =>
      tipo === 'Colegio Rural Agrupado' || /^educación (primaria|infantil)$/i.test(t.trim()) || t.trim().toLowerCase() === localidad.toLowerCase()
        ? ''
        : ` - ${t.trim()}`)
    .trim()

/** Con varias filas por código se prefiere la sede principal (CRA «Base-…») y la etapa de Primaria. */
const prioridad = (x) => (/Base-/.test(x.Nombre) ? 0 : /primaria/i.test(x.Nombre) ? 1 : 2)

await escribirRegion({
  id: 'es-ri',
  nombre: 'La Rioja',
  fuente: 'Gobierno de La Rioja · Open Data La Rioja / IDErioja · Centros educativos (WFS iderioja:centros_educativos)',
  url: 'https://web.larioja.org/dato-abierto/datoabierto?n=opd-995',
  licencia: 'CC BY 4.0',
  fecha: new Date().toISOString().slice(0, 10), // la capa WFS no publica fecha de actualización: fecha de descarga
  centros: filas
    .filter((x) => regimen(x.Tipo) && x.Codigo && x.Nombre && x.Nucleo_urbano && !/^C\.?E\.?E\.? Equipo|Equipo de Apoyo|Equipo Apoyo/i.test(x.Nombre))
    .sort((a, b) => prioridad(a) - prioridad(b))
    .map((x) => ({
      prov: { id: '26', nombre: 'La Rioja' },
      localidad: x.Nucleo_urbano,
      codigo: String(x.Codigo),
      nombre: limpiarNombre(x.Nombre, x.Nucleo_urbano, x.Tipo),
      regimen: regimen(x.Tipo),
      cp: '',
    })),
})
