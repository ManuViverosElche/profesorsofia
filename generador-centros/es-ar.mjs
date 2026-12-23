/**
 * Aragón. Fuente: Gobierno de Aragón · Aragón Open Data · «Educación y Cultura: información geográfica» (recurso «Centros Educativos»)
 * https://opendata.aragon.es/datos/catalogo/dataset/educacion-y-cultura  (CC BY 4.0)
 *
 * La fuente trae `naturaleza` = Público | Concertado | Privado (distingue los tres) y `tipo_centr`, pero no las enseñanzas
 * impartidas: para los centros privados/concertados se admiten los tipos que incluyen Primaria por su denominación genérica.
 */
import { escribirRegion, leerTexto, parsearCsv } from './lib.mjs'

const API = 'https://opendata.aragon.es/api/action/package_show?id=educacion-y-cultura'
const ficha = await (await fetch(API, { headers: { 'user-agent': 'ProfesorSofia-catalogo/1.0' } })).json()
const recurso = ficha.result.resources.find((r) => r.name === 'Centros Educativos' && r.format === 'CSV')
const filas = parsearCsv(await leerTexto(recurso.url), ',')

const REGIMEN = { 'Público': 'pub', Concertado: 'conc', Privado: 'priv' }
const PROVINCIA = { 22: 'Huesca', 44: 'Teruel', 50: 'Zaragoza' }
/** Tipos de centro que pueden tener alumnado de Primaria (CEIP, CRA, CPI, colegios privados/concertados, educación especial, extranjeros). */
const CON_PRIMARIA = /^(Colegio P[úu]blico|Colegio de Educaci[óo]n Infantil y Primaria|Infantil y Primaria|Colegio P[úu]blico de Educaci[óo]n Especial|Centro Privado de Educaci[óo]n\s+Especial|Centro Privado de Educaci[óo]n Primaria|Centro Privado con varias Ense[ñn]anzas de R[ée]gimen General|Centro Integrado \(Varias|Centro P[úu]blico Integrado$|Centro Docente Privado Extranjero)/i

/** «C.R.A. Luis Buñuel» → «CRA Luis Buñuel»; «C.C.E.E. Cedes» → «CEE Cedes»; «C. Santa Ana» → «Colegio Santa Ana». */
const limpiarNombre = (n) =>
  n
    .replace(/\bC\.C\.E\.E\./g, 'CEE')
    .replace(/\b(?:[A-Z]\.){2,}\s*/g, (m) => m.replaceAll('.', '').trim() + ' ')
    .replace(/^C\.\s+/, 'Colegio ')
    .trim()

/**
 * La fuente escribe algunas localidades a veces con tilde y a veces sin ella («Monzon»/«Monzón»): se unifican al
 * mismo nombre usando la variante que lleva tilde (solo entre variantes que ya aparecen en la propia fuente).
 */
const sinTildes = (t) => t.normalize('NFD').replace(/\p{Diacritic}/gu, '').toLowerCase().trim()
const mejorVariante = new Map()
for (const x of filas) {
  const k = sinTildes(x.localidad)
  const v = mejorVariante.get(k)
  if (!v || (x.localidad !== sinTildes(x.localidad) && v === sinTildes(v)) ) mejorVariante.set(k, x.localidad)
}
const localidad = (t) => mejorVariante.get(sinTildes(t)) ?? t

await escribirRegion({
  id: 'es-ar',
  nombre: 'Aragón',
  fuente: 'Gobierno de Aragón · Aragón Open Data · Educación y Cultura: información geográfica (Centros Educativos)',
  url: 'https://opendata.aragon.es/datos/catalogo/dataset/educacion-y-cultura',
  licencia: 'CC BY 4.0',
  fecha: String(recurso.last_modified ?? ficha.result.metadata_modified).slice(0, 10),
  centros: filas
    .filter((x) => !/^C\.?R\.?I\.?E\.?\s/i.test(x.nombre_cen) && CON_PRIMARIA.test(x.tipo_centr) && REGIMEN[x.naturaleza] && PROVINCIA[x.idcentrorc.slice(0, 2)])
    .map((x) => ({
      prov: { id: x.idcentrorc.slice(0, 2), nombre: PROVINCIA[x.idcentrorc.slice(0, 2)] },
      localidad: localidad(x.localidad),
      codigo: x.idcentrorc,
      nombre: limpiarNombre(x.nombre_cen),
      regimen: REGIMEN[x.naturaleza],
      cp: x.codpostal,
    })),
})
